/**
 * @draftorb/engine — Sell-advice result types (BL-046, D-103, D-175).
 *
 * The union makes "sample size or rule label" a type rule: a data candidate
 * always carries `nEff`, a rule candidate never carries a number.
 */

import type { ItemId } from '@draftorb/shared';

export type SellRuleReason =
  | { readonly kind: 'startingItem' }
  | { readonly kind: 'looseComponent' }
  | {
      readonly kind: 'unneededResist';
      readonly resist: 'armor' | 'magicResist';
      /** Damage type that dominates the enemy team. */
      readonly enemyDamage: 'AD' | 'AP';
    };

export interface SellDataReason {
  readonly kind: 'underperforms';
  readonly winRate: number;
  readonly averageWinRate: number;
  readonly vsEnemyProfile: boolean;
}

export type SellCandidate =
  | {
      readonly itemId: ItemId;
      readonly source: 'data';
      readonly nEff: number;
      readonly reason: SellDataReason;
    }
  | { readonly itemId: ItemId; readonly source: 'rule'; readonly reason: SellRuleReason };

export interface SellRecommendationResult {
  /** Owned items only, the one to feature first. */
  readonly candidates: readonly SellCandidate[];
  /** Main slots in use, as counted by `occupiedMainSlots`. */
  readonly occupiedSlots: number;
  /** False while there is room left, in which case nothing is proposed. */
  readonly shortOfSlots: boolean;
}
