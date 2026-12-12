/**
 * Sell candidates for the game screen (BL-046, D-103, D-140, D-143, D-175).
 *
 * Turns the engine's `recommendSells` result into a view. Every option shows
 * its reason plus either its sample size or the "Rule" label. Wording stays
 * "candidates, not orders", and a lone option is never highlighted.
 */

import type { ItemId, ItemsMap, Role } from '@draftorb/shared';
import { recommendSells, type SellCandidate } from '@draftorb/engine';

import type { LcdGameSnapshot } from '../live-client/live-client-map';
import { formatPercent } from '../setup/format';
import { strings } from '../strings';
import type { GameItemData } from './item-advice';

export interface SellOptionView {
  readonly itemId: ItemId;
  readonly name: string;
  readonly icon: string;
  /** The candidate featured among several (D-143 item 3). */
  readonly highlighted: boolean;
  readonly source: SellCandidate['source'];
  /** "Match data (n≈N)" or "Rule". */
  readonly basisLine: string;
  readonly reason: string;
}

export type SellAdviceView =
  | { readonly kind: 'options'; readonly options: readonly SellOptionView[] }
  /** There is still room, so nothing needs to go. */
  | { readonly kind: 'roomLeft' }
  /** Short of slots, but no owned item stands out. */
  | { readonly kind: 'none' };

function percent(fraction: number): string {
  return `${formatPercent(fraction)}%`;
}

function reasonText(candidate: SellCandidate): string {
  if (candidate.source === 'data') {
    const { winRate, averageWinRate, vsEnemyProfile } = candidate.reason;
    return strings.gameSellReasonData(percent(winRate), percent(averageWinRate), vsEnemyProfile);
  }
  switch (candidate.reason.kind) {
    case 'startingItem':
      return strings.gameSellReasonStarter;
    case 'looseComponent':
      return strings.gameSellReasonComponent;
    case 'unneededResist':
      return candidate.reason.resist === 'magicResist'
        ? strings.gameSellReasonMagicResist
        : strings.gameSellReasonArmor;
  }
}

function optionView(
  candidate: SellCandidate,
  items: ItemsMap,
  highlighted: boolean,
): SellOptionView {
  const item = items[String(candidate.itemId)];
  return {
    itemId: candidate.itemId,
    name: item?.name ?? strings.itemFallback(candidate.itemId),
    icon: item?.icon ?? '',
    highlighted,
    source: candidate.source,
    basisLine:
      candidate.source === 'data'
        ? strings.gameSellBasisData(candidate.nEff)
        : strings.gameSellBasisRule,
    reason: reasonText(candidate),
  };
}

/** Sell view for the identified local player; null without a `GameState`. */
export function adviseSells(
  snapshot: LcdGameSnapshot,
  role: Role,
  data: GameItemData,
): SellAdviceView | null {
  const state = snapshot.gameState;
  if (state === null) return null;
  const result = recommendSells({
    state,
    myRole: role,
    items: data.items,
    itemClasses: data.itemClasses,
    ...(data.build !== undefined ? { build: data.build } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  });
  if (!result.shortOfSlots) return { kind: 'roomLeft' };
  if (result.candidates.length === 0) return { kind: 'none' };
  const several = result.candidates.length >= 2;
  return {
    kind: 'options',
    options: result.candidates.map((c, i) => optionView(c, data.items, several && i === 0)),
  };
}
