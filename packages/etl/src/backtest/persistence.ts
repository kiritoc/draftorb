/**
 * @draftorb/etl — Champion persistence test (D-161 item 10).
 *
 * Match-level log-loss cannot validate a champion ranking within a patch: even
 * perfect knowledge of champion strength would gain about 0.0003-0.0007
 * log-loss per pick, below what a few thousand matches can resolve. This test
 * works on champion-level aggregates instead. For every closed patch q that
 * has earlier patches, it computes each champion's estimate from the earlier
 * patches exactly as the engine does (rank kernel around the user's bucket,
 * recency decay, `toEquivalentCounts`, `baselinePrior` with a given k0) and
 * regresses the champion's observed win rate on q on that estimate.
 *
 * A well-shrunk estimate has a slope close to one; a slope far below one
 * means too little shrinkage (the champion list is mostly sampling noise).
 * The weighted mean squared error picks the k0 that predicts the next patch
 * best. Intervals come from a bootstrap over (role, champion) clusters, since
 * a champion appears in several patch pairs.
 *
 * Pure and deterministic: no DOM, no Node APIs, no I/O, seeded randomness.
 */

import {
  DEFAULT_CONFIG,
  baselinePrior,
  bucketIndex,
  combinedGameWeight,
  toEquivalentCounts,
  type RankWeightingConfig,
} from '@draftorb/engine';
import type { RankBucket, Role } from '@draftorb/shared';
import { gameBucketIndex } from '../aggregate-shared';
import { mulberry32 } from './draft';

export interface PersistenceRow {
  matchId: string;
  patch: string;
  championId: number;
  role: Role;
  /** 1 when this participant's team won. */
  win: number;
  /** Match average rank score (D-019), the context the aggregates use. */
  matchRankScore: number;
  /** Known participant ranks including the seed (reliability factor, D-019). */
  rankKnownCount: number;
}

export interface PersistenceOptions {
  /** `patches.version_label -> patch_index`; rows with another label are ignored. */
  patchIndex: ReadonlyMap<string, number>;
  /** Prior strengths to compare; 0 is the raw win rate, 20 is the engine default. */
  k0Grid: readonly number[];
  /** Rank bucket the estimates are weighted around. Default DIAMOND. */
  userBucket?: RankBucket;
  /** Minimum effective sample of a champion on the test patch. Default 25. */
  minTestNEff?: number;
  /** Fewer points than this and the role reports insufficient data. Default 30. */
  minPoints?: number;
  /** Roles to report; defaults to every role. */
  roles?: readonly Role[];
  /** Bootstrap resamples over champion clusters. Default 500. */
  resamples?: number;
  /** Two-sided confidence level for the slope interval. Default 0.95. */
  confidenceLevel?: number;
  config?: RankWeightingConfig;
}

export interface PersistenceK0Result {
  k0: number;
  /** Weighted slope of observed next-patch win rate on the estimate; null when undefined. */
  slope: number | null;
  slopeCiLower: number | null;
  slopeCiUpper: number | null;
  intercept: number | null;
  /** Weighted mean squared error of the estimate as a prediction of the next patch. */
  mse: number;
}

export interface PersistenceRoleReport {
  role: Role;
  /** Test patches that contributed (closed, with at least one earlier patch). */
  testPatches: string[];
  /** (champion, test patch) points used. */
  points: number;
  /** Distinct champions behind the points. */
  champions: number;
  insufficientData: boolean;
  byK0: PersistenceK0Result[];
  /** k0 with the lowest weighted MSE; null when insufficient data. */
  bestK0: number | null;
  /** True when the best k0 is the largest grid value: the grid may be too narrow. */
  bestAtGridEdge: boolean;
}

export interface PersistenceReport {
  schemaVersion: 1;
  userBucket: RankBucket;
  minTestNEff: number;
  k0Grid: number[];
  roles: PersistenceRoleReport[];
}

const ALL_ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];
const PERSISTENCE_SEED = 0x51ed270b;

/** Rank- and reliability-weighted sums of one (role, champion) on one patch. */
interface Acc {
  w: number;
  w2: number;
  wins: number;
}

export interface PersistencePoint {
  cluster: string;
  /** Observed rank-weighted win rate on the test patch. */
  y: number;
  /** Weight: the test patch's effective sample. */
  v: number;
  /** Training estimate per grid value, in grid order. */
  x: number[];
}

function key(role: Role, championId: number): string {
  return `${role}:${championId}`;
}

/** Per patch, per (role, champion): sums of the rank kernel weight (no recency). */
function accumulate(
  rows: Iterable<PersistenceRow>,
  options: PersistenceOptions,
  config: RankWeightingConfig,
  userIdx: number,
): Map<string, Map<string, Acc>> {
  const byPatch = new Map<string, Map<string, Acc>>();
  for (const row of rows) {
    if (!options.patchIndex.has(row.patch)) continue;
    // Recency is applied later, per training window: weight here has none.
    const w = combinedGameWeight(
      gameBucketIndex(row.matchRankScore),
      userIdx,
      0,
      0,
      row.rankKnownCount,
      config,
    );
    if (w <= 0) continue;
    let patchMap = byPatch.get(row.patch);
    if (patchMap === undefined) {
      patchMap = new Map<string, Acc>();
      byPatch.set(row.patch, patchMap);
    }
    const k = key(row.role, row.championId);
    const acc = patchMap.get(k) ?? { w: 0, w2: 0, wins: 0 };
    acc.w += w;
    acc.w2 += w * w;
    acc.wins += w * row.win;
    patchMap.set(k, acc);
  }
  return byPatch;
}

