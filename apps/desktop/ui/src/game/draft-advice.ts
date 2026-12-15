/**
 * The draft item model for the Game screen (D-177). Pure.
 *
 * Two columns. "Calculated for this draft" is `recommendDraftItems`: the
 * observed purchase order of players (champion, then class, then role,
 * `item-priors.json`) combined with a value score of each item in this
 * exact game. "Observed in similar games" is the like-for-like data layer
 * of `recommendItems` (SPECS §8.2 item scoring v2, lane and state back-off),
 * phrased as observations with their sample size; it stays empty when that
 * layer fell back to analytic rules.
 *
 * Honesty rules: each option shows the reasons that drove its rank, in the
 * engine's order; effects the model gave no value, valued only in part, or
 * that are inactive with this inventory, are named on the option so nobody
 * reads them as fully valued.
 * Guardrails (D-140, D-143): several options with one highlighted, never a
 * lone highlighted option.
 */

import {
  recommendDraftItems,
  type DraftItemInput,
  type DraftItemResult,
  type DraftPick,
  type DraftReason,
  type ItemLaneContext,
} from '@draftorb/engine';
import type { ChampionId, ItemId, Role } from '@draftorb/shared';

import { DRAFT_MAX_REASONS } from '../config';
import type { LcdGameSnapshot } from '../live-client/live-client-map';
import { formatPercent } from '../setup/format';
import { strings } from '../strings';
import type { GameItemData, ItemOptionView, ItemRefView } from './item-advice';

export interface DraftOptionView extends ItemRefView {
  /** The one option featured among several (D-140); never set on a lone option. */
  readonly highlighted: boolean;
  readonly lines: readonly string[];
  /**
   * "Not valued: ..." / "Partly valued: ..." / "Inactive now: ...": effects
   * that earned no value or only part of it, each named once; then the
   * after-lane line.
   */
  readonly caveats: readonly string[];
}

export interface DraftAdviceView {
  /** "You: ahead · Team: behind ..." and the enemy damage mix. */
  readonly context: string;
  readonly fed: string | null;
  readonly calculated: readonly DraftOptionView[];
  /** `recommendItems` data-layer picks; empty when it fell back to rules. */
  readonly observed: readonly DraftOptionView[];
  readonly scenarios: readonly { readonly label: string; readonly names: string }[];
}

const percent = (fraction: number): string => `${formatPercent(fraction)}%`;
const minutesOf = (seconds: number): number => Math.ceil(seconds / 60);

function timingLine(seconds: number, phrase: (minutes: number) => string): string {
  return seconds <= 0 ? strings.draftAffordableNow : phrase(minutesOf(seconds));
}

/** One reason as the player reads it; null for a context key with no wording. */
export function draftReasonLine(reason: DraftReason, boots: boolean): string | null {
  switch (reason.kind) {
    case 'observed': {
      const who = strings.draftObservedWho[reason.level];
      return boots
        ? strings.draftObservedBoots(percent(reason.share), who, reason.n, reason.players)
        : strings.draftObservedSlot(
            percent(reason.share),
            who,
            reason.slot,
            reason.n,
            reason.players,
          );
    }
    case 'context':
      return strings.draftContextReasons[reason.context] ?? null;
    case 'soon':
      return timingLine(reason.seconds, strings.draftSoon);
    case 'term':
      switch (reason.term) {
        case 'durability':
          return strings.draftTermDurability(percent(reason.gain));
        case 'damage':
          return strings.draftTermDamage(percent(reason.gain));
        case 'allyProtect':
          return strings.draftTermAllyProtect(percent(reason.gain));
        case 'teamAmp':
          return strings.draftTermTeamAmp(percent(reason.gain));
        case 'counter':
          return strings.draftTermCounter;
        case 'utility':
          return strings.draftTermUtility;
      }
  }
}

/**
 * Lines of one calculated option: its reasons in rank order (at most
 * `DRAFT_MAX_REASONS`), the timing (unless a `soon` reason said it), then
 * the first component to buy.
 */
export function draftPickLines(
  pick: DraftPick,
  nameOf: (itemId: ItemId) => string,
  boots = false,
): string[] {
  const reasons = pick.reasons.slice(0, DRAFT_MAX_REASONS);
  const lines = reasons.flatMap((reason) => draftReasonLine(reason, boots) ?? []);
  if (!reasons.some((reason) => reason.kind === 'soon')) {
    lines.push(timingLine(pick.seconds, strings.draftTiming));
  }
  const step = pick.firstStep;
  if (step !== null) {
    const name = nameOf(step.itemId);
    lines.push(
      step.seconds <= 0
        ? strings.draftFirstStepNow(name)
        : strings.draftFirstStep(name, minutesOf(step.seconds)),
    );
  }
  return lines;
}

/**
 * Effects of the option that earned no value or only part of it, named so
 * they are never read as fully valued. Each effect is named once, in the
 * list of its strongest caveat: inactive now, then not valued, then partly
 * valued (the engine assigns them in that order; the screen enforces it).
 * Shown in the order Not valued, Partly valued, Inactive now, then the
 * after-lane line. `pick.unreadCounts` is not shown: a count the model did
 * not read leaves the effect's amount valued (D-177).
 */
