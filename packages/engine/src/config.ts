/**
 * @draftorb/engine — Rank weighting configuration.
 *
 * Config for the rank-distance kernel (SPECS §3), recency decay, reliability
 * down-weight, effective sample size, equivalent-count conversion, expert
 * filtering, and the role-relative influence matrix (D-020). All defaults are
 * priors from SPECS §3/§5; each scalar is calibrated by the D-023 backtest.
 */

import { z } from '@draftorb/shared';
import type { Rank, RankBucket, Role } from '@draftorb/shared';
import { createInfluenceMatrix, influenceConfigSchema } from './influence-config.js';
import type { Side } from './influence-config.js';

// SideSchema/ROLES/SIDES and the influence matrix live in influence-config.ts;
// re-exported here so existing imports keep working.
export * from './influence-config.js';

// --- Engine-specific enums (not in shared) ---

export const PhaseSchema = z.enum(['draft', 'lane', 'mid']);
export type Phase = z.infer<typeof PhaseSchema>;

// --- Constants ---

export const RANK_BUCKET_ORDER: readonly RankBucket[] = [
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
  'MASTER_PLUS',
];

// --- Rank helpers ---

/** Map a raw 10-tier Rank to the 8 SPECS §3 rank buckets (MASTER+ merge). */
export function rankToBucket(rank: Rank): RankBucket {
  if (rank === 'MASTER' || rank === 'GRANDMASTER' || rank === 'CHALLENGER') {
    return 'MASTER_PLUS';
  }
  return rank;
}

/** Numeric index of a rank bucket: IRON=0 … MASTER_PLUS=7. */
export function bucketIndex(bucket: RankBucket): number {
  return RANK_BUCKET_ORDER.indexOf(bucket);
}

// --- Full config schema ---

export const rankWeightingConfigSchema = z
  .object({
    tau: z.number().positive(),
    decay: z.number().gt(0).max(1),
    unknownRankFactor: z.number().gt(0).max(1),
    rankWindowTiers: z.number().int().nonnegative(),
    minGames: z.number().nonnegative(),
    highLevelMinGames: z.number().nonnegative(),
    k0: z.number().nonnegative(),
    /**
     * Baseline prior strength per drafted role (D-168 item 1). Overrides `k0`
     * for the roles it lists; a missing role falls back to `k0`. Use
     * `roleBaselineK0` to read it.
     */
    k0ByRole: z
      .object({
        TOP: z.number().nonnegative(),
        JUNGLE: z.number().nonnegative(),
        MID: z.number().nonnegative(),
        ADC: z.number().nonnegative(),
        SUPPORT: z.number().nonnegative(),
      })
      .partial()
      .optional(),
    k: z.number().nonnegative(),
    kLane: z.number().nonnegative(),
    s: z.number().nonnegative(),
    eps: z.number().gt(0).max(0.5),
    lambda: z.number().gte(0).max(1),
    contextSlots: z.number().int().min(1),
    minChampGames: z.number().nonnegative(),
    minMasteryPoints: z.number().int().nonnegative(),
    alpha: z.number().nonnegative(),
    wMax: z.number().gte(1),
    exportMinGames: z.number().nonnegative(),
    /**
     * D-102 evidence rule (runes/summoners/items): cap on one player's total
     * weight inside a single aggregated context row. Set by BL-013b audit.
     */
    evidencePlayerWeightCap: z.number().positive(),
    /**
     * D-102 evidence rule: minimum distinct expert players behind any exported
     * rune/item number. Set by BL-013b audit.
     */
    evidenceMinDistinctPlayers: z.number().int().min(1),
    /**
     * D-102 optional UI toggle (off by default): when enabled, rune evidence
     * uses only the MASTER_PLUS rank bucket regardless of the user's rank.
     */
    evidenceMasterPlusOnly: z.boolean().default(false),
    /**
     * D-088 (PROPOSED): subtract each known slot's mean pair term (the opponent
     * main effect) so pair terms measure the candidate-relative interaction.
     * Default off until the D-023 backtest gate passes.
     */
    pairMainEffectAdjust: z.boolean().default(false),
    /**
     * D-133: when false, every matchup context layer (pairs, lane_vs,
     * lane_full, comp, blind) is skipped and score(c) is exactly the
     * champion baseline prior p0. Apps derive this from the backtest report
     * (`matchup.enabled`); the engine default preserves pre-flag behavior.
     */
    matchupEnabled: z.boolean().default(true),
    /**
     * D-133 partial pooling: table-derived matchup terms are multiplied by
     * `gamesE / (gamesE + matchupShrinkK)`, pulling thin cells toward 0.
     * 0 = no extra shrinkage. Prior until the D-023 gate selects a value.
     */
    matchupShrinkK: z.number().nonnegative().default(0),
    influence: influenceConfigSchema,
  })
  .strict()
  .superRefine((config, ctx) => {
    if (config.exportMinGames > config.minGames) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'exportMinGames must be <= minGames so every row that passes the scoring gate survives export',
        path: ['exportMinGames'],
      });
    }
    if (config.highLevelMinGames < config.minGames) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'highLevelMinGames must be >= minGames so L2/L3 never fire on lowData reasons',
        path: ['highLevelMinGames'],
      });
    }
  });

