/**
 * @draftorb/etl — Rolling draft evaluation harness (D-161 items 1, 3, 4, 6,
 * 7 and 8).
 *
 * For each evaluated patch t the caller builds the engine inputs from the
 * patches before t only (sealed holdout matches never included, D-161 item
 * 2) and hands over the matches of t. For every participant of an evaluated
 * role this module:
 *
 * - builds the draft the player would see in champ select (D-161 item 3):
 *   allies with their roles, enemies without roles, and 0 to `maskMax`
 *   enemies hidden at random from a per-player seed (match-v5 has no pick
 *   order);
 * - runs `recommend` once per variant: the champion baseline, the full model
 *   and the full model without one layer (ablation);
 * - reads the probability each variant gives the champion actually picked,
 *   and the candidate-centered prediction that keeps only the part of a
 *   layer that differs between candidates (D-161 item 3: a term that is the
 *   same for every candidate can improve match prediction without changing
 *   the choice);
 * - weights the point with the rank kernel around the main user's rank
 *   (D-161 item 8).
 *
 * `summarizeRolling` pools the points of the window and reports weighted
 * log-loss, Brier and calibration per variant, paired match-unit bootstrap
 * comparisons with the D-161 item 4 status, the agreement and the
 * difference-consistency checks of item 6, and the item 7 size rule.
 *
 * No DOM, no Node APIs, no network, no file I/O; randomness only from seeds
 * the caller derives from match ids.
 */

import {
  DEFAULT_CONFIG,
  DEFAULT_RECOMMEND_CONFIG,
  bucketIndex,
  logit,
  rankDistanceWeight,
  rankToBucket,
  recommend,
  roleBaselineK0,
  sigmoid,
  type InfluenceMatrix,
  type RankWeightingConfig,
  type RecommendConfig,
  type Side,
} from '@draftorb/engine';
import type { DraftInput, Rank, RankBucket, RecommendData, Role, Slot } from '@draftorb/shared';

import { gameBucketIndex } from '../aggregate-shared';
import { championBaseline, logLossBinary, mulberry32 } from './draft';

/** Layers that can be ablated one at a time (SPECS §5 layers 1-5). */
export const ROLLING_LAYERS = ['allyPairs', 'enemyPairs', 'lane', 'comp', 'blind'] as const;
export type RollingLayer = (typeof ROLLING_LAYERS)[number];

export type RollingVariant = 'baseline' | 'full' | `no-${RollingLayer}`;

export const ROLLING_VARIANTS: readonly RollingVariant[] = [
  'baseline',
  'full',
  ...ROLLING_LAYERS.map((layer) => `no-${layer}` as const),
];

/** Size of the "top recommendations" list used by the agreement check. */
export const AGREEMENT_TOP_N = 5;

export interface RollingParticipant {
  teamId: number;
  championId: number;
  role: Role;
  /** 1 when this participant's team won. */
  win: number;
}

export interface RollingMatch {
  matchId: string;
  patch: string;
  /** Match average rank score (D-019); null when no participant rank is known. */
  matchRankScore: number | null;
  /** Seed of this match's random choices, derived by the caller from the match id. */
  seed: number;
  participants: readonly RollingParticipant[];
}

export interface RollingEvaluationOptions {
  readonly roles: readonly Role[];
  /** The main user's rank: engine input and centre of the rank kernel (D-161 item 8). */
  readonly userRank: Rank;
  /** Most enemies hidden in a masked draft (D-161 item 3: 0 to 5). */
  readonly maskMax: number;
  readonly config?: RankWeightingConfig;
  readonly recommendConfig?: RecommendConfig;
}

