/**
 * @draftorb/etl — Matchup persistence test (k / kLane priors).
 *
 * Companion of the champion persistence test (D-161 item 10) for the matchup
 * shrinkage priors: `k` on pair terms and `kLane` on lane terms (SPECS §5,
 * D-021). Champion-level aggregates cannot say whether a *matchup* estimate
 * survives to the next patch, so this test works on matchup cells instead.
 *
 * For every closed patch q with earlier patches, each cell's win rate is
 * estimated from the earlier patches exactly as the engine shrinks it —
 * rank kernel around the user's bucket, recency decay, equivalent counts,
 * `(winsE + k*q0)/(gamesE + k)` — and regressed on the cell's observed
 * rank-weighted win rate on q. A well-shrunk estimate has a slope near one;
 * the weighted MSE picks the prior strength that predicts the next patch
 * best. Bootstrap intervals resample cells, since a cell appears in several
 * patch pairs.
 *
 * Cells mirror the aggregation (`aggregate-pairs.ts`) and the engine lookup
 * keys: pair cells per (side, champion, other champion, other role) —
 * `pairAlly`/`pairEnemy` — and lane cells `laneVs`/`laneFull` keyed like
 * `lane_vs`/`lane_full`. Lane cells are only emitted for non-1v1 lane groups:
 * for TOP/JUNGLE/MID the engine skips them (B-179: `lane_vs` would duplicate
 * the enemy pair cell), so there is no distinct prior to test. The pooled
 * `pair` and `lane` groups combine the families the single config values
 * `k` and `kLane` actually serve.
 *
 * Prior `q0`: the champion's baseline prior `p0` for (role, champion) — the
 * layer below the pairs. For lane cells the engine shrinks toward the
 * running prediction (baseline + pair terms); at cell level that prediction
 * averages out to `p0` across drafts, so `p0` is the first-order prior
 * (documented assumption, see docs/DECISIONS.md).
 *
 * Pure and deterministic: no DOM, no Node APIs, no I/O, seeded randomness.
 */

import {
  DEFAULT_CONFIG,
  DEFAULT_LANE_GROUPS,
  baselinePrior,
  bucketIndex,
  combinedGameWeight,
  roleBaselineK0,
  shrink,
  toEquivalentCounts,
  type RankWeightingConfig,
} from '@draftorb/engine';
import type { RankBucket, Role } from '@draftorb/shared';
import { gameBucketIndex } from '../aggregate-shared';
import {
  evaluatePersistenceGrid,
  type PersistenceGridResult,
  type PersistencePoint,
} from './persistence';

/** One participant row of a stored match (team context resolved by the caller). */
export interface MatchupParticipant {
  teamId: number;
  championId: number;
  role: Role;
  /** 1 when this participant's team won. */
  win: number;
}

/** One stored match with its full roster (sealed holdout already excluded). */
export interface MatchupMatch {
  patch: string;
  /** Match average rank score (D-019), the context the aggregates use. */
  rankScore: number;
  /** Known participant ranks including the seed (reliability factor, D-019). */
  rankKnownCount: number;
  participants: readonly MatchupParticipant[];
}

export type MatchupCellFamily = 'pairAlly' | 'pairEnemy' | 'laneVs' | 'laneFull';
/** `pair` pools both pair families (config `k`); `lane` pools both lane families (config `kLane`). */
export type MatchupGroup = MatchupCellFamily | 'pair' | 'lane';

const MATCHUP_FAMILIES: readonly MatchupCellFamily[] = [
  'pairAlly',
  'pairEnemy',
  'laneVs',
  'laneFull',
];
/** Report order: pooled decision groups first, then the per-family splits. */
const MATCHUP_GROUPS: readonly MatchupGroup[] = [
  'pair',
  'lane',
  'pairAlly',
  'pairEnemy',
  'laneVs',
  'laneFull',
];

const ALL_ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];
/** Fixed seed for every bootstrap run so reports are byte-reproducible. */
const MATCHUP_PERSISTENCE_SEED = 0x7a11c0de;
/** Roles whose lane group is 1v1: lane cells duplicate pair cells (B-179). */
const LANE_CELL_ROLES = new Set<Role>(
  ALL_ROLES.filter((role) => !DEFAULT_LANE_GROUPS[role].oneToOne),
);