export type RankWeightingConfig = z.infer<typeof rankWeightingConfigSchema>;

/**
 * Baseline prior strength per role (D-168 item 1, D-161 item 10). Champion
 * win rates differ by only 1-2 points between champions, so a champion's
 * observed rate is mostly sampling noise and has to be shrunk hard toward 0.5.
 * Values come from `pnpm etl backtest persistence` on 157,810 matches
 * (2026-12-10, sealed holdout excluded): the k0 that best predicts a
 * champion's next-patch win rate, whose regression slope is close to one
 * (0.85-1.06) where the former k0 of 20 gave 0.17-0.46. An independent
 * moment estimate on the 16.23 export gave 700 (SUPPORT), 1900 (TOP),
 * 1000 (JUNGLE), 800 (MID) and 1300 (ADC). Re-run the persistence test after
 * large data changes; a role missing here uses `k0`.
 */
export const BASELINE_K0_BY_ROLE: Readonly<Record<Role, number>> = Object.freeze({
  TOP: 2000,
  JUNGLE: 2000,
  MID: 700,
  ADC: 1000,
  SUPPORT: 700,
});

/**
 * Prior strength `k` of the ally and enemy pair cells (D-172, D-161 item 10).
 * From `pnpm etl backtest matchup-persistence` on 157,868 matches
 * (2026-12-10, sealed holdout excluded, TOP/JUNGLE/SUPPORT): 640 predicts a
 * cell's next-patch win rate best in every tested role (slopes 0.94, 0.74,
 * 0.75); against the former 40 it cuts the squared error by 22-26%, and the
 * curve is flat (< 0.5%) from 640 to 10,240. One value for every role: the
 * curve leaves no room for per-role tuning. Re-run after large data changes.
 */
export const MATCHUP_PAIR_K = 640;

/**
 * Prior strength `kLane` of the lane cells (`lane_vs`, `lane_full`; D-172).
 * Measured on SUPPORT only (the one in-scope role with a 2v2 lane): 160 is
 * best (slope 0.70), the former 40 costs 12.6% more squared error (slope
 * 0.31), 640 only +0.35%. Thin evidence (1,104 points), so re-run the test
 * when the database has grown.
 */
export const MATCHUP_LANE_K = 160;

/** Prior strength of the baseline win rate for `role`: `k0ByRole[role]`, else `k0`. */
export function roleBaselineK0(config: RankWeightingConfig, role: Role): number {
  return config.k0ByRole?.[role] ?? config.k0;
}

