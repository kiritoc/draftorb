/**
 * Next-item options for the game screen (v3, SPECS §8.2, D-140, D-143).
 *
 * Runs the engine's `recommendItems` on the mapped Live Client
 * `GameState` and turns the result into a view. Guardrails (D-140, D-143
 * items 2-3): the screen proposes several options and highlights one; it
 * never shows a single prescription, so a lone option is shown without the
 * highlight. Data-layer figures are observational ("players who bought it
 * here won ...") with their sample size; a pick below the evidence gate
 * shows "Not enough data" and no bare rate; analytic picks are labelled as
 * rules (D-103). Sell candidates live in `sell-advice.ts` (BL-046).
 */

import type {
  ChampionTagsMap,
  ItemBuildExport,
  ItemClassesExport,
  ItemId,
  ItemsMap,
  Role,
  StateScaleExport,
} from '@draftorb/shared';
import {
  ITEM_QUEST_SLOT_IDX,
  recommendItems,
  recommendItemScenarios,
  type ItemLaneContext,
  type ItemEvidence,
  type ItemPick,
} from '@draftorb/engine';

import type { LcdGameSnapshot } from '../live-client/live-client-map';
import { formatPercent } from '../setup/format';
import { strings } from '../strings';

/** Everything `recommendItems` reads, loaded by `data/game-items.ts`. */
export interface GameItemData {
  readonly patch: string;
  readonly items: ItemsMap;
  readonly itemClasses: ItemClassesExport;
  readonly stateScale?: StateScaleExport;
  /** `roles/<ROLE>/builds/<championId>.json`; absent means analytic rules only. */
  readonly build?: ItemBuildExport;
  readonly championTags?: ChampionTagsMap;
}

export interface ItemOptionView {
  readonly itemId: ItemId;
  readonly name: string;
  readonly icon: string;
  /** The one option featured among several (D-140); never set on a lone option. */
  readonly highlighted: boolean;
  readonly source: ItemPick['source'];
  /** Sample-sized result line, "Not enough data" or the rule label. */
  readonly statsLine: string;
  /** Pick share, shown separately from the win rate (D-102); data picks only. */
  readonly shareLine?: string;
  readonly reasons: readonly string[];
  readonly evidence: ItemEvidence;
  readonly fallbackLabel?: string;
}

export interface ItemRefView {
  readonly itemId: ItemId;
  readonly name: string;
  readonly icon: string;
}

export interface ItemScenarioView {
  readonly scenario: 'win' | 'lose' | 'even';
  readonly stateBucket: 'ahead' | 'even' | 'behind';
  readonly topItemNames: readonly string[];
  readonly fallback: boolean;
}

export type ItemAdviceView =
  | {
      readonly kind: 'options';
      readonly role: Role;
      readonly options: readonly ItemOptionView[];
      readonly skip: readonly ItemRefView[];
      readonly scenarios: readonly ItemScenarioView[];
    }
  /** The next completed-item slot would be past the inventory. */
  | { readonly kind: 'full'; readonly role: Role }
  /** No candidate scored (no data and no rule result). */
  | { readonly kind: 'none'; readonly role: Role };

/** Role for the advice: the game client's position for you, else `fallback`. */
export function adviceRole(snapshot: LcdGameSnapshot, fallback: Role): Role {
  const index = snapshot.localPlayerIndex;
  const me = index === null ? undefined : snapshot.players[index];
  return me?.role ?? fallback;
}

/**
 * Role-tagged champions around you for the lane-phase context keys. Only
 * players whose champion resolved and whose position is known take part,
 * matching the champions the mapped `GameState` holds.
 */
export function itemLaneContext(snapshot: LcdGameSnapshot): ItemLaneContext | undefined {
  const index = snapshot.localPlayerIndex;
  const me = index === null ? undefined : snapshot.players[index];
  if (me === undefined || me.team === null) return undefined;
  const allies: { role: Role; championId: number }[] = [];
  const enemies: { role: Role; championId: number }[] = [];
  snapshot.players.forEach((player, i) => {
    if (i === index || player.championId === null || player.role === null) return;
    if (player.team === me.team) allies.push({ role: player.role, championId: player.championId });
    else if (player.team !== null) {
      enemies.push({ role: player.role, championId: player.championId });
    }
  });
  return { allies, enemies };
}

function itemRef(itemId: ItemId, items: ItemsMap): ItemRefView {
  const item = items[String(itemId)];
  return {
    itemId,
    name: item?.name ?? strings.itemFallback(itemId),
    icon: item?.icon ?? '',
  };
}

function percent(fraction: number): string {
  return `${formatPercent(fraction)}%`;
}

function optionView(pick: ItemPick, items: ItemsMap, highlighted: boolean): ItemOptionView {
  const ref = itemRef(pick.itemId, items);
  const base = {
    ...ref,
    highlighted,
    source: pick.source,
    reasons: pick.reasons,
    evidence: pick.evidence,
    ...(pick.fallbackLabel !== undefined ? { fallbackLabel: pick.fallbackLabel } : {}),
  };
  if (pick.source === 'analytic') {
    return { ...base, statsLine: strings.gameAdviceRule };
  }
  const nEff = pick.nEff ?? 0;
  if (pick.lowData || pick.winRate === undefined) {
    return { ...base, statsLine: strings.gameAdviceLowData(nEff) };
  }
  return {
    ...base,
    statsLine: strings.gameAdviceDataStats(percent(pick.winRate), nEff),
    ...(pick.pickShare !== undefined
      ? { shareLine: strings.gameAdvicePickShare(percent(pick.pickShare)) }
      : {}),
  };
}

/**
 * Item options for the identified local player; null while the snapshot
 * has no `GameState` (local player unidentified or clock unknown).
 */
export function adviseItems(
  snapshot: LcdGameSnapshot,
  role: Role,
  data: GameItemData,
): ItemAdviceView | null {
  const state = snapshot.gameState;
  if (state === null) return null;
  const lane = itemLaneContext(snapshot);
  const result = recommendItems({
    state,
    myRole: role,
    items: data.items,
    itemClasses: data.itemClasses,
    ...(data.build !== undefined ? { build: data.build } : {}),
    ...(data.stateScale !== undefined ? { stateScale: data.stateScale } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
    ...(lane !== undefined ? { lane } : {}),
  });
  if (result.slotIdx >= ITEM_QUEST_SLOT_IDX) return { kind: 'full', role };
  if (result.picks.length === 0) return { kind: 'none', role };
  const several = result.picks.length >= 2;
  const scenarios = recommendItemScenarios({
    state,
    myRole: role,
    items: data.items,
    itemClasses: data.itemClasses,
    ...(data.build !== undefined ? { build: data.build } : {}),
    ...(data.stateScale !== undefined ? { stateScale: data.stateScale } : {}),
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
    ...(lane !== undefined ? { lane } : {}),
  }).map((evaluation) => ({
    scenario: evaluation.scenario,
    stateBucket: evaluation.stateBucket,
    topItemNames: evaluation.result.picks
      .slice(0, 3)
      .map((pick) => itemRef(pick.itemId, data.items).name),
    fallback: evaluation.result.picks.some((pick) => pick.source === 'analytic'),
  }));
  return {
    kind: 'options',
    role,
    options: result.picks.map((pick, i) => optionView(pick, data.items, several && i === 0)),
    skip: result.avoid.map((pick) => itemRef(pick.itemId, data.items)),
    scenarios,
  };
}
