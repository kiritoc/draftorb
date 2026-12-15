/**
 * @draftorb/etl — Named real-data scenarios for the draft item model (D-177).
 *
 * Each scenario is a recorded shop decision of the test patch chosen by a
 * rule (champion, role, slot, and optionally an enemy-team property), never
 * a hand-written game. Its expectations come from the observed decisions of
 * the test patch, never from opinion:
 *
 * - observed: the model's top 3 shares at least one item with the five most
 *   bought by this champion's class in this role at this slot (test patch,
 *   the scenario's own game excluded);
 * - conditions: no top-3 item has an effect the engine reports inactive;
 * - affordable: the first item's top pick is finished before the lane ends
 *   (D-020), a later one within the slot's horizon, at the estimated gold in
 *   hand and the role's measured income.
 */

import {
  DEFAULT_ITEM_CONTEXT_CONFIG,
  profileOf,
  recommendDraftItems,
  type DraftItemConfig,
} from '@draftorb/engine';
import type { ItemPriorsExport, Role } from '@draftorb/shared';

import type { ModelData } from '../item-model-report';
import { isLegendaryDecision, legendarySlot } from './report';
import type { DecisionRecord } from './types';

export interface ScenarioSpec {
  readonly name: string;
  readonly role: Role;
  readonly champion: number;
  readonly slot: number;
  /** Optional filter on the enemy team (e.g. mostly AP). */
  readonly enemies?: (record: DecisionRecord, data: ModelData) => boolean;
}

export interface ScenarioResult {
  readonly name: string;
  readonly found: boolean;
  readonly top3: readonly string[];
  readonly observedTop5: readonly string[];
  readonly bought: string;
  readonly observed: boolean;
  readonly conditions: boolean;
  readonly affordable: boolean;
  readonly inactive: readonly string[];
  readonly firstSeconds: number;
  readonly horizonSeconds: number;
  /** Decision time and the engine's gold-in-hand estimate. */
  readonly at: number;
  readonly goldInHand: number;
  /** Top pick finished before the lane phase ends (D-020 `laneEndSeconds`). */
  readonly beforeLaneEnd: boolean;
}

/** Share of the enemy team whose profile deals magic damage. */
export function enemyMagicShare(record: DecisionRecord, data: ModelData): number {
  const enemies = record.state.enemies;
  if (enemies.length === 0) return 0;
  const magic = enemies.filter((e) => {
    const d = profileOf(data.profiles, data.championTags, e.championId).damage;
    return d === 'AP';
  }).length;
  return magic / enemies.length;
}

export function runScenarios(input: {
  readonly specs: readonly ScenarioSpec[];
  readonly test: readonly DecisionRecord[];
  readonly data: ModelData;
  readonly priors: ReadonlyMap<Role, ItemPriorsExport>;
  readonly config: DraftItemConfig;
  readonly exclude: readonly number[];
}): ScenarioResult[] {
  const { data } = input;
  const name = (id: number): string => data.items[String(id)]?.name ?? String(id);
  const classOf = (id: number) => profileOf(data.profiles, data.championTags, id).class;
  return input.specs.map((spec) => {
    const matches = input.test.filter(
      (r) =>
        r.role === spec.role &&
        r.champ === spec.champion &&
        isLegendaryDecision(r, data.shop) &&
        Math.min(5, legendarySlot(r, data.shop)) === spec.slot &&
        (spec.enemies === undefined || spec.enemies(r, data)),
    );
    // The earliest such decision (by match index, then time) is the scenario.
    const record = [...matches].sort((a, b) => a.m - b.m || a.decisionAt - b.decisionAt)[0];
    if (record === undefined) {
      return {
        name: spec.name,
        found: false,
        top3: [],
        observedTop5: [],
        bought: '',
        observed: false,
        conditions: false,
        affordable: false,
        inactive: [],
        firstSeconds: 0,
        horizonSeconds: 0,
        at: 0,
        goldInHand: 0,
        beforeLaneEnd: false,
      };
    }
    const klass = classOf(spec.champion);
    const counts = new Map<number, number>();
    for (const r of input.test) {
      if (r.m === record.m || r.role !== spec.role || !r.expert) continue;
      if (!isLegendaryDecision(r, data.shop) || classOf(r.champ) !== klass) continue;
      if (Math.min(5, legendarySlot(r, data.shop)) !== spec.slot) continue;
      counts.set(r.bought, (counts.get(r.bought) ?? 0) + 1);
    }
    const observedTop5 = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 5)
      .map(([id]) => id);
    const { goldDiff: _hidden, ...state } = record.state;
    const prior = input.priors.get(spec.role);
    const result = recommendDraftItems({
      state,
      shop: data.shop,
      profiles: data.profiles,
      items: data.items,
      role: spec.role,
      lane: record.lane,
      exclude: input.exclude,
      config: input.config,
      ...(prior !== undefined ? { priors: prior } : {}),
      ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
    });
    const top3 = result.picks.slice(0, 3);
    const horizon =
      input.config.horizonSeconds[Math.min(result.slot, input.config.horizonSeconds.length) - 1] ??
      0;
    const inactive = top3.flatMap((p) => p.inactive.map((e) => `${name(p.itemId)}: ${e}`));
    return {
      name: spec.name,
      found: true,
      top3: top3.map((p) => name(p.itemId)),
      observedTop5: observedTop5.map(name),
      bought: name(record.bought),
      observed: top3.some((p) => observedTop5.includes(p.itemId)),
      conditions: inactive.length === 0,
      // First item: finished before the lane ends (the engine's lane-first
      // rule); later items: within the slot's horizon.
      affordable:
        spec.slot === 1
          ? record.decisionAt + (top3[0]?.seconds ?? Infinity) <=
            DEFAULT_ITEM_CONTEXT_CONFIG.laneEndSeconds
          : (top3[0]?.seconds ?? Infinity) <= horizon,
      inactive,
      firstSeconds: top3[0]?.seconds ?? 0,
      horizonSeconds: horizon,
      at: record.decisionAt,
      goldInHand: result.goldInHand,
      beforeLaneEnd:
        record.decisionAt + (top3[0]?.seconds ?? Infinity) <=
        DEFAULT_ITEM_CONTEXT_CONFIG.laneEndSeconds,
    };
  });
}