export const DEFAULT_CONFIG: RankWeightingConfig = rankWeightingConfigSchema.parse({
  tau: 1.25,
  decay: 0.85,
  unknownRankFactor: 0.5,
  rankWindowTiers: 2,
  minGames: 25,
  highLevelMinGames: 100,
  k0: 20,
  k0ByRole: BASELINE_K0_BY_ROLE,
  k: MATCHUP_PAIR_K,
  kLane: MATCHUP_LANE_K,
  s: 1.0,
  eps: 1e-4,
  lambda: 0.3,
  contextSlots: 3,
  minChampGames: 30,
  minMasteryPoints: 50000,
  alpha: 0.25,
  wMax: 2.0,
  exportMinGames: 10,
  evidencePlayerWeightCap: 30,
  evidenceMinDistinctPlayers: 3,
  evidenceMasterPlusOnly: false,
  pairMainEffectAdjust: false,
  matchupEnabled: true,
  matchupShrinkK: 0,
  influence: {
    draft: createInfluenceMatrix(),
    lane: createInfluenceMatrix(),
  },
});

// --- Role inference config (SPECS §4) ---

/**
 * Floor for probability in log-probability calculations to avoid -Infinity.
 * Used in role inference when computing log roleProb for assignments.
 */
export const ROLE_INFERENCE_EPS = 1e-4;

// --- Recommendation config (SPECS §5) ---

/** Prior win rate the baseline `p0` is shrunk toward (SPECS §5: k0 toward 0.5). */
export const BASELINE_PRIOR_WINRATE = 0.5;

/** Neutral win-rate prior at the top of every back-off chain (runes, summoners, starters, personalization). */
export const GLOBAL_PRIOR = 0.5;

/**
 * Reason level thresholds on |deltaPp| (SPECS §5, D-152): L1 >= 1.0, L2 >= 2.5,
 * L3 >= 4.5 percentage points. The hard-counter warning reuses L3.
 */
export const LEVEL_THRESHOLDS_PP = Object.freeze({ l1: 1.0, l2: 2.5, l3: 4.5 } as const);

/** Decimal places kept on a reported reason `deltaPp`. */
export const DELTA_PP_DECIMALS = 2;

/** Influence-matrix phase used by the draft recommendation layer. */
export const DRAFT_PHASE = 'draft' as const;

/**
 * Lookup-key placeholder for an absent lane id (`opp2`/`partner` in 1v1 lane
 * groups); matches the `COALESCE(..., -1)` used by the lane unique indexes.
 */
export const MISSING_LANE_ID = -1;

/**
 * Gates used to level comp/blind reasons, which have no sample (SPECS §5): a
 * nominal n_eff of 1 with both gates at 0, so only the deltaPp thresholds apply.
 */
export const UNSAMPLED_LEVEL_NEFF = 1;
export const UNSAMPLED_LEVEL_MIN_GAMES = 0;
export const UNSAMPLED_LEVEL_HIGH_MIN_GAMES = 0;
/** Positive comp/blind levels are capped at this level (SPECS §5). */
export const UNSAMPLED_MAX_POSITIVE_LEVEL = 1;

/** Valid reason levels (SPECS §5/§7), mirrors `reasonLevelSchema`. */
export const REASON_LEVEL_MIN = -3;
export const REASON_LEVEL_MAX = 3;

/** Warning codes are defined in @draftorb/shared (single source of truth). */
export { COUNTERED_BY_WARNING, OFF_ROLE_WARNING } from '@draftorb/shared';

/**
 * Comp need weights (log-odds). Each value is the bonus contributed when the
 * champion is the first on the team to provide that need. Priors calibrated
 * by the D-023 backtest (T-027.a).
 */
export interface CompConfig {
  readonly engage: number;
  readonly peel: number;
  readonly waveclear: number;
  readonly poke: number;
  // Keys match the CompNeedCategory codes (snake_case, owner decision).
  readonly ad_damage: number;
  readonly ap_damage: number;
  readonly missingThreshold: number;
  /** Minimum known allies before the AD/AP balance is evaluated. */
  readonly minAlliesForDamageMix: number;
}

