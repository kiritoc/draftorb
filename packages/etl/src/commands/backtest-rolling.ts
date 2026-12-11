/**
 * @draftorb/etl — `backtest rolling` command (D-161 items 1-4, 6-8).
 *
 * Rolling evaluation of the draft engine: each of the last `--window`
 * closed patches is evaluated with engine inputs aggregated from the
 * patches before it only. Sealed holdout matches (D-161 item 2) are never
 * trained on; they are evaluated only by `--sealed`, an owner-triggered run
 * that scheduled workflows must never use. Read-only: the database is
 * opened read-only and aggregates are rebuilt in memory.
 */
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { DEFAULT_CONFIG, MINIMAL_ROLES } from '@draftorb/engine';
import { rankSchema, type Rank, type Role } from '@draftorb/shared';

import { groupRowsByMatch } from '../aggregate-shared';
import {
  evaluateRollingMatches,
  summarizeRolling,
  type RollingMatch,
  type RollingPoint,
  type RollingSummary,
} from '../backtest/rolling';
import { UsageError } from '../cli-args';
import { ETL_CONFIG } from '../config/etl-config';
import { defaultPublicDataDir } from '../config/paths';
import { HASH_SALT, matchHash } from '../match-hash';
import { comparePatches } from '../matches-store';
import { isSealedHoldout } from '../sealed-holdout';
import { buildEngineDataForPatches } from '../backtest/engine-data';
import { log } from './shared';

const ALL_ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];
const DEFAULT_ROLES: readonly Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];

/** D-161 item 7: games per role in each evaluation window. */
export const ROLLING_MIN_GAMES_PER_ROLE = 5000;
/** D-161 item 4: 2-3 closed patches pooled. */
export const ROLLING_DEFAULT_WINDOW = 3;
/** D-161 item 3: 0 to 5 enemies hidden. */
export const ROLLING_MASK_MAX = 5;
/** Matches evaluated per patch; above it a fixed match-id hash keeps a sample. */
export const ROLLING_DEFAULT_MAX_MATCHES = 8000;
const SUMMARY_SEED = 0x5bd1e995;

export const ROLLING_USAGE =
  'backtest rolling [--out=<path>] [--roles=<SUPPORT,TOP,JUNGLE>] [--window=<n>] [--max-matches-per-patch=<n>] [--user-rank=<RANK>] [--resamples=<n>] [--sealed]';

interface Parsed {
  out: string;
  roles: Role[];
  window: number;
  maxMatches: number;
  userRank: Rank;
  resamples: number;
  sealed: boolean;
}

function single(args: readonly string[], name: string): string | undefined {
  const matches = args.filter((arg) => arg.startsWith(`--${name}=`));
  if (matches.length > 1) {
    throw new UsageError(`Duplicate --${name} option.\nUsage: ${ROLLING_USAGE}`);
  }
  const value = matches[0]?.slice(name.length + 3);
  if (matches.length === 1 && (value === undefined || value === '')) {
    throw new UsageError(`Missing value for --${name}.\nUsage: ${ROLLING_USAGE}`);
  }
  return value;
}

function positiveInt(value: string | undefined, name: string, fallback: number): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) {
    throw new UsageError(`--${name} needs a positive integer.\nUsage: ${ROLLING_USAGE}`);
  }
  return n;
}

export function parseRollingArgs(args: readonly string[]): Parsed {
  const prefixes = [
    '--out=',
    '--roles=',
    '--window=',
    '--max-matches-per-patch=',
    '--user-rank=',
    '--resamples=',
  ];
  const unknown = args.filter(
    (arg) => arg !== '--sealed' && !prefixes.some((prefix) => arg.startsWith(prefix)),
  );
  if (unknown.length > 0) {
    throw new UsageError(`Unknown option(s): ${unknown.join(' ')}\nUsage: ${ROLLING_USAGE}`);
  }
  if (args.filter((arg) => arg === '--sealed').length > 1) {
    throw new UsageError(`Duplicate --sealed option.\nUsage: ${ROLLING_USAGE}`);
  }

  let roles: Role[] = [...DEFAULT_ROLES];
  const rolesValue = single(args, 'roles');
  if (rolesValue !== undefined) {
    const parsed = rolesValue.split(',').map((r) => r.trim().toUpperCase());
    const invalid = parsed.filter((r) => !ALL_ROLES.includes(r as Role));
    if (invalid.length > 0) {
      throw new UsageError(
        `Unknown role(s) in --roles: ${invalid.join(', ')}. Valid roles: ${ALL_ROLES.join(', ')}`,
      );
    }
    roles = [...new Set(parsed as Role[])];
    const minimal = roles.filter((role) => MINIMAL_ROLES.includes(role));
    if (minimal.length > 0) {
      throw new UsageError(
        `${minimal.join(', ')} run no matchup layers (D-097), so there is nothing to evaluate.`,
      );
    }
  }

  const rankValue = single(args, 'user-rank');
  const rank = rankSchema.safeParse(rankValue?.toUpperCase() ?? 'DIAMOND');
  if (!rank.success) {
    throw new UsageError(`Unknown --user-rank. Valid ranks: ${rankSchema.options.join(', ')}`);
  }

  const resamplesValue = single(args, 'resamples');
  let resamples: number = ETL_CONFIG.backtest.bootstrapResamples;
  if (resamplesValue !== undefined) {
    resamples = Number(resamplesValue);
    if (!Number.isInteger(resamples) || resamples < 0) {
      throw new UsageError(`--resamples needs a non-negative integer.\nUsage: ${ROLLING_USAGE}`);
    }
  }

  const sealed = args.includes('--sealed');
  return {
    out:
      single(args, 'out') ??
      join(
        process.env.DRAFTORB_PUBLIC_DIR ?? defaultPublicDataDir(),
        sealed ? 'backtest-sealed.json' : 'backtest-rolling.json',
      ),
    roles,
    window: positiveInt(single(args, 'window'), 'window', ROLLING_DEFAULT_WINDOW),
    maxMatches: positiveInt(
      single(args, 'max-matches-per-patch'),
      'max-matches-per-patch',
      ROLLING_DEFAULT_MAX_MATCHES,
    ),
    userRank: rank.data,
    resamples,
    sealed,
  };
}

