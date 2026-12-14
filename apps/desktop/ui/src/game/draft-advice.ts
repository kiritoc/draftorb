/**
 * The draft item model for the Game screen (D-177): what the model computes
 * for this exact draft, beside what other players bought. Pure.
 */

import {
  mostBoughtItems,
  recommendDraftItems,
  type DraftItemInput,
  type DraftPick,
  type ItemLaneContext,
  type Lead,
} from '@draftorb/engine';
import type { ChampionId, ItemId, Role } from '@draftorb/shared';

import type { LcdGameSnapshot } from '../live-client/live-client-map';
import { formatPercent } from '../setup/format';
import { strings } from '../strings';
import type { GameItemData, ItemRefView } from './item-advice';

export interface DraftOptionView extends ItemRefView {
  readonly lines: readonly string[];
}

export interface DraftAdviceView {
  readonly context: string;
  readonly fed: string | null;
  readonly calculated: readonly DraftOptionView[];
  readonly popular: readonly DraftOptionView[];
  readonly scenarios: readonly { readonly label: string; readonly names: string }[];
}

const percent = (fraction: number): string => `${formatPercent(fraction)}%`;

/** Null when the release has no shop catalog or champion profiles. */
export function draftAdvice(
  snapshot: LcdGameSnapshot,
  role: Role,
  slotIdx: number,
  data: GameItemData,
  focus: readonly ChampionId[],
  lane?: ItemLaneContext,
): DraftAdviceView | null {
  const state = snapshot.gameState;
  const { shop, profiles } = data;
  if (state === null || shop === undefined || profiles === undefined) return null;

  const ref = (itemId: ItemId): ItemRefView => {
    const item = data.items[String(itemId)];
    return {
      itemId,
      name: item?.name ?? strings.itemFallback(itemId),
      icon: item?.icon ?? '',
    };
  };
  const names = (ids: readonly ChampionId[]): string =>
    ids
      .map((id) => snapshot.players.find((p) => p.championId === id)?.championName ?? String(id))
      .join(', ');

  const questItems = Object.entries(data.itemClasses.items)
    .filter(([id, c]) => c.cls === 'quest_line' && data.items[id]?.purchasable === true)
    .map(([id]) => Number(id));
  const input: DraftItemInput = {
    state,
    shop,
    profiles,
    items: data.items,
    focus,
    role,
    ...(lane !== undefined ? { lane } : {}),
    exclude: questItems,
    stage: slotIdx === 0 ? 'starter' : 'finished',
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  };
  const result = recommendDraftItems(input);

  const view = (pick: DraftPick): DraftOptionView => ({
    ...ref(pick.itemId),
    lines: [
      ...pick.reasons.map((reason) => {
        switch (reason.kind) {
          case 'durability':
            return strings.draftDurability(percent(reason.gain));
          case 'damage':
            return strings.draftDamage(percent(reason.gain));
          case 'utility':
            return strings.draftUtility;
          case 'team':
            return strings.draftTeam(percent(reason.gain));
          case 'lifeline':
            return strings.draftLifeline(Math.round(reason.health));
          case 'trait':
            return strings.draftTraits[reason.trait];
        }
      }),
      strings.draftTiming(Math.ceil(pick.seconds / 60)),
      ...(pick.firstStep === null
        ? []
        : [
            strings.draftFirstStep(
              ref(pick.firstStep.itemId).name,
              Math.ceil(pick.firstStep.seconds / 60),
            ),
          ]),
      ...(pick.unmodeled ? [strings.draftUnmodeled] : []),
    ],
  });

  // Starting items: supports take the quest item; junglers choose a pet the
  // model cannot compare, so only the observed list is shown for them.
  let calculated: DraftOptionView[];
  if (slotIdx === 0 && role === 'SUPPORT') {
    calculated = questItems.map((id) => ({ ...ref(id), lines: [strings.draftSupportQuest] }));
  } else if (slotIdx === 0 && role === 'JUNGLE') {
    calculated = [];
  } else {
    calculated = [...result.picks, ...(result.boots === null ? [] : [result.boots])].map(view);
  }

  const popular =
    data.build === undefined
      ? []
      : mostBoughtItems(data.build, slotIdx, state.me.items).map((item) => ({
          ...ref(item.itemId),
          lines: [
            strings.draftPopular(percent(item.share), percent(item.winRate), Math.round(item.nEff)),
          ],
        }));

  const scenario = (lead: Lead, label: string) => ({
    label,
    names: recommendDraftItems({ ...input, lead })
      .picks.map((p) => ref(p.itemId).name)
      .join(', '),
  });

  return {
    context: strings.draftContext(strings.draftLead[result.lead], percent(result.physicalShare)),
    fed:
      result.fedEnemies.length + result.fedAllies.length === 0
        ? null
        : strings.draftFed(names(result.fedEnemies), names(result.fedAllies)),
    calculated,
    popular,
    scenarios:
      slotIdx === 0
        ? []
        : [scenario('ahead', strings.draftIfAhead), scenario('behind', strings.draftIfBehind)],
  };
}
