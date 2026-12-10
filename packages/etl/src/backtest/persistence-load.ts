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

/** `patches.version_label -> patch_index`, oldest first. */
export function loadPatchIndex(db: Database.Database): Map<string, number> {
  const rows = db
    .prepare('SELECT version_label, patch_index FROM patches ORDER BY patch_index')
    .all() as Array<{ version_label: string; patch_index: number }>;
  return new Map(rows.map((row) => [row.version_label, row.patch_index]));
}