interface MatchRow {
  matchId: string;
  patch: string;
  createdAt: number;
  matchRankScore: number | null;
  teamId: number;
  championId: number;
  role: Role;
  win: number;
}

/** Matches of `patch`, sealed only (`--sealed`) or non-sealed only, capped by a fixed hash. */
function loadPatchMatches(
  db: Database.Database,
  patch: string,
  sealed: boolean,
  maxMatches: number,
): { matches: RollingMatch[]; available: number } {
  const rows = db
    .prepare(
      `SELECT m.match_id AS matchId, m.patch AS patch, m.created_at AS createdAt,
              m.avg_rank_score AS matchRankScore, p.team_id AS teamId,
              p.champion_id AS championId, p.role AS role, p.win AS win
       FROM participants p
       JOIN matches m ON m.match_id = p.match_id
       WHERE m.patch = ?
       ORDER BY m.match_id`,
    )
    .iterate(patch) as IterableIterator<MatchRow>;
  const all: Array<RollingMatch & { order: number }> = [];
  for (const group of groupRowsByMatch(rows)) {
    const first = group[0];
    if (first === undefined) continue;
    if (isSealedHoldout(first.matchId, first.createdAt) !== sealed) continue;
    all.push({
      matchId: first.matchId,
      patch: first.patch,
      matchRankScore: first.matchRankScore,
      seed: matchHash(HASH_SALT.rollingMask, first.matchId),
      order: matchHash(HASH_SALT.rollingSample, first.matchId),
      participants: group.map((row) => ({
        teamId: row.teamId,
        championId: row.championId,
        role: row.role,
        win: row.win,
      })),
    });
  }
  const kept =
    all.length > maxMatches
      ? [...all]
          .sort((a, b) => a.order - b.order || a.matchId.localeCompare(b.matchId))
          .slice(0, maxMatches)
      : all;
  return { matches: kept.map(({ order: _order, ...match }) => match), available: all.length };
}

/** Blue-side win rate of the non-sealed matches of `patches` (team-side reference); 0.5 without data. */
function blueWinRate(db: Database.Database, patches: readonly string[]): number {
  if (patches.length === 0) return 0.5;
  const placeholders = patches.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `SELECT m.match_id AS matchId, m.created_at AS createdAt, MAX(p.win) AS blueWin
       FROM matches m JOIN participants p ON p.match_id = m.match_id AND p.team_id = 100
       WHERE m.patch IN (${placeholders})
       GROUP BY m.match_id`,
    )
    .all(...patches) as Array<{ matchId: string; createdAt: number; blueWin: number }>;
  let n = 0;
  let wins = 0;
  for (const row of rows) {
    if (isSealedHoldout(row.matchId, row.createdAt)) continue;
    n += 1;
    wins += row.blueWin;
  }
  return n > 0 ? wins / n : 0.5;
}

export interface RollingPatchReport {
  patch: string;
  trainingPatches: string[];
  /** Matches of the patch in scope (sealed or not, per mode) before the cap. */
  availableMatches: number;
  evaluatedMatches: number;
  points: number;
  blueWinRate: number;
  seconds: number;
}

export interface RollingReport {
  kind: 'rolling' | 'sealed';
  generatedAt: string;
  userRank: Rank;
  roles: Role[];
  /** Evaluated patches, oldest first. */
  window: string[];
  /** Newest stored patch, still open, never evaluated by the rolling mode. */
  openPatch: string | null;
  patches: RollingPatchReport[];
  settings: {
    maxMatchesPerPatch: number;
    maskMax: number;
    resamples: number;
    confidenceLevel: number;
    minGamesPerRole: number;
    logLossTolerance: number;
  };
  summary: RollingSummary | null;
  message: string;
}

/**
 * Patches evaluated by a run. Rolling: the last `window` closed patches (all
 * stored patches but the newest) that have at least one earlier patch to
 * train on. Sealed: every patch with an earlier patch.
 */
