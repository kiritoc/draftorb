/**
 * @draftorb/etl — Database access for the persistence test (D-161 item 10).
 *
 * Streams one row per stored participant. Sealed holdout matches (D-161
 * item 2, D-169 item 4) are left out: choosing a prior strength is a tuning
 * step, and nothing sealed may take part in tuning.
 */
import type Database from 'better-sqlite3';
import type { Role } from '@draftorb/shared';
import { isSealedHoldout } from '../sealed-holdout';
import { groupRowsByMatch } from '../aggregate-shared';
import type { MatchupMatch, MatchupParticipant } from './persistence-matchup';
import type { PersistenceRow } from './persistence';

interface RawRow {
  matchId: string;
  patch: string;
  championId: number;
  role: Role;
  win: number;
  matchRankScore: number;
  rankKnownCount: number;
  createdAt: number;
}

/** Participant rows of every stored match that is not in the sealed holdout. */
export function* loadPersistenceRows(db: Database.Database): Generator<PersistenceRow> {
  const statement = db.prepare(
    `SELECT m.match_id AS matchId, m.patch AS patch, p.champion_id AS championId,
            p.role AS role, p.win AS win, m.avg_rank_score AS matchRankScore,
            m.rank_known_count AS rankKnownCount, m.created_at AS createdAt
     FROM participants p
     JOIN matches m ON m.match_id = p.match_id`,
  );
  for (const row of statement.iterate() as IterableIterator<RawRow>) {
    if (isSealedHoldout(row.matchId, row.createdAt)) continue;
    yield {
      matchId: row.matchId,
      patch: row.patch,
      championId: row.championId,
      role: row.role,
      win: row.win,
      matchRankScore: row.matchRankScore,
      rankKnownCount: row.rankKnownCount,
    };
  }
}

interface MatchupRawRow {
  matchId: string;
  patch: string;
  teamId: number;
  championId: number;
  role: Role;
  win: number;
  rankScore: number;
  rankKnownCount: number;
  createdAt: number;
}

/**
 * Stored matches with their full roster, one match at a time (input ordered
 * by match_id). Sealed holdout matches are left out, same as
 * `loadPersistenceRows`. Used by the matchup persistence test, which needs
 * the whole draft context of every participant.
 */
export function* loadMatchupMatches(db: Database.Database): Generator<MatchupMatch> {
  const statement = db.prepare(
    `SELECT m.match_id AS matchId, m.patch AS patch, p.team_id AS teamId,
            p.champion_id AS championId, p.role AS role, p.win AS win,
            m.avg_rank_score AS rankScore, m.rank_known_count AS rankKnownCount,
            m.created_at AS createdAt
     FROM participants p
     JOIN matches m ON m.match_id = p.match_id
     ORDER BY p.match_id`,
  );
  for (const group of groupRowsByMatch(statement.iterate() as Iterable<MatchupRawRow>)) {
    const first = group[0];
    if (first === undefined || isSealedHoldout(first.matchId, first.createdAt)) continue;
    const participants: MatchupParticipant[] = group.map((row) => ({
      teamId: row.teamId,
      championId: row.championId,
      role: row.role,
      win: row.win,
    }));
    yield {
      patch: first.patch,
      rankScore: first.rankScore,
      rankKnownCount: first.rankKnownCount,
      participants,
    };
  }
}

/** `patches.version_label -> patch_index`, oldest first. */
export function loadPatchIndex(db: Database.Database): Map<string, number> {
  const rows = db
    .prepare('SELECT version_label, patch_index FROM patches ORDER BY patch_index')
    .all() as Array<{ version_label: string; patch_index: number }>;
  return new Map(rows.map((row) => [row.version_label, row.patch_index]));
}