/** One evaluated pick. Every probability refers to the champion actually picked. */
export interface RollingPoint {
  matchId: string;
  patch: string;
  role: Role;
  win: number;
  /** Rank-kernel weight around the user's rank (D-161 item 8). */
  weight: number;
  /** Enemies hidden in this masked draft. */
  hiddenEnemies: number;
  /** Probability per variant; the pick's baseline prior when the variant did not score it. */
  pred: Record<RollingVariant, number>;
  scored: Record<RollingVariant, boolean>;
  /** Whether the pick is in the variant's first AGREEMENT_TOP_N recommendations. */
  inTop: Record<RollingVariant, boolean>;
  /** Baseline prediction plus the candidate-centered part of (full − baseline). */
  centeredModel: number;
  /** `no-<layer>` prediction plus the candidate-centered part of (full − no-<layer>). */
  centeredLayer: Record<RollingLayer, number>;
  /** Team-side-only prediction (training-window blue win rate). */
  side: number;
}

interface VariantSetup {
  data: (data: RecommendData) => RecommendData;
  config: RankWeightingConfig;
  rc: RecommendConfig;
}

/** Copy of `config` with every `side` cell of the draft-phase influence set to 0 (null cells stay null). */
function zeroDraftSide(config: RankWeightingConfig, side: Side): RankWeightingConfig {
  const draft = Object.fromEntries(
    Object.entries(config.influence.draft).map(([myRole, sides]) => [
      myRole,
      {
        ...sides,
        [side]: Object.fromEntries(
          Object.entries(sides[side]).map(([role, cell]) => [role, cell === null ? null : 0]),
        ),
      },
    ]),
  ) as InfluenceMatrix;
  return { ...config, influence: { ...config.influence, draft } };
}

/**
 * Engine setup of every variant. Ablations remove exactly one layer: pair
 * layers through their draft-phase influence (the blind layer reads the
 * enemy pair table directly, so it is untouched), lanes through empty lane
 * tables, comp and blind through their weights.
 */
export function rollingVariantSetups(
  config: RankWeightingConfig = DEFAULT_CONFIG,
  rc: RecommendConfig = DEFAULT_RECOMMEND_CONFIG,
): Record<RollingVariant, VariantSetup> {
  const full = { ...config, matchupEnabled: true };
  const same = (data: RecommendData) => data;
  return {
    baseline: { data: same, config: { ...config, matchupEnabled: false }, rc },
    full: { data: same, config: full, rc },
    'no-allyPairs': { data: same, config: zeroDraftSide(full, 'ally'), rc },
    'no-enemyPairs': { data: same, config: zeroDraftSide(full, 'enemy'), rc },
    'no-lane': { data: (data) => ({ ...data, laneVs: [], laneFull: [] }), config: full, rc },
    'no-comp': { data: same, config: full, rc: { ...rc, wComp: 0 } },
    'no-blind': { data: same, config: full, rc: { ...rc, wBlind: 0 } },
  };
}

/**
 * Masked enemy list (D-161 item 3): hides `k` enemies, `k` uniform in
 * 0..`maskMax` (capped by the list size), chosen by a seeded shuffle. The
 * visible enemies keep their original order.
 */
export function maskEnemies<T>(
  enemies: readonly T[],
  seed: number,
  maskMax: number,
): { visible: T[]; hidden: number } {
  const rand = mulberry32(seed);
  const hidden = Math.min(enemies.length, Math.floor(rand() * (maskMax + 1)));
  const order = enemies.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = order[i] as number;
    order[i] = order[j] as number;
    order[j] = tmp;
  }
  const hiddenIdx = new Set(order.slice(0, hidden));
  return { visible: enemies.filter((_, index) => !hiddenIdx.has(index)), hidden };
}

/** Per-player seed from the match seed and the participant's index (independent masks). */
export function pointSeed(matchSeed: number, participantIndex: number): number {
  return (matchSeed + Math.imul(participantIndex + 1, 0x9e3779b1)) >>> 0;
}

/**
 * Candidate-centered prediction for the pick (D-161 item 3). `withLayer`
 * and `withoutLayer` are the scores of two variants over the same draft.
 * The layer's log-odds shift on the pick minus its mean shift over the
 * candidates both variants scored is added to the variant without the
 * layer: a shift shared by every candidate cancels out. When either variant
 * did not score the pick, the prediction without the layer is returned
 * (no gain either way).
 */