export const DEFAULT_COMP_CONFIG: CompConfig = Object.freeze({
  engage: 0.1,
  peel: 0.1,
  waveclear: 0.08,
  poke: 0.06,
  ad_damage: 0.1,
  ap_damage: 0.1,
  missingThreshold: 0.5,
  minAlliesForDamageMix: 3,
});

/**
 * Lane group configuration (SPECS §5, D-021).
 * - SUPPORT/ADC: bot lane (ally partner + 2 enemies, in lookup-key order)
 * - TOP/MID/JUNGLE: 1v1 (lane_full skipped)
 */
export interface LaneGroup {
  readonly allies: readonly Role[];
  readonly enemies: readonly Role[];
  readonly oneToOne: boolean;
}

export const DEFAULT_LANE_GROUPS: Readonly<Record<Role, LaneGroup>> = Object.freeze({
  SUPPORT: { allies: ['ADC'], enemies: ['SUPPORT', 'ADC'], oneToOne: false },
  ADC: { allies: ['SUPPORT'], enemies: ['ADC', 'SUPPORT'], oneToOne: false },
  TOP: { allies: [], enemies: ['TOP'], oneToOne: true },
  MID: { allies: [], enemies: ['MID'], oneToOne: true },
  JUNGLE: { allies: [], enemies: ['JUNGLE'], oneToOne: true },
});

/**
 * Minimal roles (D-097, BL-024): champion-level statistics only. For these
 * roles `recommend` skips role inference and every matchup layer (pairs,
 * lane, comp, blind), so the score is the shrunk baseline win rate alone.
 */
export const MINIMAL_ROLES: readonly Role[] = ['ADC', 'MID'];

/**
 * Recommendation-layer config (SPECS §5, D-030). Injected into `recommend`
 * so the T-027.a backtest can tune every weight (fixes B-027).
 */
export interface RecommendConfig {
  /** Role probability threshold to enter the candidate set. */
  readonly roleProbThreshold: number;
  /** Roles ranked on champion-level statistics only (D-097). */
  readonly minimalRoles: readonly Role[];
  /**
   * Minimum opponent share for a champion to count as a likely unseen blind
   * opponent (pick share from `pick-rate.json`, roleProb fallback, B-026).
   * Separate from `roleProbThreshold` so tuning one never moves the other.
   */
  readonly blindOpponentMinShare: number;
  /** W_comp: scale applied to the comp-need bonus. Prior. */
  readonly wComp: number;
  /** W_blind: scale applied to blindSafety(c). Prior. */
  readonly wBlind: number;
  /** Weight of the worst-case (min) matchup penalty inside blindSafety. Prior. */
  readonly blindWorstCaseFactor: number;
  /** A known enemy pair reason at or below this deltaPp warns `counteredBy` (L3 negative). */
  readonly hardCounterDeltaPp: number;
  readonly laneGroups: Readonly<Record<Role, LaneGroup>>;
  readonly comp: CompConfig;
}

export const DEFAULT_RECOMMEND_CONFIG: RecommendConfig = Object.freeze({
  roleProbThreshold: 0.05,
  minimalRoles: MINIMAL_ROLES,
  blindOpponentMinShare: 0.05,
  wComp: 1.0,
  wBlind: 1.0,
  blindWorstCaseFactor: 0.5,
  hardCounterDeltaPp: -LEVEL_THRESHOLDS_PP.l3,
  laneGroups: DEFAULT_LANE_GROUPS,
  comp: DEFAULT_COMP_CONFIG,
});

// --- Rune recommendation config (SPECS §8.1) ---

/**
 * Rune-recommender config (SPECS §8.1). Injected into `recommendRunes` so the
 * T-027.b backtest can tune the shrinkage prior and page count.
 */