export interface MatchupPersistenceOptions {
  /** `patches.version_label -> patch_index`; matches with another label are ignored. */
  patchIndex: ReadonlyMap<string, number>;
  /** Prior strengths for pair cells (`k`); 0 is the raw win rate. */
  kGrid: readonly number[];
  /** Prior strengths for lane cells (`kLane`); 0 is the raw win rate. */
  kLaneGrid: readonly number[];
  /** Roles to report; defaults to every role. */
  roles?: readonly Role[];
  /** Rank bucket the estimates are weighted around. Default DIAMOND. */
  userBucket?: RankBucket;
  /** Minimum effective sample of a cell on the test patch. Default 25. */
  minTestNEff?: number;
  /** Fewer points than this and the group reports insufficient data. Default 30. */
  minPoints?: number;
  /** Bootstrap resamples over cell clusters. Default 500. */
  resamples?: number;
  /** Two-sided confidence level for the slope interval. Default 0.95. */
  confidenceLevel?: number;
  config?: RankWeightingConfig;
}

export interface MatchupGroupReport {
  group: MatchupGroup;
  /** Test patches that contributed (closed, with at least one earlier patch). */
  testPatches: string[];
  /** (cell, test patch) points used. */
  points: number;
  /** Distinct cells behind the points. */
  cells: number;
  insufficientData: boolean;
  /** `prior` is the candidate `k` (pair groups) or `kLane` (lane groups). */
  byPrior: PersistenceGridResult[];
  bestPrior: number | null;
  bestAtGridEdge: boolean;
}

export interface MatchupRoleReport {
  role: Role;
  testPatches: string[];
  groups: MatchupGroupReport[];
}

export interface MatchupPersistenceReport {
  schemaVersion: 1;
  userBucket: RankBucket;
  minTestNEff: number;
  kGrid: number[];
  kLaneGrid: number[];
  roles: MatchupRoleReport[];
}

/** Rank- and reliability-weighted sums of one cell on one patch (recency later). */
interface Acc {
  w: number;
  w2: number;
  wins: number;
}

interface CellKey {
  family: MatchupCellFamily;
  role: Role;
  championId: number;
  /** Serialized context ids (other champion+role, opponents, partner). */
  context: string;
}

function cellMapKey(cell: CellKey): string {
  return `${cell.family}|${cell.role}|${cell.championId}|${cell.context}`;
}

function baselineKey(role: Role, championId: number): string {
  return `B|${role}|${championId}`;
}

function familyOf(key: string): MatchupCellFamily | null {
  const family = key.slice(0, key.indexOf('|'));
  return MATCHUP_FAMILIES.includes(family as MatchupCellFamily)
    ? (family as MatchupCellFamily)
    : null;
}

function groupOf(family: MatchupCellFamily): 'pair' | 'lane' {
  return family === 'pairAlly' || family === 'pairEnemy' ? 'pair' : 'lane';
}

function isPairGroup(group: MatchupGroup): boolean {
  return group === 'pair' || group === 'pairAlly' || group === 'pairEnemy';
}

function gridOf(group: 'pair' | 'lane', options: MatchupPersistenceOptions): readonly number[] {
  return group === 'pair' ? options.kGrid : options.kLaneGrid;
}

/**
 * Per patch, per cell: sums of the rank kernel weight (no recency). Mirrors
 * `aggregate-pairs.ts`: every ally/enemy is a pair cell; lane cells need the
 * lane-group opponents (and the ally partner for `lane_full`) known.
 */