export function centeredPrediction(
  withLayer: ReadonlyMap<number, number>,
  withoutLayer: ReadonlyMap<number, number>,
  pickId: number,
  fallback: number,
  eps: number,
): number {
  const pickWith = withLayer.get(pickId);
  const pickWithout = withoutLayer.get(pickId);
  if (pickWith === undefined || pickWithout === undefined) return pickWithout ?? fallback;
  let sum = 0;
  let count = 0;
  for (const [championId, scoreWith] of withLayer) {
    const scoreWithout = withoutLayer.get(championId);
    if (scoreWithout === undefined) continue;
    sum += logit(scoreWith, eps) - logit(scoreWithout, eps);
    count += 1;
  }
  const meanShift = count > 0 ? sum / count : 0;
  const pickShift = logit(pickWith, eps) - logit(pickWithout, eps);
  return sigmoid(logit(pickWithout, eps) + pickShift - meanShift);
}

/** Rank-kernel weight of a game around the user's bucket; 0 when the game rank is unknown. */
export function rankKernelWeight(
  matchRankScore: number | null,
  userRank: Rank,
  config: RankWeightingConfig,
): number {
  if (matchRankScore === null || !Number.isFinite(matchRankScore)) return 0;
  return rankDistanceWeight(
    gameBucketIndex(matchRankScore),
    bucketIndex(rankToBucket(userRank)),
    config.tau,
    config.rankWindowTiers,
  );
}

/**
 * Points of one evaluated patch. `dataByRole` must come from the patches
 * before the matches' patch only; `blueWinRate` is the training window's
 * blue-side win rate (team-side reference).
 */
export function evaluateRollingMatches(
  matches: Iterable<RollingMatch>,
  dataByRole: Readonly<Partial<Record<Role, RecommendData>>>,
  blueWinRate: number,
  options: RollingEvaluationOptions,
): RollingPoint[] {
  const config = options.config ?? DEFAULT_CONFIG;
  const rc = options.recommendConfig ?? DEFAULT_RECOMMEND_CONFIG;
  const setups = rollingVariantSetups(config, rc);
  const roleSet = new Set(options.roles);
  const userBucket: RankBucket = rankToBucket(options.userRank);
  // Variant data objects are derived once per role, not per point.
  const variantData = new Map<Role, Record<RollingVariant, RecommendData>>();
  for (const role of roleSet) {
    const data = dataByRole[role];
    if (data === undefined) continue;
    variantData.set(
      role,
      Object.fromEntries(
        ROLLING_VARIANTS.map((variant) => [variant, setups[variant].data(data)]),
      ) as Record<RollingVariant, RecommendData>,
    );
  }

  const points: RollingPoint[] = [];
  for (const match of matches) {
    const weight = rankKernelWeight(match.matchRankScore, options.userRank, config);
    match.participants.forEach((self, index) => {
      if (!roleSet.has(self.role)) return;
      const byVariant = variantData.get(self.role);
      const data = dataByRole[self.role];
      if (byVariant === undefined || data === undefined) return;

      const allies: Slot[] = match.participants
        .filter((p) => p !== self && p.teamId === self.teamId)
        .map((p) => ({ championId: p.championId, role: p.role }));
      const enemiesAll: Slot[] = match.participants
        .filter((p) => p.teamId !== self.teamId)
        .map((p) => ({ championId: p.championId }));
      const { visible, hidden } = maskEnemies(
        enemiesAll,
        pointSeed(match.seed, index),
        options.maskMax,
      );
      const input: DraftInput = {
        userRank: options.userRank,
        userRole: self.role,
        allies,
        enemies: visible,
        blindPick: false,
      };
      const fallback = championBaseline(
        data,
        self.championId,
        userBucket,
        roleBaselineK0(config, self.role),
      );

      const scores = {} as Record<RollingVariant, Map<number, number>>;
      const pred = {} as Record<RollingVariant, number>;
      const scored = {} as Record<RollingVariant, boolean>;
      const inTop = {} as Record<RollingVariant, boolean>;
      for (const variant of ROLLING_VARIANTS) {
        const setup = setups[variant];
        const result = recommend(input, byVariant[variant], setup.config, setup.rc);
        const map = new Map(result.recommendations.map((r) => [r.championId, r.score]));
        scores[variant] = map;
        const pick = map.get(self.championId);
        pred[variant] = pick ?? fallback;
        scored[variant] = pick !== undefined;
        inTop[variant] = result.recommendations
          .slice(0, AGREEMENT_TOP_N)
          .some((r) => r.championId === self.championId);
      }

      const centeredLayer = {} as Record<RollingLayer, number>;
      for (const layer of ROLLING_LAYERS) {
        centeredLayer[layer] = centeredPrediction(
          scores.full,
          scores[`no-${layer}`],
          self.championId,
          fallback,
          config.eps,
        );
      }

      points.push({
        matchId: match.matchId,
        patch: match.patch,
        role: self.role,
        win: self.win,
        weight,
        hiddenEnemies: hidden,
        pred,
        scored,
        inTop,
        centeredModel: centeredPrediction(
          scores.full,
          scores.baseline,
          self.championId,
          fallback,
          config.eps,
        ),
        centeredLayer,
        side: self.teamId === 100 ? blueWinRate : 1 - blueWinRate,
      });
    });
  }
  return points;
}