interface Sums {
  v: number;
  vx: number;
  vy: number;
  vxx: number;
  vxy: number;
}

const ZERO_SUMS: Sums = { v: 0, vx: 0, vy: 0, vxx: 0, vxy: 0 };

function addSums(a: Sums, b: Sums): Sums {
  return {
    v: a.v + b.v,
    vx: a.vx + b.vx,
    vy: a.vy + b.vy,
    vxx: a.vxx + b.vxx,
    vxy: a.vxy + b.vxy,
  };
}

function slopeOf(s: Sums): { slope: number; intercept: number } | null {
  if (s.v <= 0) return null;
  const varX = s.vxx - (s.vx * s.vx) / s.v;
  // A (nearly) constant estimate carries no slope.
  if (varX < 1e-12 * s.v) return null;
  const slope = (s.vxy - (s.vx * s.vy) / s.v) / varX;
  return { slope, intercept: (s.vy - slope * s.vx) / s.v };
}

function percentile(sorted: readonly number[], q: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)));
  return sorted[index] ?? 0;
}

/** One prior strength's regression of observed win rate on the estimate. */
export interface PersistenceGridResult {
  /** The prior strength (k0 for the champion test, k/kLane for matchups). */
  prior: number;
  slope: number | null;
  slopeCiLower: number | null;
  slopeCiUpper: number | null;
  intercept: number | null;
  mse: number;
}

export interface PersistenceGridEvaluation {
  insufficientData: boolean;
  /** Distinct clusters behind the points. */
  clusters: number;
  byPrior: PersistenceGridResult[];
  bestPrior: number | null;
  bestAtGridEdge: boolean;
}

/**
 * Weighted regression of `point.y` on each grid column of `point.x`, with a
 * bootstrap interval over `point.cluster` resamples. Shared by the champion
 * persistence test (k0) and the matchup persistence test (k, kLane).
 */
export function evaluatePersistenceGrid(
  points: readonly PersistencePoint[],
  grid: readonly number[],
  options: {
    resamples?: number;
    confidenceLevel?: number;
    minPoints?: number;
    /** Base seed for the per-grid-point bootstrap; each grid index adds its own. */
    seed?: number;
  } = {},
): PersistenceGridEvaluation {
  const minPoints = options.minPoints ?? 30;
  const clusters = new Map<string, PersistencePoint[]>();
  for (const point of points) {
    const list = clusters.get(point.cluster) ?? [];
    list.push(point);
    clusters.set(point.cluster, list);
  }
  const base = { insufficientData: points.length < minPoints, clusters: clusters.size };
  if (base.insufficientData) {
    return { ...base, byPrior: [], bestPrior: null, bestAtGridEdge: false };
  }

  const resamples = options.resamples ?? 500;
  const level = options.confidenceLevel ?? 0.95;
  const seed = options.seed ?? PERSISTENCE_SEED;
  const clusterList = [...clusters.values()];
  const byPrior: PersistenceGridResult[] = [];
  for (const [g, prior] of grid.entries()) {
    const clusterSums = clusterList.map((list) =>
      list.reduce<Sums>((acc, p) => {
        const x = p.x[g] ?? 0;
        return addSums(acc, {
          v: p.v,
          vx: p.v * x,
          vy: p.v * p.y,
          vxx: p.v * x * x,
          vxy: p.v * x * p.y,
        });
      }, ZERO_SUMS),
    );
    const total = clusterSums.reduce(addSums, ZERO_SUMS);
    const fit = slopeOf(total);
    let mseNumerator = 0;
    let weight = 0;
    for (const p of points) {
      const error = p.y - (p.x[g] ?? 0);
      mseNumerator += p.v * error * error;
      weight += p.v;
    }

    let lower: number | null = null;
    let upper: number | null = null;
    if (fit !== null && resamples > 0) {
      const rand = mulberry32(seed + g);
      const slopes: number[] = [];
      for (let r = 0; r < resamples; r += 1) {
        let drawn = ZERO_SUMS;
        for (let c = 0; c < clusterSums.length; c += 1) {
          const picked = clusterSums[Math.floor(rand() * clusterSums.length)];
          if (picked !== undefined) drawn = addSums(drawn, picked);
        }
        const resampled = slopeOf(drawn);
        if (resampled !== null) slopes.push(resampled.slope);
      }
      if (slopes.length > 0) {
        slopes.sort((a, b) => a - b);
        lower = percentile(slopes, (1 - level) / 2);
        upper = percentile(slopes, 1 - (1 - level) / 2);
      }
    }
    byPrior.push({
      prior,
      slope: fit?.slope ?? null,
      slopeCiLower: lower === null || fit === null ? null : Math.min(lower, fit.slope),
      slopeCiUpper: upper === null || fit === null ? null : Math.max(upper, fit.slope),
      intercept: fit?.intercept ?? null,
      mse: weight > 0 ? mseNumerator / weight : 0,
    });
  }

  let best = byPrior[0];
  for (const result of byPrior) {
    if (best === undefined || result.mse < best.mse) best = result;
  }
  const largest = Math.max(...grid);
  return {
    ...base,
    byPrior,
    bestPrior: best?.prior ?? null,
    bestAtGridEdge: best !== undefined && best.prior === largest && grid.length > 1,
  };
}

