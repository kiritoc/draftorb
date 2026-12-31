/**
 * @draftorb/etl — Shared helpers for the aggregation modules.
 *
 * The four aggregators (role_prob, baseline, pair/lane tables, rune contexts)
 * share the same patch-window, weighting and streaming patterns; these
 * helpers centralise them (audit batch 3, no behavior change).
 */

import type Database from 'better-sqlite3';

import { RANK_BUCKET_ORDER } from '@draftorb/engine';

/** Patches are stored as "major.minor" (RIOT_API.md). Re-exported by ./aggregate. */
export const PATCH_PATTERN = /^\d+\.\d+$/;

/** Throws the existing `Invalid patch "${patch}". Expected a format like "16.21".` error. */
export function assertPatchFormat(patch: string | undefined): void {
  if (patch !== undefined && !PATCH_PATTERN.test(patch)) {
    throw new Error(`Invalid patch "${patch}". Expected a format like "16.21".`);
  }
}

export interface PatchWindow {
  patches: readonly string[]; // version labels, sorted by patch_index
  patchIndex: ReadonlyMap<string, number>; // version_label -> patch_index (<= bound)
  currentPatchIndex: number; // snapshot index, else max stored patch_index (-1 when empty)
  snapshotIndex?: number; // resolved patch_index of the snapshot patch
  /** Distinct stored `matches.patch` labels absent from `patches` (orphans, D-055). */
  orphanLabels: readonly string[];
  /** Number of stored matches whose patch label is orphaned (excluded from aggregates). */
  orphanMatches: number;
}

/**
 * Patch window from the `patches` table (D-043, SPECS §12): `patch_index` is
 * the real release ordinal, so gaps between collected patches count as real
 * patch distance (supersedes D-033's dense-over-stored-patches index).
 *
 * The window covers every `patches` row with `patch_index <= bound`, where
 * bound is the snapshot index (or +infinity). `currentPatchIndex` is the
 * snapshot index when given — promoted even with no stored games at it, as
 * before — else the highest `patch_index` among stored matches. Stored match
 * labels absent from `patches` cannot be ordered: they are excluded from the
 * aggregates and reported via `orphanLabels`/`orphanMatches` so the exclusion
 * is never silent (D-055).
 */
export function loadPatchWindow(db: Database.Database, snapshotPatch?: string): PatchWindow {
  const allPatches = db
    .prepare('SELECT version_label, patch_index FROM patches ORDER BY patch_index')
    .all() as Array<{ version_label: string; patch_index: number }>;
  const indexByLabel = new Map(allPatches.map((row) => [row.version_label, row.patch_index]));

  let snapshotIndex: number | undefined;
  if (snapshotPatch !== undefined) {
    snapshotIndex = indexByLabel.get(snapshotPatch);
    if (snapshotIndex === undefined) {
      throw new Error(
        `Unknown patch "${snapshotPatch}": not present in the patches table (run \`pnpm etl aggregate\` to refresh it).`,
      );
    }
  }

  const storedRows = db
    .prepare('SELECT patch, COUNT(*) AS n FROM matches GROUP BY patch')
    .all() as Array<{ patch: string; n: number }>;
  const storedLabels = storedRows.map((row) => row.patch);

  const orphans = storedRows.filter((row) => indexByLabel.get(row.patch) === undefined);
  const orphanLabels = orphans.map((row) => row.patch).sort();
  const orphanMatches = orphans.reduce((sum, row) => sum + row.n, 0);

  const inWindow = storedLabels
    .map((label) => ({ label, index: indexByLabel.get(label) }))
    .filter(
      (entry): entry is { label: string; index: number } =>
        entry.index !== undefined && (snapshotIndex === undefined || entry.index <= snapshotIndex),
    );

  if (inWindow.length === 0) {
    return {
      patches: [],
      patchIndex: new Map(),
      currentPatchIndex: -1,
      snapshotIndex,
      orphanLabels,
      orphanMatches,
    };
  }

  const bound = snapshotIndex ?? Math.max(...inWindow.map((entry) => entry.index));
  const patchIndex = new Map<string, number>();
  const patches: string[] = [];
  for (const row of allPatches) {
    if (row.patch_index > bound) break;
    patchIndex.set(row.version_label, row.patch_index);
    patches.push(row.version_label);
  }
  return {
    patches,
    patchIndex,
    currentPatchIndex: bound,
    snapshotIndex,
    orphanLabels,
    orphanMatches,
  };
}

/** rank_score scale: integer part = RANK_BUCKET_ORDER index (6.5 = DIAMOND); clamped to [0, last bucket]. */
export function gameBucketIndex(rankScore: number): number {
  return Math.max(0, Math.min(Math.floor(rankScore), RANK_BUCKET_ORDER.length - 1));
}

export interface WeightedCounts {
  winsW: number;
  gamesW: number;
  gamesW2: number;
}

/** Per-player weighted counts for the D-102 evidence rule. */
export type PlayerWeight = WeightedCounts;