// --- Summary -----------------------------------------------------------------

export interface WeightedCalibrationBin {
  bin: number;
  meanPred: number;
  meanActual: number;
  weight: number;
  count: number;
}

export interface PredictionSummary {
  /** Weighted mean log-loss (D-161 item 8); null without positive weight. */
  logLoss: number | null;
  brier: number | null;
  meanPred: number | null;
  meanActual: number | null;
  /** Slope of the weighted logistic recalibration `y ~ a + b·logit(p)`; 1 = calibrated. */
  calibrationSlope: number | null;
  calibrationIntercept: number | null;
  calibration: WeightedCalibrationBin[];
}

export interface VariantSummary extends PredictionSummary {
  /** Weighted share of picks the variant could score. */
  scoredShare: number | null;
  /** Weighted share of picks in the variant's first AGREEMENT_TOP_N (D-161 item 6). */
  agreementTop: number | null;
}

export interface PairedInterval {
  /** Weighted mean of (reference − candidate) log-loss; positive = candidate better. */
  meanDelta: number;
  ciLower: number;
  ciUpper: number;
}

/**
 * D-161 item 4 status of one paired comparison on the pooled window:
 * `pass` (interval above the tolerance), `negative` (estimate below 0, the
 * only state that turns a layer off), `inconclusive`, or `insufficient`
 * (item 7 size rule failed).
 */
export type ComparisonStatus = 'pass' | 'negative' | 'inconclusive' | 'insufficient';

/** What the status allows (item 4); activation also needs the sealed holdout. */
export type ActivationOutcome = 'eligible-pending-sealed' | 'turn-off' | 'unchanged';

export interface RollingComparison {
  reference: string;
  candidate: string;
  interval: PairedInterval;
  status: ComparisonStatus;
  activation: ActivationOutcome;
}

export interface RoleSize {
  /** Distinct matches with a positively weighted point of this role. */
  matches: number;
  points: number;
  /** Kish effective sample `(Σw)² / Σw²` of the role's points. */
  effectivePoints: number;
}

export interface RollingSummaryOptions {
  readonly resamples: number;
  readonly confidenceLevel: number;
  /** Item 7: minimum matches per role in the window. */
  readonly minGamesPerRole: number;
  /** Minimum log-loss improvement for `pass` (0 = any significant gain). */
  readonly logLossTolerance: number;
  readonly seed: number;
}

