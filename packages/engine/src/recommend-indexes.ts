/**
 * @draftorb/engine — Index builders and lookup keys over exported data tables.
 */

import type {
  AllyPairTable,
  BaselineTable,
  ChampionId,
  EnemyPairTable,
  LaneFullTable,
  LaneVsTable,
  RankBucket,
  RecommendData,
  Role,
} from '@draftorb/shared';
import type { DataRow } from './recommend-types.js';
import { MISSING_LANE_ID } from './config.js';
import { nEff, toEquivalentCounts } from './weighting.js';

function toRow(winsW: number, gamesW: number, gamesW2: number): DataRow {
  const nE = nEff(gamesW, gamesW2);
  const { winsE, gamesE } = toEquivalentCounts(winsW, gamesW, gamesW2);
  return { winsW, gamesW, gamesW2, winsE, gamesE, nE };
}

/** Pair lookup key: candidate + other champion + other champion's role. */
export function makePairKey(c: ChampionId, other: ChampionId, role: Role): string {
  return `${c}:${other}:${role}`;
}

/** Key for lane_vs lookups: championId + opponent IDs in lane-group role order. */
export function makeLaneVsKey(c: ChampionId, opp1: ChampionId, opp2: ChampionId): string {
  return `${c}:${opp1}:${opp2}`;
}

/** Key for lane_full lookups: championId + partner + opponents in role order. */
export function makeLaneFullKey(
  c: ChampionId,
  partner: ChampionId,
  opp1: ChampionId,
  opp2: ChampionId,
): string {
  return `${c}:${partner}:${opp1}:${opp2}`;
}

/** Baseline rows for one rank bucket, keyed by championId. */
export function indexBaselines(
  baselines: BaselineTable,
  bucket: RankBucket,
): Map<ChampionId, DataRow> {
  const map = new Map<ChampionId, DataRow>();
  for (const [c, rowBucket, winsW, gamesW, gamesW2, rawGames] of baselines) {
    if (rowBucket !== bucket) continue;
    map.set(c, { ...toRow(winsW, gamesW, gamesW2), rawGames });
  }
  return map;
}

/** Pair rows (ally or enemy) for one rank bucket, keyed by `makePairKey`. */
export function indexPairs(
  pairs: AllyPairTable | EnemyPairTable,
  bucket: RankBucket,
): Map<string, DataRow> {
  const map = new Map<string, DataRow>();
  for (const [c, otherId, role, rowBucket, winsW, gamesW, gamesW2] of pairs) {
    if (rowBucket !== bucket) continue;
    map.set(makePairKey(c, otherId, role), toRow(winsW, gamesW, gamesW2));
  }
  return map;
}

/** lane_vs rows for one rank bucket, keyed by `makeLaneVsKey`. */
export function indexLaneVs(laneVs: LaneVsTable, bucket: RankBucket): Map<string, DataRow> {
  const map = new Map<string, DataRow>();
  for (const [c, opp1, opp2, rowBucket, winsW, gamesW, gamesW2] of laneVs) {
    if (rowBucket !== bucket) continue;
    map.set(makeLaneVsKey(c, opp1, opp2 ?? MISSING_LANE_ID), toRow(winsW, gamesW, gamesW2));
  }
  return map;
}

/** lane_full rows for one rank bucket, keyed by `makeLaneFullKey`. */
export function indexLaneFull(laneFull: LaneFullTable, bucket: RankBucket): Map<string, DataRow> {
  const map = new Map<string, DataRow>();
  for (const [c, partner, opp1, opp2, rowBucket, winsW, gamesW, gamesW2] of laneFull) {
    if (rowBucket !== bucket) continue;
    map.set(
      makeLaneFullKey(c, partner ?? MISSING_LANE_ID, opp1, opp2 ?? MISSING_LANE_ID),
      toRow(winsW, gamesW, gamesW2),
    );
  }
  return map;
}

/** The five table indexes `recommend` needs for one rank bucket. */
export interface BucketIndexes {
  baselineIdx: Map<ChampionId, DataRow>;
  allyPairIdx: Map<string, DataRow>;
  enemyPairIdx: Map<string, DataRow>;
  laneVsIdx: Map<string, DataRow>;
  laneFullIdx: Map<string, DataRow>;
}

/** Builds the five indexes for one bucket — what `recommend` does per call
 * when no shared indexes are provided. */
export function buildBucketIndexes(data: RecommendData, bucket: RankBucket): BucketIndexes {
  return {
    baselineIdx: indexBaselines(data.baselines, bucket),
    allyPairIdx: indexPairs(data.allyPairs, bucket),
    enemyPairIdx: indexPairs(data.enemyPairs, bucket),
    laneVsIdx: indexLaneVs(data.laneVs, bucket),
    laneFullIdx: indexLaneFull(data.laneFull, bucket),
  };
}

/**
 * Per-bucket index cache over one `RecommendData`. Bulk callers (the draft
 * backtest evaluates hundreds of thousands of drafts against the same data)
 * build the indexes once per bucket instead of once per call — the tables
 * are identical for every call, only the bucket differs (B-184). Indexes
 * depend on the data tables only, never on config, so one instance serves
 * every `recommend` variant sharing the same `RecommendData`.
 */
export interface RecommendIndexes {
  forBucket(bucket: RankBucket): BucketIndexes;
}

export function createRecommendIndexes(data: RecommendData): RecommendIndexes {
  const cache = new Map<RankBucket, BucketIndexes>();
  return {
    forBucket(bucket: RankBucket): BucketIndexes {
      let idx = cache.get(bucket);
      if (idx === undefined) {
        idx = buildBucketIndexes(data, bucket);
        cache.set(bucket, idx);
      }
      return idx;
    },
  };
}