export function rollingWindow(
  patches: readonly string[],
  window: number,
  sealed: boolean,
): string[] {
  const sorted = [...patches].sort(comparePatches);
  const trainable = sorted.slice(1);
  if (sealed) return trainable;
  const closed = trainable.slice(0, Math.max(0, sorted.length - 2));
  return closed.slice(Math.max(0, closed.length - window));
}

export async function runRollingCommand(args: readonly string[], dbPath: string): Promise<void> {
  const parsed = parseRollingArgs(args);
  if (!existsSync(dbPath)) {
    log.info(`no database at ${dbPath}`);
    return;
  }
  if (parsed.sealed) {
    log.info(
      'Sealed holdout evaluation (D-161 item 2): owner-triggered only, once per model version. Never run it from a scheduled workflow.',
    );
  }

  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  const settings = {
    maxMatchesPerPatch: parsed.maxMatches,
    maskMax: ROLLING_MASK_MAX,
    resamples: parsed.resamples,
    confidenceLevel: ETL_CONFIG.backtest.confidenceLevel,
    minGamesPerRole: ROLLING_MIN_GAMES_PER_ROLE,
    logLossTolerance: ETL_CONFIG.backtest.logLossTolerance,
  };
  let report: RollingReport;
  try {
    const patches = (
      db.prepare('SELECT DISTINCT patch FROM matches').all() as Array<{ patch: string }>
    )
      .map((row) => row.patch)
      .sort(comparePatches);
    const window = rollingWindow(patches, parsed.window, parsed.sealed);
    const patchReports: RollingPatchReport[] = [];
    const points: RollingPoint[] = [];
    for (const patch of window) {
      const started = Date.now();
      const trainingPatches = patches.filter((p) => comparePatches(p, patch) < 0);
      const { matches, available } = loadPatchMatches(db, patch, parsed.sealed, parsed.maxMatches);
      const championIds = [
        ...new Set(matches.flatMap((match) => match.participants.map((p) => p.championId))),
      ];
      const engine = buildEngineDataForPatches(dbPath, trainingPatches, championIds);
      const blue = blueWinRate(db, trainingPatches);
      const patchPoints = evaluateRollingMatches(matches, engine.dataByRole, blue, {
        roles: parsed.roles,
        userRank: parsed.userRank,
        maskMax: ROLLING_MASK_MAX,
        config: DEFAULT_CONFIG,
      });
      points.push(...patchPoints);
      const seconds = (Date.now() - started) / 1000;
      patchReports.push({
        patch,
        trainingPatches,
        availableMatches: available,
        evaluatedMatches: matches.length,
        points: patchPoints.length,
        blueWinRate: blue,
        seconds,
      });
      log.detail(
        `${patch}: ${matches.length}/${available} matches, ${patchPoints.length} picks, ${seconds.toFixed(1)}s`,
      );
    }

    const summary =
      points.length > 0
        ? summarizeRolling(points, parsed.roles, {
            resamples: settings.resamples,
            confidenceLevel: settings.confidenceLevel,
            minGamesPerRole: settings.minGamesPerRole,
            logLossTolerance: settings.logLossTolerance,
            seed: SUMMARY_SEED,
          })
        : null;
    report = {
      kind: parsed.sealed ? 'sealed' : 'rolling',
      generatedAt: new Date().toISOString(),
      userRank: parsed.userRank,
      roles: parsed.roles,
      window,
      openPatch: parsed.sealed ? null : (patches[patches.length - 1] ?? null),
      patches: patchReports,
      settings,
      summary,
      message: describe(summary, window, parsed.sealed),
    };
  } finally {
    db.close();
  }

  mkdirSync(dirname(parsed.out), { recursive: true });
  writeFileSync(parsed.out, JSON.stringify(report, null, 2), 'utf8');
  log.info(`Rolling evaluation report written to ${parsed.out}`);
  log.detail(report.message);
}

function describe(
  summary: RollingSummary | null,
  window: readonly string[],
  sealed: boolean,
): string {
  if (window.length === 0) {
    return sealed
      ? 'No patch with sealed holdout matches and an earlier patch to train on.'
      : 'No closed patch with an earlier patch to train on: nothing to evaluate.';
  }
  if (summary === null) return 'No pick of the requested roles in the evaluated matches.';
  const model = summary.model.centered;
  const layers = Object.entries(summary.layers)
    .map(([layer, c]) => `${layer} ${c.status}`)
    .join(', ');
  const size = summary.sizeRulePassed
    ? 'size rule met'
    : `size rule NOT met (needs ${ROLLING_MIN_GAMES_PER_ROLE} games per role)`;
  return (
    `${sealed ? 'Sealed holdout' : 'Rolling window'} ${window.join(', ')}: ${summary.points} picks, ${size}. ` +
    `Matchup model vs baseline (candidate-centered): Δlog-loss ${model.interval.meanDelta.toFixed(5)} ` +
    `[${model.interval.ciLower.toFixed(5)}, ${model.interval.ciUpper.toFixed(5)}], ${model.status}. Layers: ${layers}. ` +
    'Nothing is activated by this report: activation also needs the sealed holdout (D-161 item 4).'
  );
}
