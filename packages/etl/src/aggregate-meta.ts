/**
 * @draftorb/etl — Aggregate snapshot metadata (D-055).
 *
 * `pnpm etl aggregate` records which patch catalog state its output was
 * computed against, so a published snapshot stays explainable after the
 * `patches` table later grows. The record lives in `ingest_state` under
 * `AGGREGATE_SNAPSHOT_KEY` and is exported verbatim as `patch-meta.json`.
 */

import type Database from 'better-sqlite3';

import { patchMetaSchema, type PatchMeta } from '@draftorb/shared';

import { AGGREGATE_SNAPSHOT_KEY } from './patches';

/**
 * Patch-catalog metadata of one aggregate run: which label was aggregated,
 * its `patch_index`, the `currentPatchIndex` used for recency, and the
 * catalog's max index at the time. Same shape as the exported
 * `patch-meta.json` (shared `PatchMeta`, B-135).
 */
export type AggregateSnapshotMeta = PatchMeta;

/** Persists the aggregate snapshot metadata in `ingest_state` (upsert). */
export function recordAggregateSnapshot(db: Database.Database, meta: AggregateSnapshotMeta): void {
  const valid = patchMetaSchema.parse(meta);
  db.prepare(
    `INSERT INTO ingest_state (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(AGGREGATE_SNAPSHOT_KEY, JSON.stringify(valid));
}

/** Stored snapshot: absent, present but not a valid `PatchMeta`, or valid. */
export type AggregateSnapshotRead =
  | { readonly state: 'absent' }
  | { readonly state: 'invalid' }
  | { readonly state: 'ok'; readonly meta: AggregateSnapshotMeta };

/** Reads and validates the stored snapshot with the shared schema (B-135). */
export function readAggregateSnapshotState(db: Database.Database): AggregateSnapshotRead {
  const row = db
    .prepare('SELECT value FROM ingest_state WHERE key = ?')
    .get(AGGREGATE_SNAPSHOT_KEY) as { value: string } | undefined;
  if (row === undefined) return { state: 'absent' };
  let raw: unknown;
  try {
    raw = JSON.parse(row.value);
  } catch {
    return { state: 'invalid' };
  }
  const parsed = patchMetaSchema.safeParse(raw);
  return parsed.success ? { state: 'ok', meta: parsed.data } : { state: 'invalid' };
}

/** Reads the recorded aggregate snapshot metadata (`undefined` when absent or invalid). */
export function readAggregateSnapshot(db: Database.Database): AggregateSnapshotMeta | undefined {
  const read = readAggregateSnapshotState(db);
  return read.state === 'ok' ? read.meta : undefined;
}