export interface RuneConfig {
  /**
   * Prior strength (equivalent games) used when shrinking a page's win rate
   * toward the same page's estimate in the next broader context. Prior.
   */
  readonly kRune: number;
  /** Number of top pages returned (SPECS §8.1: top 3). */
  readonly topPages: number;
  /** Lane groups per role (SPECS §8.1 context slots, D-021). */
  readonly laneGroups: Readonly<Record<Role, LaneGroup>>;
}

export const DEFAULT_RUNE_CONFIG: RuneConfig = Object.freeze({
  kRune: 40,
  topPages: 3,
  laneGroups: DEFAULT_LANE_GROUPS,
});

// --- Summoner recommendation config (SPECS §8.1, BL-031a) ---

/**
 * Summoner-recommender config. Same shape as `RuneConfig`: the shrinkage
 * prior, the number of pairs returned and the lane groups used for the
 * context slots. Prior values until calibrated.
 */
export interface SummonerConfig {
  /** Prior strength (equivalent games) for context-to-context shrinkage. */
  readonly kSummoner: number;
  /** Number of top pairs returned. */
  readonly topPairs: number;
  /** Lane groups per role (context slots, D-021). */
  readonly laneGroups: Readonly<Record<Role, LaneGroup>>;
}

export const DEFAULT_SUMMONER_CONFIG: SummonerConfig = Object.freeze({
  kSummoner: 40,
  topPairs: 3,
  laneGroups: DEFAULT_LANE_GROUPS,
});

// --- Starter recommendation config (SPECS §8.3/§18.5, BL-031b) ---

/**
 * Starter-bundle recommender config. Same shape as `SummonerConfig`: the
 * shrinkage prior, the number of bundles returned and the lane groups used
 * for the exact-lane context key. Prior values until calibrated.
 */
export interface StarterConfig {
  /** Prior strength (equivalent games) for context-to-context shrinkage. */
  readonly kStarter: number;
  /** Number of top bundles returned. */
  readonly topBundles: number;
  /** Lane groups per role (exact-lane context slots, D-021). */
  readonly laneGroups: Readonly<Record<Role, LaneGroup>>;
}

export const DEFAULT_STARTER_CONFIG: StarterConfig = Object.freeze({
  kStarter: 40,
  topBundles: 3,
  laneGroups: DEFAULT_LANE_GROUPS,
});

// --- Threat score config (SPECS §8.2 step 2, T-053) ---

/**
 * Threat-score config (SPECS §8.2.2):
 * `threat = kdaWeight * (K + 0.5*A) / (D + 1)
 *         + itemGoldWeight * itemGold / avgItemGold(time)
 *         + scalingWeight * scalingFactor(champion)`
 * `threatShare(e) = threat(e) / sum threat`. All values are priors until the
 * D-023 backtest calibrates them.
 */
export interface ThreatConfig {
  /** Weight of the KDA term `(K + 0.5*A) / (D + 1)`. */
  readonly kdaWeight: number;
  /** Weight of the item-gold term `itemGold / avgItemGold(time)`. */
  readonly itemGoldWeight: number;
  /** Weight of the champion `scalingFactor` term. */
  readonly scalingWeight: number;
  /**
   * Piecewise-linear anchors `(timeSeconds, averageGoldInItems)` used for
   * `avgItemGold(time)` — there is no stats source for the real curve, so
   * this prior curve lives in config (D-081).
   */
  readonly avgItemGoldAnchors: ReadonlyArray<readonly [number, number]>;
  /** Per-flag scaling factors; the champion factor is the max of its true flags. */
  readonly scalingFactors: {
    readonly early: number;
    readonly mid: number;
    readonly late: number;
  };
  /** Scaling factor for champions with no usable scaling tags. */
  readonly scalingFactorNeutral: number;
}

export const DEFAULT_THREAT_CONFIG: ThreatConfig = Object.freeze({
  kdaWeight: 1.0,
  itemGoldWeight: 1.0,
  scalingWeight: 1.0,
  avgItemGoldAnchors: [
    [0, 0],
    [600, 3000],
    [1200, 7000],
    [1800, 11000],
    [2400, 15000],
    [3000, 19000],
  ] as const,
  scalingFactors: Object.freeze({ early: 0.4, mid: 0.7, late: 1.0 }),
  scalingFactorNeutral: 0.6,
});

