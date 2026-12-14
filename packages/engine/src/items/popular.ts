/** What other players of this champion bought at a slot, most bought first. */

import { toEquivalentCounts } from '../weighting.js';
import type { ItemBuildExport, ItemId } from '@draftorb/shared';

export interface PopularItem {
  readonly itemId: ItemId;
  /** Share of the slot's purchases (0..1). */
  readonly share: number;
  readonly winRate: number;
  readonly nEff: number;
}

export function mostBoughtItems(
  build: ItemBuildExport,
  slotIdx: number,
  owned: readonly ItemId[],
  top = 3,
): PopularItem[] {
  const merged = new Map<ItemId, { winsW: number; gamesW: number; gamesW2: number }>();
  let total = 0;
  for (const context of build.contexts) {
    if (context.slotIdx !== slotIdx) continue;
    for (const item of context.items) {
      const acc = merged.get(item.itemId) ?? { winsW: 0, gamesW: 0, gamesW2: 0 };
      acc.winsW += item.winsW;
      acc.gamesW += item.gamesW;
      acc.gamesW2 += item.gamesW2;
      total += item.gamesW;
      merged.set(item.itemId, acc);
    }
  }
  return [...merged]
    .filter(([id]) => !owned.includes(id))
    .sort(([a, x], [b, y]) => y.gamesW - x.gamesW || a - b)
    .slice(0, top)
    .map(([itemId, m]) => ({
      itemId,
      share: m.gamesW / total,
      winRate: m.winsW / m.gamesW,
      nEff: toEquivalentCounts(m.winsW, m.gamesW, m.gamesW2).gamesE,
    }));
}