export interface RollingSummary {
  points: number;
  sizes: Partial<Record<Role, RoleSize>>;
  sizeRulePassed: boolean;
  variants: Record<RollingVariant, VariantSummary>;
  perRole: Partial<Record<Role, Record<RollingVariant, PredictionSummary>>>;
  references: { constant: PredictionSummary; side: PredictionSummary };
  centeredModel: PredictionSummary;
  /** Whole matchup model vs baseline: candidate-centered (decides) and raw (for reference). */
  model: { centered: RollingComparison; raw: RollingComparison };
  /** One comparison per layer: `no-<layer>` vs the candidate-centered full model. */
  layers: Record<RollingLayer, RollingComparison>;
  /**
   * Item 6: weighted slope of (outcome − baseline) on (centered model −
   * baseline) through the origin. Close to 1 when the displayed differences
   * between candidates are as large as the outcomes support.
   */
  differenceConsistency: { slope: number | null; ciLower: number | null; ciUpper: number | null };
  /** Weighted points per number of hidden enemies (masking check). */
  hiddenEnemies: Record<number, number>;
}

const N_BINS = 10;

function brier(pred: number, actual: number): number {
  return (pred - actual) ** 2;
}

/** Weighted logistic regression `y ~ a + b·z` by Newton-Raphson; null when it cannot be fitted. */
export function weightedCalibrationFit(
  rows: ReadonlyArray<{ z: number; y: number; w: number }>,
): { intercept: number; slope: number } | null {
  let a = 0;
  let b = 1;
  for (let iteration = 0; iteration < 50; iteration += 1) {
    let g0 = 0;
    let g1 = 0;
    let h00 = 0;
    let h01 = 0;
    let h11 = 0;
    for (const { z, y, w } of rows) {
      if (w <= 0) continue;
      const p = sigmoid(a + b * z);
      const r = y - p;
      const v = w * p * (1 - p);
      g0 += w * r;
      g1 += w * r * z;
      h00 += v;
      h01 += v * z;
      h11 += v * z * z;
    }
    const det = h00 * h11 - h01 * h01;
    if (!(Math.abs(det) > 1e-12)) return null;
    const da = (h11 * g0 - h01 * g1) / det;
    const db = (h00 * g1 - h01 * g0) / det;
    a += da;
    b += db;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    if (Math.abs(da) < 1e-10 && Math.abs(db) < 1e-10) break;
  }
  return { intercept: a, slope: b };
}

/** Weighted log-loss, Brier and calibration of `pred` over `points`. */
export function summarizePredictions(
  points: readonly RollingPoint[],
  pred: (point: RollingPoint) => number,
  eps: number = DEFAULT_CONFIG.eps,
): PredictionSummary {
  let sw = 0;
  let ll = 0;
  let br = 0;
  let mp = 0;
  let ma = 0;
  const bins = Array.from({ length: N_BINS }, () => ({ p: 0, y: 0, w: 0, n: 0 }));
  const fitRows: Array<{ z: number; y: number; w: number }> = [];
  for (const point of points) {
    const p = pred(point);
    const w = point.weight;
    if (w <= 0) continue;
    sw += w;
    ll += w * logLossBinary(p, point.win);
    br += w * brier(p, point.win);
    mp += w * p;
    ma += w * point.win;
    const bin = bins[Math.min(N_BINS - 1, Math.floor(p * N_BINS))];
    if (bin !== undefined) {
      bin.p += w * p;
      bin.y += w * point.win;
      bin.w += w;
      bin.n += 1;
    }
    fitRows.push({ z: logit(p, eps), y: point.win, w });
  }
  const fit = sw > 0 ? weightedCalibrationFit(fitRows) : null;
  return {
    logLoss: sw > 0 ? ll / sw : null,
    brier: sw > 0 ? br / sw : null,
    meanPred: sw > 0 ? mp / sw : null,
    meanActual: sw > 0 ? ma / sw : null,
    calibrationSlope: fit?.slope ?? null,
    calibrationIntercept: fit?.intercept ?? null,
    calibration: bins.map((bin, index) => ({
      bin: index,
      meanPred: bin.w > 0 ? bin.p / bin.w : 0,
      meanActual: bin.w > 0 ? bin.y / bin.w : 0,
      weight: bin.w,
      count: bin.n,
    })),
  };
}