/** Aggregation row that keeps one PlayerWeight per distinct puuid. */
export interface EvidenceWeighted extends WeightedCounts {
  playerWeights: Map<string, PlayerWeight>;
}

/**
 * Get-or-create an evidence row, then add `w`/`win` to `puuid`'s share only.
 * Row-level winsW/gamesW/gamesW2 stay zero until `finalizeEvidenceCounts`
 * applies the per-player cap.
 */
export function accumulatePlayerWeighted<T extends EvidenceWeighted>(
  map: Map<string, T>,
  key: string,
  puuid: string,
  w: number,
  win: number,
  create: () => T,
): T {
  let row = map.get(key);
  if (row === undefined) {
    row = create();
    map.set(key, row);
  }
  let player = row.playerWeights.get(puuid);
  if (player === undefined) {
    player = { winsW: 0, gamesW: 0, gamesW2: 0 };
    row.playerWeights.set(puuid, player);
  }
  player.winsW += w * win;
  player.gamesW += w;
  player.gamesW2 += w * w;
  return row;
}

/**
 * Apply the D-102 per-player cap: each player's gamesW is capped at `cap`,
 * and that player's winsW/gamesW2 are scaled by the same factor so ratios and
 * n_eff are preserved. Returns row counts plus the distinct player count.
 */
export function finalizeEvidenceCounts(
  row: EvidenceWeighted,
  cap: number,
): { winsW: number; gamesW: number; gamesW2: number; players: number } {
  let winsW = 0;
  let gamesW = 0;
  let gamesW2 = 0;
  for (const player of row.playerWeights.values()) {
    const capped = Math.min(player.gamesW, cap);
    const scale = player.gamesW > 0 ? capped / player.gamesW : 0;
    winsW += player.winsW * scale;
    gamesW += capped;
    gamesW2 += player.gamesW2 * scale * scale;
  }
  return { winsW, gamesW, gamesW2, players: row.playerWeights.size };
}

/**
 * Get-or-create `map.get(key)` via `create()` (which returns the row with
 * zeroed counts), then add winsW += w*win, gamesW += w, gamesW2 += w*w.
 * Returns the row so callers can bump extra fields (`games += 1`,
 * `puuids.add(...)`).
 */
export function accumulateWeighted<T extends WeightedCounts>(
  map: Map<string, T>,
  key: string,
  w: number,
  win: number,
  create: () => T,
): T {
  let row = map.get(key);
  if (row === undefined) {
    row = create();
    map.set(key, row);
  }
  row.winsW += w * win;
  row.gamesW += w;
  row.gamesW2 += w * w;
  return row;
}

/**
 * Yields consecutive rows sharing the same matchId (input must be ORDER BY
 * match_id). Streams: holds only one match in memory.
 */
export function* groupRowsByMatch<R extends { matchId: string }>(
  rows: Iterable<R>,
): Generator<R[]> {
  let current: R[] | undefined;
  for (const row of rows) {
    if (current === undefined || (current[0] as R).matchId !== row.matchId) {
      if (current !== undefined) yield current;
      current = [row];
    } else {
      current.push(row);
    }
  }
  if (current !== undefined) yield current;
}

/** teamId -> participants, preserving input order. */
export function partitionByTeam<P extends { teamId: number }>(
  participants: readonly P[],
): Map<number, P[]> {
  const teams = new Map<number, P[]>();
  for (const p of participants) {
    const team = teams.get(p.teamId);
    if (team === undefined) {
      teams.set(p.teamId, [p]);
    } else {
      team.push(p);
    }
  }
  return teams;
}

/*
 * Memory bound: champion-keyed aggregators work on one batch of champions at a
 * time. Every batch re-reads nearly every match (10 champions per match), so
 * run time grows with the batch count: keep it as low as the heap allows. One
 * batch per champion made the ETL exceed the 6h job limit.
 */
export const CHAMPION_BATCHES = 2;

export interface ChampionBatch {
  has: (championId: number) => boolean;
  /** Parameter of CHAMPION_MATCHES_FROM. */
  param: string;
}

export function listChampionBatches(db: Database.Database): ChampionBatch[] {
  const ids = db
    .prepare('SELECT DISTINCT champion_id FROM participants ORDER BY champion_id')
    .pluck()
    .all() as number[];
  const size = Math.max(1, Math.ceil(ids.length / CHAMPION_BATCHES));
  const batches: ChampionBatch[] = [];
  for (let start = 0; start < ids.length; start += size) {
    const batch = new Set(ids.slice(start, start + size));
    batches.push({ has: (id) => batch.has(id), param: JSON.stringify([...batch]) });
  }
  return batches;
}

/**
 * FROM clause yielding every participant `p` (with its match `m`) of the
 * matches where a champion of the batch bound to `?` was played.
 */
export const CHAMPION_MATCHES_FROM = `
  FROM (SELECT DISTINCT match_id FROM participants
         WHERE champion_id IN (SELECT value FROM json_each(?))) c
  CROSS JOIN matches m ON m.match_id = c.match_id
  CROSS JOIN participants p ON p.match_id = c.match_id`;
