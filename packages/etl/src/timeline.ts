/**
 * @draftorb/etl — Timeline ingestion pipeline (T-051 Phase B).
 *
 * Fetches match-v5 timelines for stored matches and runs every pending
 * `TimelineExtractor` over the shared extraction. Resumable per extractor:
 * `extractor_runs` records (match_id, extractor) only after that match's
 * writes commit in one transaction, so kill/restart or transient failures
 * never leave a match half-done. Matches whose participant map is unusable
 * are marked done for all extractors to avoid infinite retries.
 *
 * `etl timeline` and `etl backfill-timelines` share this pipeline; the
 * backfill adds `--call-budget` accounting (one timeline call per match).
 */

import type Database from 'better-sqlite3';

import { openDb } from './db';
import { resolveDbPath } from './config/paths';
import { isPermanentMatchError, isTransientMatchError } from './matches-process';
import { HASH_SALT, matchHash } from './match-hash';
import { RiotAuthError, RiotClient, type Platform } from './riot';
import { extractTimelineEvents, type TimelineParticipantRef } from './timeline-events';
import {
  createTimelineExtractors,
  markExtractorDone,
  pendingExtractors,
  TIMELINE_EXTRACTOR_NAMES,
  type TimelineExtractor,
  type TimelineMatchContext,
} from './timeline-extractors';

/**
 * Reserved `extractor_runs.extractor` value for a match whose timeline failed
 * permanently (400/404 or schema). It lets the owner find and deliberately
 * retry these matches; `pendingMatches` never counts it.
 */
export const TIMELINE_ERROR_MARKER = 'error:permanent';

export interface TimelineRunOptions {
  platform?: Platform;
  /** Max matches processed this run (resumable across runs). */
  limit?: number;
  /** Stop after this many timeline API calls (backfill budget). */
  callBudget?: number;
  db?: Database.Database;
  client?: RiotClient;
  onProgress?: (message: string) => void;
}

export interface TimelineRunResult {
  platform?: Platform;
  candidates: number;
  fetched: number;
  events: number;
  extractorsDone: number;
  skipped: number;
  failed: number;
  /** Matches whose timeline failed permanently (400/404 or schema); marked done. */
  invalid: number;
  stoppedEarly: boolean;
  budgetExhausted: boolean;
}

interface MatchRow {
  match_id: string;
  platform: string;
  patch: string;
}

interface ParticipantRow {
  puuid: string;
  team_id: number;
  role: string;
}

function loadParticipants(db: Database.Database, matchId: string): Map<string, ParticipantRow> {
  const rows = db
    .prepare('SELECT puuid, team_id, role FROM participants WHERE match_id = ?')
    .all(matchId) as ParticipantRow[];
  return new Map(rows.map((row) => [row.puuid, row]));
}

function buildRefs(
  timelineParticipants: ReadonlyArray<{ participantId: number; puuid: string }>,
  byPuuid: ReadonlyMap<string, ParticipantRow>,
): TimelineParticipantRef[] {
  const refs: TimelineParticipantRef[] = [];
  for (const p of timelineParticipants) {
    const stored = byPuuid.get(p.puuid);
    if (stored === undefined) continue;
    refs.push({
      participantId: p.participantId,
      puuid: p.puuid,
      teamId: stored.team_id,
      role: stored.role,
    });
  }
  return refs;
}

/**
 * Matches missing at least one extractor run, in fetch order (D-169 item 3):
 * the most recent patch first, and inside a patch a stable hash of the match
 * id. Newest-first would never drain a backlog that grows faster than the
 * per-run limit, and would sample only the latest matches of each day; the
 * hash order is a reproducible random sample of each patch. Matches whose
 * patch label is unknown sort last.
 */
function pendingMatches(
  db: Database.Database,
  platform: Platform | undefined,
  limit: number | undefined,
  extractors: readonly TimelineExtractor[],
): MatchRow[] {
  const names = extractors.map((e) => e.name);
  const placeholders = names.map(() => '?').join(',');
  const wherePlatform = platform === undefined ? '' : 'AND m.platform = ?';
  // Bind order follows SQL text: extractor names, count, platform.
  const params: Array<string | number> = [...names, names.length];
  if (platform !== undefined) params.push(platform);
  const rows = db
    .prepare(
      `SELECT m.match_id, m.platform, m.patch, COALESCE(p.patch_index, -1) AS patch_index
       FROM matches m
       LEFT JOIN patches p ON p.version_label = m.patch
       WHERE (
         SELECT COUNT(DISTINCT extractor) FROM extractor_runs r
         WHERE r.match_id = m.match_id AND r.extractor IN (${placeholders})
       ) < ?
       ${wherePlatform}`,
    )
    .all(...params) as Array<MatchRow & { patch_index: number }>;
  const keyed = rows.map((row) => ({
    row,
    hash: matchHash(HASH_SALT.timeline, row.match_id),
  }));
  keyed.sort(
    (a, b) =>
      b.row.patch_index - a.row.patch_index ||
      a.hash - b.hash ||
      (a.row.match_id < b.row.match_id ? -1 : a.row.match_id > b.row.match_id ? 1 : 0),
  );
  const ordered = limit === undefined ? keyed : keyed.slice(0, limit);
  return ordered.map(({ row }) => ({
    match_id: row.match_id,
    platform: row.platform,
    patch: row.patch,
  }));
}