function accumulate(
  matches: Iterable<MatchupMatch>,
  options: MatchupPersistenceOptions,
  config: RankWeightingConfig,
  userIdx: number,
  roles: ReadonlySet<Role>,
): Map<string, Map<string, Acc>> {
  const byPatch = new Map<string, Map<string, Acc>>();

  const add = (patch: string, key: string, w: number, win: number): void => {
    let patchMap = byPatch.get(patch);
    if (patchMap === undefined) {
      patchMap = new Map<string, Acc>();
      byPatch.set(patch, patchMap);
    }
    const acc = patchMap.get(key) ?? { w: 0, w2: 0, wins: 0 };
    acc.w += w;
    acc.w2 += w * w;
    acc.wins += w * win;
    patchMap.set(key, acc);
  };

  for (const match of matches) {
    if (!options.patchIndex.has(match.patch)) continue;
    if (match.participants.length === 0) continue;
    const w = combinedGameWeight(
      gameBucketIndex(match.rankScore),
      userIdx,
      0,
      0,
      match.rankKnownCount,
      config,
    );
    if (w <= 0) continue;

    const teams = new Map<number, MatchupParticipant[]>();
    for (const p of match.participants) {
      const team = teams.get(p.teamId);
      if (team === undefined) teams.set(p.teamId, [p]);
      else team.push(p);
    }

    for (const me of match.participants) {
      if (!roles.has(me.role)) continue;
      const myTeam = teams.get(me.teamId);
      if (myTeam === undefined) continue;
      const allies = myTeam.filter((p) => p !== me);
      const enemies = [...teams.values()].filter((t) => t !== myTeam).flat();
      const win = me.win;

      add(match.patch, baselineKey(me.role, me.championId), w, win);
      for (const a of allies) {
        add(
          match.patch,
          cellMapKey({
            family: 'pairAlly',
            role: me.role,
            championId: me.championId,
            context: `${a.championId}:${a.role}`,
          }),
          w,
          win,
        );
      }
      for (const e of enemies) {
        add(
          match.patch,
          cellMapKey({
            family: 'pairEnemy',
            role: me.role,
            championId: me.championId,
            context: `${e.championId}:${e.role}`,
          }),
          w,
          win,
        );
      }

      // Lane cells only for non-1v1 lane groups (see module doc).
      if (!LANE_CELL_ROLES.has(me.role)) continue;
      const laneGroup = DEFAULT_LANE_GROUPS[me.role];
      const sortedEnemies = [...enemies].sort(
        (a, b) => laneGroup.enemies.indexOf(a.role) - laneGroup.enemies.indexOf(b.role),
      );
      const opp1 = sortedEnemies.find((p) => p.role === laneGroup.enemies[0]);
      const opp2 = laneGroup.oneToOne
        ? undefined
        : sortedEnemies.find((p) => p.role === laneGroup.enemies[1]);
      if (opp1 === undefined || (!laneGroup.oneToOne && opp2 === undefined)) continue;
      const opp2Id = opp2?.championId ?? -1;
      add(
        match.patch,
        cellMapKey({
          family: 'laneVs',
          role: me.role,
          championId: me.championId,
          context: `${opp1.championId}:${opp2Id}`,
        }),
        w,
        win,
      );
      if (laneGroup.oneToOne) continue;
      const partner = allies.find((p) => p.role === laneGroup.allies[0]);
      if (partner === undefined || opp2 === undefined) continue;
      add(
        match.patch,
        cellMapKey({
          family: 'laneFull',
          role: me.role,
          championId: me.championId,
          context: `${partner.championId}:${opp1.championId}:${opp2.championId}`,
        }),
        w,
        win,
      );
    }
  }
  return byPatch;
}

/** Recency-decayed merge of every patch before `currentIdx` into one map. */
function mergeTraining(
  byPatch: ReadonlyMap<string, Map<string, Acc>>,
  labels: readonly string[],
  currentIdx: number,
  patchIndex: ReadonlyMap<string, number>,
  decay: number,
): Map<string, Acc> {
  const training = new Map<string, Acc>();
  for (const label of labels) {
    const factor = decay ** (currentIdx - (patchIndex.get(label) ?? 0));
    for (const [key, acc] of byPatch.get(label) ?? []) {
      const sum = training.get(key) ?? { w: 0, w2: 0, wins: 0 };
      sum.w += factor * acc.w;
      sum.w2 += factor * factor * acc.w2;
      sum.wins += factor * acc.wins;
      training.set(key, sum);
    }
  }
  return training;
}

/**
 * Runs the matchup persistence test over every closed patch with earlier
 * patches. The latest patch is never a test patch: it is still open.
 */
