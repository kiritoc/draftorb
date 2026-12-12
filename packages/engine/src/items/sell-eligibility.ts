/**
 * @draftorb/engine — Which owned items may ever be a sell candidate
 * (BL-046, D-143 guardrails 1 and 4, D-106, D-175).
 *
 * The filter is an allowlist and fails closed: only items the classes export
 * calls `starter`, `component` or `completed` can pass. Quest-line items,
 * quest rewards, jungle pets, consumables (SUPPORT role-quest Control Wards),
 * boots, excluded items and anything unknown never do. Ids are never listed
 * here; the D-083 taxonomy and the catalog decide.
 */

import type { ItemClassName, ItemClassesExport, ItemId, ItemsMap } from '@draftorb/shared';

export type SellableClass = Extract<ItemClassName, 'starter' | 'component' | 'completed'>;

const QUEST_CLASSES: ReadonlySet<ItemClassName> = new Set([
  'quest_line',
  'quest_reward',
  'jungle_path',
]);

/** Data Dragon tags of quest and income items, a second net behind the classes. */
const QUEST_TAGS: ReadonlySet<string> = new Set(['Quest', 'GoldPer']);

/**
 * True when the item, or anything it is built from, is a quest item or boots.
 * Walking `from` catches a new quest reward or a tier-3 boots upgrade that the
 * classifier's id lists and tags do not know yet and would call `completed`.
 *
 * Boots are all protected (D-106): ADC boots sit in the role-quest slot and
 * MID tier-3 boots are a quest reward, and the game client does not report
 * which slot or quest an item belongs to.
 */
function hasProtectedLineage(
  itemId: ItemId,
  items: ItemsMap,
  classes: ItemClassesExport,
  seen: Set<ItemId> = new Set(),
): boolean {
  if (seen.has(itemId)) return false;
  seen.add(itemId);
  const cls = classes.items[String(itemId)]?.cls;
  if (cls === 'boots' || (cls !== undefined && QUEST_CLASSES.has(cls))) return true;
  const item = items[String(itemId)];
  if (item === undefined) return false;
  if (item.tags.some((tag) => tag === 'Boots' || QUEST_TAGS.has(tag))) return true;
  return item.from.some((part) => hasProtectedLineage(part, items, classes, seen));
}

/** The sellable class of `itemId`, or null when it must never be suggested. */
export function sellableClass(
  itemId: ItemId,
  items: ItemsMap,
  classes: ItemClassesExport,
): SellableClass | null {
  const cls = classes.items[String(itemId)]?.cls;
  if (cls !== 'starter' && cls !== 'component' && cls !== 'completed') return null;
  if (items[String(itemId)] === undefined) return null;
  return hasProtectedLineage(itemId, items, classes) ? null : cls;
}

/**
 * Inventory entries that take one of the six main slots, as far as the
 * snapshot can tell. Consumables and trinkets are not counted, nor are ADC
 * boots (quest slot, D-106), so the count errs low and advice errs quiet.
 */
export function occupiedMainSlots(
  owned: readonly ItemId[],
  classes: ItemClassesExport,
  isAdc: boolean,
): number {
  return owned.filter((id) => {
    const cls = classes.items[String(id)]?.cls;
    return cls !== 'consumable' && !(isAdc && cls === 'boots');
  }).length;
}