export function draftPickCaveats(pick: DraftPick): string[] {
  const inactive = pick.inactive;
  const unvalued = pick.unvalued.filter((name) => !inactive.includes(name));
  const partly = pick.partlyValued.filter(
    (name) => !inactive.includes(name) && !unvalued.includes(name),
  );
  return [
    ...(unvalued.length > 0 ? [strings.draftNotValued(unvalued.join(', '))] : []),
    ...(partly.length > 0 ? [strings.draftPartlyValued(partly.join(', '))] : []),
    ...(inactive.length > 0 ? [strings.draftInactive(inactive.join(', '))] : []),
    ...(pick.afterLane ? [strings.draftAfterLane] : []),
  ];
}

/** Highlights the first option when there are several (D-140, D-143 item 3). */
function featureFirst(options: readonly DraftOptionView[], ranked: boolean): DraftOptionView[] {
  const feature = ranked && options.length >= 2;
  return options.map((option, i) => ({ ...option, highlighted: feature && i === 0 }));
}

/**
 * The draft view; null when the release has no (valid) shop catalog or
 * champion profiles, so the caller keeps the previous options view.
 * `observed` are the `recommendItems` options of the data layer (empty when
 * it fell back to rules). One engine call: the ahead / behind lines come
 * from `result.scenarios`.
 */
export function draftAdvice(
  snapshot: LcdGameSnapshot,
  role: Role,
  slotIdx: number,
  data: GameItemData,
  focus: readonly ChampionId[],
  observed: readonly ItemOptionView[],
  lane?: ItemLaneContext,
): DraftAdviceView | null {
  const state = snapshot.gameState;
  const { shop, profiles, priors } = data;
  // The ranking was validated with the observed order as its prior (D-177);
  // without the role's priors the value model alone is not shown, and the
  // screen keeps its previous advice.
  if (
    state === null ||
    shop === undefined ||
    profiles === undefined ||
    priors === undefined ||
    priors.myRole !== role
  ) {
    return null;
  }

  const ref = (itemId: ItemId): ItemRefView => {
    const item = data.items[String(itemId)];
    return {
      itemId,
      name: item?.name ?? strings.itemFallback(itemId),
      icon: item?.icon ?? '',
    };
  };
  const nameOf = (itemId: ItemId): string => ref(itemId).name;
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
    scenarios: true,
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
    priors,
  };
  const result: DraftItemResult = recommendDraftItems(input);

  const view = (pick: DraftPick, boots: boolean): DraftOptionView => ({
    ...ref(pick.itemId),
    highlighted: false,
    lines: draftPickLines(pick, nameOf, boots),
    caveats: draftPickCaveats(pick),
  });

  // Starting items: supports take the quest item (a role rule, not a
  // ranking); junglers choose a pet the model cannot compare, so only the
  // observed column is shown for them.
  let calculated: DraftOptionView[];
  let ranked = true;
  if (slotIdx === 0 && role === 'SUPPORT') {
    ranked = false;
    calculated = questItems.map((id) => ({
      ...ref(id),
      highlighted: false,
      lines: [strings.draftSupportQuest],
      caveats: [],
    }));
  } else if (slotIdx === 0) {
    // Starting items have no observed-order prior (the export covers finished
    // items and boots only), and the value model alone is not shown (D-177):
    // the observed column stands alone. Junglers also choose a pet.
    ranked = false;
    calculated = [];
  } else {
    calculated = [
      ...result.picks.map((pick) => view(pick, false)),
      ...(result.boots === null ? [] : [view(result.boots, true)]),
    ];
  }
  // Boots are ranked apart: the highlight is earned among the main picks only.
  const featuredCalculated = ranked && result.picks.length >= 2;
  const calculatedViews = featureFirst(calculated, featuredCalculated);
  const observedViews = featureFirst(
    observed.map((option) => ({
      itemId: option.itemId,
      name: option.name,
      icon: option.icon,
      highlighted: false,
      lines: [option.statsLine, ...(option.shareLine !== undefined ? [option.shareLine] : [])],
      caveats: [],
    })),
    !featuredCalculated,
  );

  const scenarioNames = (ids: readonly ItemId[]): string => ids.map(nameOf).join(', ');
  const scenarios =
    slotIdx === 0 || result.scenarios === undefined
      ? []
      : [
          { label: strings.draftIfAhead, names: scenarioNames(result.scenarios.ahead) },
          { label: strings.draftIfBehind, names: scenarioNames(result.scenarios.behind) },
        ];

  return {
    context: strings.draftContext(
      strings.draftLead[result.myLead],
      strings.draftLead[result.teamLead],
      percent(result.physicalShare),
    ),
    fed:
      result.fedEnemies.length + result.fedAllies.length === 0
        ? null
        : strings.draftFed(names(result.fedEnemies), names(result.fedAllies)),
    calculated: calculatedViews,
    observed: observedViews,
    scenarios,
  };
}
