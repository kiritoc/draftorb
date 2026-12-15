/**
 * Parameters of the draft item model (D-177). Three kinds of numbers live
 * here, and each comment says which:
 *
 * - measured: read from stored games (income, level curves), with the query;
 * - calibrated: fitted by `pnpm etl item-model-calibrate` on one patch of
 *   recorded shop decisions and checked on the next (D-177 amendment);
 * - priors: a direction we can explain and a size we chose, not fitted.
 *
 * Game constants (Grievous Wounds strength) cite their source.
 */

import type { ChampionClass, Role } from '@draftorb/shared';

/** What an item can do for this game, each in its own unit (see `draft-value.ts`). */
export const VALUE_TERMS = [
  'durability',
  'damage',
  'allyProtect',
  'teamAmp',
  'counter',
  'utility',
] as const;
export type ValueTerm = (typeof VALUE_TERMS)[number];
export type TermWeights = Readonly<Record<ValueTerm, number>>;

/** `[minute, value]` anchors, linearly interpolated, extended by the last slope. */
export type Curve = readonly (readonly [number, number])[];

export interface DraftItemConfig {
  /** Calibrated: weight of each term per role (the role's job). */
  readonly termWeights: Readonly<Record<Role, TermWeights>>;
  /**
   * Prior: multiplier per champion class (what the champion does with an
   * item), applied on top of the role weights. A tank support protects with
   * its own body, an enchanter support with its spells.
   */
  readonly classScale: Readonly<Record<ChampionClass, TermWeights>>;
  /** Calibrated: weight of the standardised item value next to the log prior. */
  readonly analyticWeight: Readonly<Record<Role, number>>;
  /**
   * Calibrated: weight of the part of the value this game adds over an
   * average enemy team and no lead (matchup, leads, team needs).
   */
  readonly contextWeight: Readonly<Record<Role, number>>;
  /** Calibrated: weight of each observed context lift (enemy damage, team lead, my lead). */
  readonly liftWeight: { readonly profile: number; readonly team: number; readonly me: number };
  /** Prior: pseudo-count pulling a context's counts toward the slot's overall counts. */
  readonly liftStrength: number;
  /** Calibrated: score lost per minute until the item is finished (affordability). */
  readonly affordWeight: Readonly<Record<Role, number>>;
  /** Calibrated: weight of the lane value (share of the lane left once finished, see `laneShare`). */
  readonly laneValueWeight: Readonly<Record<Role, number>>;
  /** Calibrated: pseudo-counts pulling each prior level toward the next broader one. */
  readonly priorStrength: {
    readonly role: number;
    readonly klass: number;
    readonly champion: number;
  };
  /** Calibrated: sharpness of the item-value distribution under the role level. */
  readonly analyticTemperature: number;
  /** Prior: share of the threat weight on lane opponents and the enemy jungler, per slot 1..5. */
  readonly laneFocus: readonly number[];
  /** Prior: seconds over which an item's value is averaged, per slot 1..5. */
  readonly horizonSeconds: readonly number[];
  /** Prior: horizon change per unit of scaling (my team later = longer; any enemy timing = shorter). */
  readonly timingHorizonScale: number;
  /** Measured: total gold earned by minute, per role (16.24 timelines). */
  readonly goldCurve: Readonly<Record<Role, Curve>>;
  /** Measured: average level by minute, per role (16.24 timelines). */
  readonly levelCurve: Readonly<Record<Role, Curve>>;
  /**
   * Measured: share of the income that goes to the next finished item, per
   * role and slot 1..5 (wards, consumables, boots and components of other
   * items take the rest). Fitted as predicted / actual time from the shop
   * decision to the purchase on 16.24 decisions (`item-harness`); slots 4-5
   * reuse slot 3; MID and ADC reuse TOP (not measured, minimal roles).
   */
  readonly incomeShare: Readonly<Record<Role, readonly number[]>>;
  /** Game values used to adjust earned gold for kills, assists and minions. */
  readonly goldPer: { readonly kill: number; readonly assist: number; readonly minion: number };
  /** Measured: average kills, assists and minions per minute per role, the curve's own share. */
  readonly expectedPerMinute: Readonly<
    Record<Role, { readonly kills: number; readonly assists: number; readonly cs: number }>
  >;
  /** Lead from kills and visible item gold (D-177): scales and effects, all priors. */
  readonly lead: {
    /** Item-gold difference (per player) that reads as a full lead. */
    readonly goldScale: number;
    /** Kill+assist minus death difference that reads as a full lead. */
    readonly kdaScale: number;
    /** My lead: damage weight x (1 + gain x lead) when ahead. */
    readonly myOffenseGain: number;
    /** My lead: durability weight x (1 + gain x |lead|) when behind. */
    readonly myDefenseGain: number;
    /** Team behind: durability and ally protection x (1 + gain x |lead|). */
    readonly teamDefenseGain: number;
    /** Team ahead: team amplifiers and damage x (1 + gain x lead). */
    readonly teamPushGain: number;
    /** |lead| from which the UI says "ahead" or "behind". */
    readonly labelThreshold: number;
    /** Value of a forced scenario ("if you are ahead"). */
    readonly scenario: number;
  };
  /** Prior: what my team lacks weighs more (missing frontline -> durability). */
  readonly teamNeedGain: number;
  /** Threat multiplier of a champion the player highlighted. */
  readonly focusWeight: number;
  /** How much of its team's damage each role usually deals (relative). */
  readonly roleDamage: Readonly<Record<Role, number>>;
  /** Ability power a caster is assumed to have before any item. */
  readonly baseAbilityPower: number;
  /** Length of a fight, for heals, shields and procs per fight. */
  readonly fightSeconds: number;
  /**
   * Prior, not fitted by calibration: share of a fight an effect with a
   * condition is up (stacks, being hit, a takedown...).
   */
  readonly conditionalUptime: number;
  /**
   * Prior: share of a fight an effect gated on my low health (`healthBelow`)
   * is up, `base + perBurst x enemy burst` (0..1). Burst brings me below a
   * threshold more often; at the neutral burst (0.35) it is about the old
   * flat `conditionalUptime`. Its complement is the share above a threshold.
   */
  readonly lowHealthUptime: { readonly base: number; readonly perBurst: number };
  /** Prior: share of my maximum health missing when a missing-health heal lands. */
  readonly missingHealthShare: number;
  /** Prior: share of its maximum health a target still has when current-health damage lands. */
  readonly targetHealthShare: number;
  /**
   * Prior: seconds between two fights. An effect with a cooldown longer than
   * this is up in that share of the fights (the same 30 s the use count of
   * a cooldown assumed before).
   */
  readonly fightIntervalSeconds: number;
  /**
   * Prior, not data (owner, D-177 answer e): heals and shields per fight an
   * enchanter's kit gives, `base + perLevel x level` health (the formula the
   * enchanter's own heal and shield power already used); the data holds no
   * kit healing. Healing and shielding received scales the share of it that
   * reaches me. Sensitivity at half and double: phase 2 report.
   */
  readonly supportKit: { readonly base: number; readonly perLevel: number };
  /**
   * Priors: the average game of `neutralField` for the signals added with
   * shop schema 3 (0..1): share of enemy damage from basic attacks, share
   * from critical strikes, heals and shields my team gives (as the enemy
   * neutral healing 0.3 and shields 0.2).
   */
  readonly neutralSignals: {
    readonly autoReliance: number;
    readonly critShare: number;
    readonly allyHealing: number;
    readonly allyShielding: number;
  };
  /** Game constant: Grievous Wounds reduces healing by 40 % (wiki, "Grievous Wounds"). */
  readonly grievousWounds: number;
  readonly topItems: number;
}