/**
 * Runs pending extractors for up to `limit` matches (or until `callBudget`
 * timeline calls are consumed). Per-match failures are logged and counted;
 * the run stops early after 3 consecutive transient failures.
 */
export async function runTimelinePipeline(
  options: TimelineRunOptions = {},
): Promise<TimelineRunResult> {
  const log = options.onProgress ?? (() => {});

  const ownsDb = options.db === undefined;
  const db = options.db ?? openDb(resolveDbPath());
  const client = options.client ?? new RiotClient({ autoLoadEnv: true });
  try {
    return await runTimelinePipelineInner(db, options, log, client);
  } finally {
    if (ownsDb) db.close();
  }
}

async function runTimelinePipelineInner(
  db: Database.Database,
  options: TimelineRunOptions,
  log: (message: string) => void,
  client: RiotClient,
): Promise<TimelineRunResult> {
  const extractors = createTimelineExtractors(db);
  const matches = pendingMatches(db, options.platform, options.limit, extractors);

  const result: TimelineRunResult = {
    platform: options.platform,
    candidates: matches.length,
    fetched: 0,
    events: 0,
    extractorsDone: 0,
    skipped: 0,
    failed: 0,
    invalid: 0,
    stoppedEarly: false,
    budgetExhausted: false,
  };

  let calls = 0;
  let consecutiveFailed = 0;
  for (const [index, match] of matches.entries()) {
    if (options.callBudget !== undefined && calls >= options.callBudget) {
      result.budgetExhausted = true;
      break;
    }
    const context: TimelineMatchContext = {
      matchId: match.match_id,
      platform: match.platform,
      patch: match.patch,
    };
    const pending = pendingExtractors(db, match.match_id, extractors);
    if (pending.length === 0) continue;

    try {
      calls += 1;
      const timeline = await client.getMatchTimeline(
        match.platform as Parameters<RiotClient['getMatchTimeline']>[0],
        match.match_id,
      );

      const byPuuid = loadParticipants(db, match.match_id);
      const refs = buildRefs(timeline.info.participants ?? [], byPuuid);

      if (refs.length === 0) {
        // No usable participant map: mark every extractor done so the match
        // is not retried forever, but write no events.
        const mark = db.transaction(() => {
          for (const extractor of pending) {
            markExtractorDone(db, match.match_id, extractor.name);
          }
        });
        mark.immediate();
        result.skipped += 1;
        log(`[${index + 1}/${matches.length}] match skipped: no participant map`);
        continue;
      }

      const extracted = extractTimelineEvents(timeline, refs);
      result.events += extracted.itemEvents.length + extracted.killEvents.length;

      const write = db.transaction(() => {
        for (const extractor of pending) {
          extractor.extract(extracted, context, refs, timeline);
          markExtractorDone(db, match.match_id, extractor.name);
          result.extractorsDone += 1;
        }
      });
      write.immediate();

      result.fetched += 1;
      consecutiveFailed = 0;
      log(
        `[${index + 1}/${matches.length}] ${result.fetched} match(es) processed, ` +
          `${result.events} raw event(s) so far`,
      );
    } catch (error) {
      if (error instanceof RiotAuthError) throw error;
      if (isTransientMatchError(error)) {
        result.failed += 1;
        consecutiveFailed += 1;
        log(`[${index + 1}/${matches.length}] transient failure`);
        if (consecutiveFailed >= 3) {
          result.stoppedEarly = true;
          break;
        }
        continue;
      }
      if (isPermanentMatchError(error)) {
        const mark = db.transaction(() => {
          for (const extractor of pending) {
            markExtractorDone(db, match.match_id, extractor.name);
          }
          markExtractorDone(db, match.match_id, TIMELINE_ERROR_MARKER);
        });
        mark.immediate();
        result.invalid += 1;
        consecutiveFailed = 0;
        // Class name only: the message carries the URL and the match id.
        const kind = error instanceof Error ? error.name : 'Error';
        log(`[${index + 1}/${matches.length}] match skipped: permanent ${kind}`);
        continue;
      }
      throw error;
    }
  }

  log(
    `Timeline pipeline ${result.stoppedEarly ? 'stopped early' : 'complete'}: ` +
      `${result.fetched} matches, ${result.events} events, ` +
      `${result.extractorsDone} extractor runs, ${result.skipped} skipped, ` +
      `${result.invalid} invalid, ${result.failed} failed${result.budgetExhausted ? `, call budget ${options.callBudget} reached` : ''}.`,
  );
  return result;
}

// Re-exported for callers that only need the extractor name list.
export { TIMELINE_EXTRACTOR_NAMES };
