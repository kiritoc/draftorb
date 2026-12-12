/**
 * @draftorb/engine — Item-recommendation config (SPECS §8.2, T-125).
 *
 * Priors until the D-023 backtest calibrates them. `stateBucketMode` selects
 * the D-085 time-normalized bucketing (`timeNormalized` reads goldSd from
 * `state-scale.json`; `legacyAbsolute` keeps the fixed thresholds).
 */

import type { StateBucketMode } from '../item-context.js';

export interface ItemsConfig {
  /** D-085: `timeNormalized` divides gold diff by the per-time-bucket SD. */
  readonly stateBucketMode: StateBucketMode;
  /** Minimum n_eff for the data layer to replace the analytic score. */
  readonly minGames: number;
  /** Shrinkage prior strength (equivalent games) toward the context average. */
  readonly kItem: number;
  /** Number of picks returned. */
  readonly topItems: number;
  /** Number of `avoid` entries returned. */
  readonly avoidItems: number;
  /** Analytic fight-power fallback when no data level clears minGames. */
  readonly analyticEnabled: boolean;
  /** Weight of the fed-enemy threat in defensive-stat valuation. */
  readonly fedDefenseWeight: number;
  /** Fed enemy: threat share at least this absolute floor... */
  readonly fedMinShare: number;
  /** ...and at least this multiple of the equal share (top-heavy teams). */
  readonly fedEqualShareMult: number;
  /** Bonus multiplier applied to resists/HP when the team is behind. */
  readonly behindDefenseMult: number;
  /** Bonus multiplier applied to damage stats when the team is ahead. */
  readonly aheadDamageMult: number;
}

export const DEFAULT_ITEMS_CONFIG: ItemsConfig = Object.freeze({
  stateBucketMode: 'legacyAbsolute',
  minGames: 25,
  kItem: 40,
  topItems: 3,
  avoidItems: 3,
  analyticEnabled: true,
  fedDefenseWeight: 0.5,
  fedMinShare: 0.34,
  fedEqualShareMult: 1.5,
  behindDefenseMult: 1.5,
  aheadDamageMult: 1.25,
});

/** Sell advice (BL-046, D-175). Priors, not calibrated. */
export interface SellConfig {
  /** Main slots in use before any sell candidate is proposed. */
  readonly minOccupiedSlots: number;
  /** Main slots in use before an unfinished component is proposed. */
  readonly componentMinOccupiedSlots: number;
  /** Minimum n_eff for the data comparison to speak (else rules). */
  readonly minGames: number;
  /** Shrinkage (equivalent games) toward the slot average. */
  readonly kItem: number;
  /** Win-rate shortfall (fraction) below the slot average that flags an item. */
  readonly minWinRateDeficit: number;
  /** Enemies needed before the one-sided-damage rule applies. */
  readonly minEnemiesForDamageRule: number;
  /** Largest enemy threat share of other damage for a team to count as one-sided. */
  readonly maxOtherDamageShare: number;
  /** Number of candidates returned. */
  readonly topCandidates: number;
}

export const DEFAULT_SELL_CONFIG: SellConfig = Object.freeze({
  minOccupiedSlots: 5,
  componentMinOccupiedSlots: 6,
  minGames: DEFAULT_ITEMS_CONFIG.minGames,
  kItem: DEFAULT_ITEMS_CONFIG.kItem,
  minWinRateDeficit: 0.02,
  minEnemiesForDamageRule: 3,
  maxOtherDamageShare: 0.2,
  topCandidates: 3,
});