const flat = (v: number): TermWeights => ({
  durability: v,
  damage: v,
  allyProtect: v,
  teamAmp: v,
  counter: v,
  utility: v,
});

const DEFAULTS: DraftItemConfig = {
  // Calibrated (D-177, `pnpm etl item-model-calibrate`, run `calibration-phase4`,
  // 2026-12-15): fit on 4,197 decisions of the odd 16.23 matches (up to 300 per
  // role and slot), priors from the 78,386 records of the even ones, two rounds
  // of 60 steps from the previous weights (run `calibration-final4`); checked on
  // 3,910 decisions of 16.24. Copied from the run's output at 4 significant
  // figures. MID and ADC are not calibrated (D-097: minimal roles): priors.
  termWeights: {
    TOP: {
      durability: 1.936,
      damage: 1.264,
      allyProtect: 0.00006577,
      teamAmp: 0.00008515,
      counter: 2.8,
      utility: 0.00006244,
    },
    JUNGLE: {
      durability: 1.297,
      damage: 1.501,
      allyProtect: 1.795,
      teamAmp: 0.00008621,
      counter: 1.407,
      utility: 0.00006313,
    },
    MID: { durability: 0.7, damage: 1.2, allyProtect: 0.3, teamAmp: 0.6, counter: 1, utility: 1 },
    ADC: { durability: 0.5, damage: 1.3, allyProtect: 0.2, teamAmp: 0.4, counter: 1, utility: 0.8 },
    SUPPORT: {
      durability: 0.7921,
      damage: 0.9078,
      allyProtect: 2.049,
      teamAmp: 1.502,
      counter: 0.2593,
      utility: 0.4894,
    },
  },
  classScale: {
    tank: { ...flat(1), durability: 1.4, damage: 0.5 },
    fighter: { ...flat(1), durability: 1.1 },
    assassin: { ...flat(1), durability: 0.5, damage: 1.3 },
    mage: { ...flat(1), durability: 0.6, damage: 1.2 },
    marksman: { ...flat(1), durability: 0.5, damage: 1.3 },
    enchanter: { ...flat(1), durability: 0.6, damage: 0.6, allyProtect: 1.4 },
  },
  // Calibrated together with termWeights (run `calibration-phase4`): the
  // fitted lift and context weights were then multiplied by 32 and 4 by the
  // D-177 rule (the admissible pair that changes the top pick most often,
  // admissible = top-3 agreement on the fit decisions within 1 point and
  // log-likelihood within 0.1 of the fit). The lane weight is the fitted one.
  analyticWeight: { TOP: 0.4636, JUNGLE: 0.5211, MID: 0.3, ADC: 0.3, SUPPORT: 0.1691 },
  contextWeight: { TOP: 0.0002609, JUNGLE: 0.0002991, MID: 0.1, ADC: 0.1, SUPPORT: 0.9894 },
  liftWeight: { profile: 0.05994, team: 0.01504, me: 0.02705 },
  liftStrength: 150,
  affordWeight: { TOP: 0.1539, JUNGLE: 0.09518, MID: 0.2, ADC: 0.2, SUPPORT: 0.01905 },
  laneValueWeight: { TOP: 8.743, JUNGLE: 7.249, MID: 3, ADC: 3, SUPPORT: 3.597 },
  priorStrength: { role: 172.3, klass: 232.7, champion: 11.45 },
  analyticTemperature: 0.3396,
  laneFocus: [0.65, 0.35, 0.15, 0, 0],
  horizonSeconds: [480, 600, 720, 900, 900],
  timingHorizonScale: 0.25,
  goldCurve: {
    SUPPORT: [
      [0, 500],
      [5, 1506],
      [10, 2913],
      [15, 4483],
      [20, 6088],
      [25, 7710],
    ],
    TOP: [
      [0, 500],
      [5, 1783],
      [10, 3597],
      [15, 5690],
      [20, 8079],
      [25, 10374],
    ],
    JUNGLE: [
      [0, 500],
      [5, 2050],
      [10, 4104],
      [15, 6461],
      [20, 9074],
      [25, 11635],
    ],
    MID: [
      [0, 500],
      [5, 1838],
      [10, 3795],
      [15, 5967],
      [20, 8403],
      [25, 10804],
    ],
    ADC: [
      [0, 500],
      [5, 1925],
      [10, 3908],
      [15, 6580],
      [20, 9369],
      [25, 12101],
    ],
  },
  levelCurve: {
    SUPPORT: [
      [0, 1],
      [5, 3.7],
      [10, 5.8],
      [15, 7.7],
      [20, 9.7],
      [25, 11.6],
    ],
    TOP: [
      [0, 1],
      [5, 5],
      [10, 8.2],
      [15, 11.3],
      [20, 13.6],
      [25, 15.7],
    ],
    JUNGLE: [
      [0, 1],
      [5, 4.6],
      [10, 7.5],
      [15, 10.1],
      [20, 12.5],
      [25, 14.6],
    ],
    MID: [
      [0, 1],
      [5, 5.1],
      [10, 8.3],
      [15, 10.6],
      [20, 12.7],
      [25, 14.6],
    ],
    ADC: [
      [0, 1],
      [5, 4.1],
      [10, 6.9],
      [15, 9.2],
      [20, 11.5],
      [25, 13.5],
    ],
  },
  incomeShare: {
    SUPPORT: [0.79, 0.43, 0.4, 0.4, 0.4],
    TOP: [0.96, 0.81, 0.76, 0.76, 0.76],
    JUNGLE: [0.89, 0.71, 0.42, 0.42, 0.42],
    MID: [0.96, 0.81, 0.76, 0.76, 0.76],
    ADC: [0.96, 0.81, 0.76, 0.76, 0.76],
  },
  goldPer: { kill: 300, assist: 150, minion: 21 },
  expectedPerMinute: {
    SUPPORT: { kills: 0.05, assists: 0.25, cs: 1.1 },
    TOP: { kills: 0.12, assists: 0.1, cs: 7.4 },
    JUNGLE: { kills: 0.12, assists: 0.15, cs: 7.2 },
    MID: { kills: 0.13, assists: 0.12, cs: 7.8 },
    ADC: { kills: 0.15, assists: 0.12, cs: 8 },
  },
  lead: {
    goldScale: 1000,
    kdaScale: 4,
    myOffenseGain: 0.4,
    myDefenseGain: 0.4,
    teamDefenseGain: 0.3,
    teamPushGain: 0.3,
    labelThreshold: 0.33,
    scenario: 0.6,
  },
  teamNeedGain: 0.3,
  focusWeight: 2,
  roleDamage: { TOP: 1, JUNGLE: 1, MID: 1.2, ADC: 1.3, SUPPORT: 0.5 },
  baseAbilityPower: 100,
  fightSeconds: 6,
  conditionalUptime: 0.4,
  // Priors (D-177 phase 2), see the interface comments.
  lowHealthUptime: { base: 0.3, perBurst: 0.3 },
  missingHealthShare: 0.5,
  targetHealthShare: 0.6,
  fightIntervalSeconds: 30,
  supportKit: { base: 100, perLevel: 25 },
  neutralSignals: { autoReliance: 0.4, critShare: 0.05, allyHealing: 0.3, allyShielding: 0.2 },
  grievousWounds: 0.4,
  topItems: 3,
};

export const DEFAULT_DRAFT_ITEM_CONFIG: DraftItemConfig = Object.freeze(DEFAULTS);
