/**
 * @draftorb/etl — Engine inputs for the backtests, from a training window.
 *
 * The source database is attached read-only into a throwaway in-memory
 * database that holds only the matches of the training patches, then
 * aggregated with the snapshot set to the last of them — the same code path
 * as `pnpm etl aggregate`, so recency is relative to the patch before the
 * evaluated one (D-023). The real aggregate tables are never touched.
 */
import Database from 'better-sqlite3';
import { join } from 'node:path';

import { DEFAULT_CONFIG } from '@draftorb/engine';

import { aggregateRoleProb } from '../aggregate';
import { aggregateBaseline } from '../aggregate-baseline';
import { aggregatePairTables } from '../aggregate-pairs';
import { defaultManualDataDir } from '../config/paths';
import { migrate } from '../db';
import { isSealedHoldout } from '../sealed-holdout';
import type { BacktestEngineData } from './draft';
import { buildRoleRecommendData, loadChampionTagsMap } from './recommend-data';

/**
 * Engine inputs aggregated from the stored matches of `includedPatches`
 * only (oldest first), with the snapshot set to the last of them. Sealed
 * holdout matches (D-161 item 2) never enter: they are excluded from every
 * training and tuning step (B-182). `extraChampionIds` widens the candidate
 * enumeration with champions seen in the evaluated matches.
 */
export function buildEngineDataForPatches(
  dbPath: string,
  includedPatches: readonly string[],
  extraChampionIds: readonly number[],
): BacktestEngineData {
  const snapshotPatch = includedPatches[includedPatches.length - 1];
  if (snapshotPatch === undefined) {
    return { dataByRole: {} };
  }

  const memory = new Database(':memory:');
  try {
    migrate(memory);
    memory.function('is_sealed_holdout', { deterministic: true }, (matchId, createdAt) =>
      isSealedHoldout(String(matchId), Number(createdAt)) ? 1 : 0,
    );
    memory.exec(`ATTACH DATABASE '${dbPath.replaceAll("'", "''")}' AS src`);
    try {
      const includeList = [...includedPatches];
      const placeholders = includeList.map(() => '?').join(', ');
      memory
        .prepare(
          `INSERT INTO matches SELECT * FROM src.matches
           WHERE patch IN (${placeholders}) AND is_sealed_holdout(match_id, created_at) = 0`,
        )
        .run(...includeList);
      memory
        .prepare(
          `INSERT INTO participants SELECT * FROM src.participants
           WHERE match_id IN (SELECT match_id FROM matches)`,
        )
        .run();
      // The training-window aggregates resolve labels through `patches`
      // (D-043); copy the catalog into the in-memory database so the live
      // table is never touched (D-055).
      const hasPatches = memory
        .prepare(`SELECT 1 FROM src.sqlite_master WHERE type = 'table' AND name = 'patches'`)
        .get();
      if (hasPatches !== undefined) {
        memory
          .prepare(
            `INSERT INTO patches (patch_index, version_label)
             SELECT patch_index, version_label FROM src.patches`,
          )
          .run();
      }
    } finally {
      memory.exec('DETACH DATABASE src');
    }

    aggregateRoleProb(memory, { patch: snapshotPatch });
    aggregateBaseline(memory, { patch: snapshotPatch });
    aggregatePairTables(memory, { patch: snapshotPatch });

    const championIds = [
      ...new Set<number>([
        ...(
          memory.prepare('SELECT DISTINCT champion_id AS id FROM participants').all() as Array<{
            id: number;
          }>
        ).map((r) => r.id),
        ...extraChampionIds,
      ]),
    ].sort((a, b) => a - b);

    const tags = loadChampionTagsMap(join(defaultManualDataDir(), 'champion-tags.json'));
    const dataByRole = buildRoleRecommendData(memory, {
      exportMinGames: DEFAULT_CONFIG.exportMinGames,
      tags,
      championIds,
    });
    return { dataByRole };
  } finally {
    memory.close();
  }
}
