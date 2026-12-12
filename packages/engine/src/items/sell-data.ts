/**
 * @draftorb/engine — Data half of the sell hybrid (BL-046, D-103, D-175).
 *
 * The build export records purchases, not sales, so the only honest statistic
 * about an owned completed item is how games with that purchase went compared
 * with the other purchases made in the same item slot. The comparison is
 * stratified by slot (later slots win more often by themselves) and shrunk
 * toward the slot average. It is observational, never a causal claim.
 */

import type {
  ItemBuildContext,
  ItemBuildExport,
  ItemBuildProfileKey,
  ItemId,
} from '@draftorb/shared';

import { ITEM_QUEST_SLOT_IDX } from '../item-context.js';
import { toEquivalentCounts } from '../weighting.js';
import type { SellConfig } from './config.js';

export interface SlotComparison {
  /** Shrunk win rate of games where the item was bought. */
  readonly winRate: number;
  /** Win rate of all purchases in the same slots, weighted like the item's. */
  readonly averageWinRate: number;
  readonly nEff: number;
  /** True when only contexts with the current enemy damage profile were used. */
  readonly vsEnemyProfile: boolean;
}

interface Counts {
  winsW: number;
  gamesW: number;
  gamesW2: number;
}

function compare(
  itemId: ItemId,
  contexts: readonly ItemBuildContext[],
  kItem: number,
): Omit<SlotComparison, 'vsEnemyProfile'> | null {
  const slots = new Map<number, Map<ItemId, Counts>>();
  for (const context of contexts) {
    const slot = slots.get(context.slotIdx) ?? new Map<ItemId, Counts>();
    slots.set(context.slotIdx, slot);
    for (const row of context.items) {
      const acc = slot.get(row.itemId) ?? { winsW: 0, gamesW: 0, gamesW2: 0 };
      acc.winsW += row.winsW;
      acc.gamesW += row.gamesW;
      acc.gamesW2 += row.gamesW2;
      slot.set(row.itemId, acc);
    }
  }

  let wins = 0;
  let games = 0;
  let expected = 0;
  for (const slot of slots.values()) {
    const own = slot.get(itemId);
    // An item alone in its slot has nothing to be compared with.
    if (own === undefined || slot.size < 2) continue;
    let poolWins = 0;
    let poolGames = 0;
    for (const row of slot.values()) {
      const e = toEquivalentCounts(row.winsW, row.gamesW, row.gamesW2);
      poolWins += e.winsE;
      poolGames += e.gamesE;
    }
    if (poolGames <= 0) continue;
    const mine = toEquivalentCounts(own.winsW, own.gamesW, own.gamesW2);
    wins += mine.winsE;
    games += mine.gamesE;
    expected += mine.gamesE * (poolWins / poolGames);
  }
  if (games <= 0) return null;
  const averageWinRate = expected / games;
  return {
    winRate: averageWinRate + (wins - expected) / (games + kItem),
    averageWinRate,
    nEff: games,
  };
}

/**
 * Compares `itemId` at the narrowest level that clears `minGames`: the current
 * enemy damage profile first, then the whole champion and role. Null means the
 * data is too thin to say anything (the caller falls back to rules).
 */
export function compareInSlot(
  itemId: ItemId,
  build: ItemBuildExport,
  profileKey: ItemBuildProfileKey,
  config: SellConfig,
): SlotComparison | null {
  const completedSlots = build.contexts.filter(
    (c) => c.slotIdx >= 1 && c.slotIdx < ITEM_QUEST_SLOT_IDX && c.questSlot !== true,
  );
  const levels = [
    ...(profileKey === 'unknown'
      ? []
      : [{ contexts: completedSlots.filter((c) => c.profileKey === profileKey), narrow: true }]),
    { contexts: completedSlots, narrow: false },
  ];
  for (const level of levels) {
    const result = compare(itemId, level.contexts, config.kItem);
    if (result !== null && result.nEff >= config.minGames) {
      return { ...result, vsEnemyProfile: level.narrow };
    }
  }
  return null;
}