export function runMatchupPersistenceTest(
  matches: Iterable<MatchupMatch>,
  options: MatchupPersistenceOptions,
): MatchupPersistenceReport {
  const config = options.config ?? DEFAULT_CONFIG;
  const userBucket = options.userBucket ?? 'DIAMOND';
  const userIdx = bucketIndex(userBucket);
  const minTestNEff = options.minTestNEff ?? 25;
  const roles = options.roles ?? ALL_ROLES;
  const roleSet = new Set<Role>(roles);
  const kGrid = [...options.kGrid];
  const kLaneGrid = [...options.kLaneGrid];

  const byPatch = accumulate(matches, options, config, userIdx, roleSet);
  const labels = [...byPatch.keys()].sort(
    (a, b) => (options.patchIndex.get(a) ?? 0) - (options.patchIndex.get(b) ?? 0),
  );
  const idx = (label: string): number => options.patchIndex.get(label) ?? 0;

  // points[role][group] -> PersistencePoint[]; testPatches per role.
  const pointsByRole = new Map<Role, Map<MatchupGroup, PersistencePoint[]>>();
  const testPatchesByRole = new Map<Role, Set<string>>();

  // A patch is closed when a later patch exists; the latest one is skipped.
  for (let q = 1; q < labels.length - 1; q += 1) {
    const testLabel = labels[q] as string;
    const testAcc = byPatch.get(testLabel);
    if (testAcc === undefined) continue;
    const earlier = labels.slice(0, q);
    const currentIdx = idx(earlier[earlier.length - 1] as string);
    const training = mergeTraining(byPatch, earlier, currentIdx, options.patchIndex, config.decay);

    for (const [key, test] of testAcc) {
      if (key.startsWith('B|')) continue;
      const family = familyOf(key);
      if (family === null) continue;
      const train = training.get(key);
      if (train === undefined || train.w <= 0 || test.w <= 0) continue;
      const testNEff = (test.w * test.w) / test.w2;
      if (testNEff < minTestNEff) continue;

      const role = key.split('|')[1] as Role;
      const championId = Number(key.split('|')[2]);
      const base = training.get(baselineKey(role, championId));
      const { winsE: bWinsE, gamesE: bGamesE } = toEquivalentCounts(
        base?.wins ?? 0,
        base?.w ?? 0,
        base?.w2 ?? 0,
      );
      const q0 = baselinePrior(bWinsE, bGamesE, roleBaselineK0(config, role));

      const { winsE, gamesE } = toEquivalentCounts(train.wins, train.w, train.w2);
      const group = groupOf(family);
      const grid = gridOf(group, options);
      const point: PersistencePoint = {
        cluster: key,
        y: test.wins / test.w,
        v: testNEff,
        x: grid.map((k) => shrink(winsE, gamesE, k, q0)),
      };

      let byGroup = pointsByRole.get(role);
      if (byGroup === undefined) {
        byGroup = new Map<MatchupGroup, PersistencePoint[]>();
        pointsByRole.set(role, byGroup);
      }
      for (const g of [group, family]) {
        const list = byGroup.get(g) ?? [];
        list.push(point);
        byGroup.set(g, list);
      }
      const patches = testPatchesByRole.get(role) ?? new Set<string>();
      patches.add(testLabel);
      testPatchesByRole.set(role, patches);
    }
  }

  return {
    schemaVersion: 1,
    userBucket,
    minTestNEff,
    kGrid,
    kLaneGrid,
    roles: roles.map((role) => {
      const byGroup = pointsByRole.get(role) ?? new Map<MatchupGroup, PersistencePoint[]>();
      const testPatches = [...(testPatchesByRole.get(role) ?? [])].sort((a, b) => idx(a) - idx(b));
      return {
        role,
        testPatches,
        groups: MATCHUP_GROUPS.map((group) => {
          const points = byGroup.get(group) ?? [];
          const grid = isPairGroup(group) ? kGrid : kLaneGrid;
          const evalResult = evaluatePersistenceGrid(points, grid, {
            resamples: options.resamples,
            confidenceLevel: options.confidenceLevel,
            minPoints: options.minPoints,
            seed: MATCHUP_PERSISTENCE_SEED,
          });
          return {
            group,
            testPatches,
            points: points.length,
            cells: evalResult.clusters,
            insufficientData: evalResult.insufficientData,
            byPrior: evalResult.insufficientData ? [] : evalResult.byPrior,
            bestPrior: evalResult.bestPrior,
            bestAtGridEdge: evalResult.bestAtGridEdge,
          } satisfies MatchupGroupReport;
        }),
      };
    }),
  };
}
