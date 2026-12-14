/**
 * Priors of the draft item model (D-177). None is calibrated yet: compare the
 * model with observed builds (`pnpm etl item-model-report`) before tuning.
 */

import type { ChampionClass, ItemTrait, Role } from '@draftorb/shared';

export interface ClassWeights {
  readonly offense: number;
  readonly defense: number;
  readonly utility: number;
  /** Share of the damage dealt by basic attacks (the rest by abilities). */
  readonly autoShare: number;
}

export interface DraftItemConfig {
  readonly classWeights: Readonly<Record<ChampionClass, ClassWeights>>;
  /** Flat bonus, in the same unit as a relative gain. */
  readonly traitBonus: Readonly<Record<ItemTrait, number>>;
  /** Threat multiplier of a champion the player highlighted. */
  readonly focusWeight: number;
  /** Ability power a caster is assumed to have before any item. */
  readonly baseAbilityPower: number;
  /** Team item gold difference that means ahead or behind. */
  readonly goldDiffThreshold: number;
  readonly killDiffThreshold: number;
  readonly aheadOffenseMult: number;
  readonly behindDefenseMult: number;
  readonly topItems: number;
  readonly goldPerMinute: Readonly<Record<Role, number>>;
  /** How much of its team's damage each role usually deals (relative). */
  readonly roleDamage: Readonly<Record<Role, number>>;
  /** Extra weight of my lane opponents and the enemy jungler. */
  readonly laneWeight: {
    readonly firstItem: { readonly opponent: number; readonly jungler: number };
    readonly later: { readonly opponent: number; readonly jungler: number };
  };
  /** Window over which an item's value is averaged. */
  readonly windowSeconds: number;
  readonly teamEffectWeight: number;
  /** Share of fights an aura or reduction is actually applied. */
  readonly effectUptime: number;
}

export const DEFAULT_DRAFT_ITEM_CONFIG: DraftItemConfig = Object.freeze({
  classWeights: {
    tank: { offense: 0.1, defense: 0.75, utility: 0.2, autoShare: 0.3 },
    fighter: { offense: 0.5, defense: 0.45, utility: 0.1, autoShare: 0.6 },
    assassin: { offense: 0.8, defense: 0.1, utility: 0.1, autoShare: 0.25 },
    mage: { offense: 0.75, defense: 0.15, utility: 0.15, autoShare: 0 },
    marksman: { offense: 0.85, defense: 0.1, utility: 0.05, autoShare: 1 },
    enchanter: { offense: 0.15, defense: 0.25, utility: 0.6, autoShare: 0 },
  },
  traitBonus: {
    antiHeal: 0.06,
    antiShield: 0.04,
    armorShred: 0.05,
    magicShred: 0.05,
    damageAmp: 0.04,
    allySupport: 0.06,
    damageReduction: 0.04,
    spellShield: 0.03,
    selfShield: 0.03,
  },
  focusWeight: 2,
  baseAbilityPower: 100,
  goldDiffThreshold: 2000,
  killDiffThreshold: 3,
  aheadOffenseMult: 1.25,
  behindDefenseMult: 1.5,
  topItems: 3,
  goldPerMinute: { TOP: 400, JUNGLE: 390, MID: 420, ADC: 450, SUPPORT: 280 },
  roleDamage: { TOP: 1, JUNGLE: 1, MID: 1.2, ADC: 1.3, SUPPORT: 0.5 },
  laneWeight: {
    firstItem: { opponent: 2, jungler: 1.5 },
    later: { opponent: 1.25, jungler: 1.15 },
  },
  windowSeconds: 720,
  teamEffectWeight: 1.5,
  effectUptime: 0.7,
});