function evaluateRole(
  role: Role,
  points: readonly PersistencePoint[],
  testPatches: string[],
  options: PersistenceOptions,
): PersistenceRoleReport {
  const grid = [...options.k0Grid];
  const evalResult = evaluatePersistenceGrid(points, grid, {
    resamples: options.resamples,
    confidenceLevel: options.confidenceLevel,
    minPoints: options.minPoints,
  });
  const byK0: PersistenceK0Result[] = evalResult.byPrior.map((r) => ({
    k0: r.prior,
    slope: r.slope,
    slopeCiLower: r.slopeCiLower,
    slopeCiUpper: r.slopeCiUpper,
    intercept: r.intercept,
    mse: r.mse,
  }));
  return {
    role,
    testPatches,
    points: points.length,
    champions: evalResult.clusters,
    insufficientData: evalResult.insufficientData,
    byK0: evalResult.insufficientData ? [] : byK0,
    bestK0: evalResult.bestPrior,
    bestAtGridEdge: evalResult.bestAtGridEdge,
  };
}

/**
 * Runs the persistence test over every closed patch with earlier patches.
 * The latest patch is never a test patch: it is still open (D-161).
 */
export function runPersistenceTest(
  rows: Iterable<PersistenceRow>,
  options: PersistenceOptions,
): PersistenceReport {
  const config = options.config ?? DEFAULT_CONFIG;
  const userBucket = options.userBucket ?? 'DIAMOND';
  const userIdx = bucketIndex(userBucket);
  const minTestNEff = options.minTestNEff ?? 25;
  const roles = options.roles ?? ALL_ROLES;
  const grid = [...options.k0Grid];

  const byPatch = accumulate(rows, options, config, userIdx);
  const labels = [...byPatch.keys()].sort(
    (a, b) => (options.patchIndex.get(a) ?? 0) - (options.patchIndex.get(b) ?? 0),
  );
  const idx = (label: string): number => options.patchIndex.get(label) ?? 0;

  const pointsByRole = new Map<Role, PersistencePoint[]>();
  const testPatchesByRole = new Map<Role, Set<string>>();
  // A patch is closed when a later patch exists; the latest one is skipped.
  for (let q = 1; q < labels.length - 1; q += 1) {
    const testLabel = labels[q] as string;
    const testAcc = byPatch.get(testLabel);
    if (testAcc === undefined) continue;
    const earlier = labels.slice(0, q);
    const currentIdx = idx(earlier[earlier.length - 1] as string);

    // Training sums with recency relative to the last earlier patch.
    const training = new Map<string, Acc>();
    for (const label of earlier) {
      const factor = config.decay ** (currentIdx - idx(label));
      for (const [k, acc] of byPatch.get(label) ?? []) {
        const sum = training.get(k) ?? { w: 0, w2: 0, wins: 0 };
        sum.w += factor * acc.w;
        sum.w2 += factor * factor * acc.w2;
        sum.wins += factor * acc.wins;
        training.set(k, sum);
      }
    }

    for (const [k, test] of testAcc) {
      const [roleText, championText] = k.split(':');
      const role = roleText as Role;
      if (!roles.includes(role)) continue;
      const train = training.get(k);
      if (train === undefined || train.w <= 0 || test.w <= 0) continue;
      const testNEff = (test.w * test.w) / test.w2;
      if (testNEff < minTestNEff) continue;
      const { winsE, gamesE } = toEquivalentCounts(train.wins, train.w, train.w2);
      const x = grid.map((k0) => baselinePrior(winsE, gamesE, k0));
      const list = pointsByRole.get(role) ?? [];
      list.push({
        cluster: `${role}:${championText}`,
        y: test.wins / test.w,
        v: testNEff,
        x,
      });
      pointsByRole.set(role, list);
      const patches = testPatchesByRole.get(role) ?? new Set<string>();
      patches.add(testLabel);
      testPatchesByRole.set(role, patches);
    }
  }

  return {
    schemaVersion: 1,
    userBucket,
    minTestNEff,
    k0Grid: grid,
    roles: roles.map((role) =>
      evaluateRole(
        role,
        pointsByRole.get(role) ?? [],
        [...(testPatchesByRole.get(role) ?? [])].sort((a, b) => idx(a) - idx(b)),
        options,
      ),
    ),
  };
}