interface RatioUnit {
  num: number;
  den: number;
}

/** Points grouped by match: the bootstrap resampling unit (D-161 item 5 "bootstrap by match"). */
function byMatch(points: readonly RollingPoint[]): RollingPoint[][] {
  const groups = new Map<string, RollingPoint[]>();
  for (const point of points) {
    const list = groups.get(point.matchId) ?? [];
    list.push(point);
    groups.set(point.matchId, list);
  }
  return [...groups.values()];
}

/**
 * Percentile bootstrap of `Σnum / Σden` over resampled units (matches),
 * seeded; the observed ratio is returned with the interval.
 */
export function bootstrapRatio(
  units: readonly RatioUnit[],
  resamples: number,
  confidenceLevel: number,
  seed: number,
): { estimate: number | null; ciLower: number | null; ciUpper: number | null } {
  let num = 0;
  let den = 0;
  for (const unit of units) {
    num += unit.num;
    den += unit.den;
  }
  if (!(den > 0)) return { estimate: null, ciLower: null, ciUpper: null };
  const estimate = num / den;
  if (units.length === 0 || resamples <= 0) {
    return { estimate, ciLower: estimate, ciUpper: estimate };
  }
  const rand = mulberry32(seed);
  const stats: number[] = [];
  for (let r = 0; r < resamples; r += 1) {
    let n = 0;
    let d = 0;
    for (let u = 0; u < units.length; u += 1) {
      const unit = units[Math.floor(rand() * units.length)];
      if (unit === undefined) continue;
      n += unit.num;
      d += unit.den;
    }
    if (d > 0) stats.push(n / d);
  }
  if (stats.length === 0) return { estimate, ciLower: estimate, ciUpper: estimate };
  stats.sort((x, y) => x - y);
  const alpha = 1 - confidenceLevel;
  const lower = stats[Math.floor((alpha / 2) * stats.length)];
  const upper = stats[Math.min(stats.length - 1, Math.floor((1 - alpha / 2) * stats.length))];
  return { estimate, ciLower: lower ?? estimate, ciUpper: upper ?? estimate };
}

function compare(
  groups: readonly RollingPoint[][],
  referenceName: string,
  candidateName: string,
  reference: (point: RollingPoint) => number,
  candidate: (point: RollingPoint) => number,
  sizeRulePassed: boolean,
  options: RollingSummaryOptions,
  seedOffset: number,
): RollingComparison {
  const units: RatioUnit[] = groups.map((group) => {
    let num = 0;
    let den = 0;
    for (const point of group) {
      if (point.weight <= 0) continue;
      num +=
        point.weight *
        (logLossBinary(reference(point), point.win) - logLossBinary(candidate(point), point.win));
      den += point.weight;
    }
    return { num, den };
  });
  const result = bootstrapRatio(
    units,
    options.resamples,
    options.confidenceLevel,
    (options.seed + seedOffset) >>> 0,
  );
  const interval: PairedInterval = {
    meanDelta: result.estimate ?? 0,
    ciLower: result.ciLower ?? 0,
    ciUpper: result.ciUpper ?? 0,
  };
  const status: ComparisonStatus = !sizeRulePassed
    ? 'insufficient'
    : interval.ciLower > options.logLossTolerance
      ? 'pass'
      : interval.meanDelta < 0
        ? 'negative'
        : 'inconclusive';
  const activation: ActivationOutcome =
    status === 'pass'
      ? 'eligible-pending-sealed'
      : status === 'negative'
        ? 'turn-off'
        : 'unchanged';
  return { reference: referenceName, candidate: candidateName, interval, status, activation };
}