// --- Item context config (SPECS §8.2, D-020/D-022, T-051) ---

/**
 * Item-context config: the phase rule, purchase time buckets and the
 * ahead/even/behind state thresholds shared by the ETL `item_build`
 * aggregation and the item recommenders (T-054/T-056). All values are priors
 * until the D-023 backtest calibrates them.
 */
export interface ItemContextConfig {
  /**
   * Phase rule (D-020): `lane` = slot k = 0 always, and completed item
   * k = 1 bought before `laneEndSeconds`; `mid` otherwise.
   */
  readonly laneEndSeconds: number;
  /** Purchase time-bucket width in seconds (SPECS §8.2: 5 min). */
  readonly timeBucketSeconds: number;
  /** |team gold diff| at/above this marks `ahead` (kills diff is the OR-ed twin). */
  readonly stateAheadGoldDiff: number;
  /** Team kill diff at/above this marks `ahead`. */
  readonly stateAheadKillsDiff: number;
  /** |team gold diff| at/above this marks `behind` (symmetric magnitudes). */
  readonly stateBehindGoldDiff: number;
  /** Team kill diff at/above this marks `behind`. */
  readonly stateBehindKillsDiff: number;
  /**
   * Seconds after game start during which purchases count as "starting"
   * items for the starter bundle (`participant_starters`) and slot-0 rows.
   */
  readonly starterWindowSeconds: number;
  /**
   * Z-score at/above which a time-normalized gold diff marks `ahead`
   * (`stateBucket` with mode `timeNormalized`).
   */
  readonly stateZAhead: number;
  /**
   * Minimum number of distinct matches per (patch, time_bucket) for a usable
   * gold standard deviation (one sample per team per match, B-131); below
   * it the scale falls back to the legacy absolute thresholds.
   */
  readonly minStateMatches: number;
}

export const DEFAULT_ITEM_CONTEXT_CONFIG: ItemContextConfig = Object.freeze({
  laneEndSeconds: 840,
  timeBucketSeconds: 300,
  stateAheadGoldDiff: 2000,
  stateAheadKillsDiff: 3,
  stateBehindGoldDiff: 2000,
  stateBehindKillsDiff: 3,
  starterWindowSeconds: 45,
  stateZAhead: 1,
  minStateMatches: 30,
});

// --- Influence lookup ---

export interface InfluenceOpts {
  threatShares?: Partial<Record<Role, number>>;
  enemiesKnown?: number;
}

/**
 * Look up the influence weight for a (myRole, side, otherRole, phase) cell.
 *
 * For `draft` and `lane` phases this is a direct table lookup. For the `mid`
 * phase (SPECS §8.2 / D-020), ally weights come from the lane row and enemy
 * weights are `lambda * lane + (1 - lambda) * threatShare(e) * enemiesKnown`.
 *
 * A null cell (omitted ally self-role) returns 0.
 */
export function getInfluence(
  myRole: Role,
  side: Side,
  otherRole: Role,
  phase: Phase,
  config: RankWeightingConfig,
  opts: InfluenceOpts = {},
): number {
  if (phase === 'mid') {
    const laneRow = config.influence.lane[myRole]?.[side]?.[otherRole];
    const laneWeight = laneRow === null || laneRow === undefined ? 0 : laneRow;

    if (side === 'ally') {
      return laneWeight;
    }

    const threatShare = opts.threatShares?.[otherRole] ?? 0;
    const enemiesKnown = opts.enemiesKnown ?? 0;
    return config.lambda * laneWeight + (1 - config.lambda) * threatShare * enemiesKnown;
  }

  const matrix = phase === 'draft' ? config.influence.draft : config.influence.lane;
  const cell = matrix[myRole]?.[side]?.[otherRole];
  return cell === null || cell === undefined ? 0 : cell;
}