/** Pools the window's points into the D-161 report blocks. */
export function summarizeRolling(
  points: readonly RollingPoint[],
  roles: readonly Role[],
  options: RollingSummaryOptions,
): RollingSummary {
  const sizes: Partial<Record<Role, RoleSize>> = {};
  for (const role of roles) {
    const rolePoints = points.filter((point) => point.role === role);
    const matchIds = new Set(rolePoints.filter((p) => p.weight > 0).map((p) => p.matchId));
    let sw = 0;
    let sw2 = 0;
    for (const point of rolePoints) {
      sw += point.weight;
      sw2 += point.weight * point.weight;
    }
    sizes[role] = {
      matches: matchIds.size,
      points: rolePoints.length,
      effectivePoints: sw2 > 0 ? (sw * sw) / sw2 : 0,
    };
  }
  const sizeRulePassed = roles.every(
    (role) => (sizes[role]?.matches ?? 0) >= options.minGamesPerRole,
  );

  const variants = {} as Record<RollingVariant, VariantSummary>;
  for (const variant of ROLLING_VARIANTS) {
    let sw = 0;
    let scored = 0;
    let top = 0;
    for (const point of points) {
      if (point.weight <= 0) continue;
      sw += point.weight;
      if (point.scored[variant]) scored += point.weight;
      if (point.inTop[variant]) top += point.weight;
    }
    variants[variant] = {
      ...summarizePredictions(points, (point) => point.pred[variant]),
      scoredShare: sw > 0 ? scored / sw : null,
      agreementTop: sw > 0 ? top / sw : null,
    };
  }

  const perRole: Partial<Record<Role, Record<RollingVariant, PredictionSummary>>> = {};
  for (const role of roles) {
    const rolePoints = points.filter((point) => point.role === role);
    perRole[role] = Object.fromEntries(
      ROLLING_VARIANTS.map((variant) => [
        variant,
        summarizePredictions(rolePoints, (point) => point.pred[variant]),
      ]),
    ) as Record<RollingVariant, PredictionSummary>;
  }

  const groups = byMatch(points);
  const layers = {} as Record<RollingLayer, RollingComparison>;
  ROLLING_LAYERS.forEach((layer, index) => {
    layers[layer] = compare(
      groups,
      `no-${layer}`,
      `full (${layer} centered)`,
      (point) => point.pred[`no-${layer}`],
      (point) => point.centeredLayer[layer],
      sizeRulePassed,
      options,
      index + 3,
    );
  });

  const consistencyUnits: RatioUnit[] = groups.map((group) => {
    let num = 0;
    let den = 0;
    for (const point of group) {
      if (point.weight <= 0) continue;
      const x = point.centeredModel - point.pred.baseline;
      num += point.weight * x * (point.win - point.pred.baseline);
      den += point.weight * x * x;
    }
    return { num, den };
  });
  const consistency = bootstrapRatio(
    consistencyUnits,
    options.resamples,
    options.confidenceLevel,
    (options.seed + 99) >>> 0,
  );

  const hiddenEnemies: Record<number, number> = {};
  for (const point of points) {
    hiddenEnemies[point.hiddenEnemies] = (hiddenEnemies[point.hiddenEnemies] ?? 0) + point.weight;
  }

  return {
    points: points.length,
    sizes,
    sizeRulePassed,
    variants,
    perRole,
    references: {
      constant: summarizePredictions(points, () => 0.5),
      side: summarizePredictions(points, (point) => point.side),
    },
    centeredModel: summarizePredictions(points, (point) => point.centeredModel),
    model: {
      centered: compare(
        groups,
        'baseline',
        'full (centered)',
        (point) => point.pred.baseline,
        (point) => point.centeredModel,
        sizeRulePassed,
        options,
        1,
      ),
      raw: compare(
        groups,
        'baseline',
        'full',
        (point) => point.pred.baseline,
        (point) => point.pred.full,
        sizeRulePassed,
        options,
        2,
      ),
    },
    layers,
    differenceConsistency: {
      slope: consistency.estimate,
      ciLower: consistency.ciLower,
      ciUpper: consistency.ciUpper,
    },
    hiddenEnemies,
  };
}
