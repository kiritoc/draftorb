/**
 * @draftorb/engine — Sell candidates among the items you own (BL-046,
 * SPECS §8.2, D-103, D-106, D-143, D-175).
 *
 * Rule + data hybrid. Selling is a slot decision, so nothing is proposed until
 * the main inventory is nearly full. Each eligible owned item then gets at
 * most one reason:
 *
 *  1. data: a completed item that did worse than other purchases in the same
 *     slot, with at least `minGames` effective games (`n`);
 *  2. otherwise a labelled rule: a leftover starting item, a resist that does
 *     little against a one-sided enemy team, or a loose component when full.
 *
 * Data gathered against the current enemy damage profile that shows the item
 * holding up silences the rules for it. Results are candidates, never orders.
 * Pure: no DOM/Node/network/IO.
 */

import type {
  ChampionTagsMap,
  GameState,
  Item,
  ItemBuildExport,
  ItemClassesExport,
  ItemId,
  ItemsMap,
  Role,
} from '@draftorb/shared';

import { itemPowerComponents } from './analytic.js';
import { DEFAULT_SELL_CONFIG } from './config.js';
import type { SellConfig } from './config.js';
import { deriveItemContext } from './context.js';
import type { ItemContext } from './context.js';
import { compareInSlot } from './sell-data.js';
import { occupiedMainSlots, sellableClass } from './sell-eligibility.js';
import type { SellableClass } from './sell-eligibility.js';
import type { SellCandidate, SellRecommendationResult, SellRuleReason } from './sell-types.js';

export interface RecommendSellsInput {
  readonly state: GameState;
  readonly myRole: Role;
  /** `roles/<ROLE>/builds/<championId>.json`; absent means rules only. */
  readonly build?: ItemBuildExport;
  readonly items: ItemsMap;
  readonly itemClasses: ItemClassesExport;
  readonly championTags?: ChampionTagsMap;
  readonly sellConfig?: SellConfig;
}

/**
 * The resist on `item` that the enemy team barely tests, or null. Enemies with
 * no damage type count against the rule, so a gap in the tags cannot trigger it.
 */
function unneededResist(
  item: Item,
  state: GameState,
  ctx: ItemContext,
  tags: ChampionTagsMap | undefined,
  config: SellConfig,
): SellRuleReason | null {
  if (state.enemies.length < config.minEnemiesForDamageRule) return null;
  const { armor, mr } = itemPowerComponents(item);
  if (armor > 0 === mr > 0) return null;
  const enemyDamage = mr > 0 ? 'AD' : 'AP';
  const otherShare = state.enemies.reduce(
    (sum, enemy, i) =>
      tags?.[String(enemy.championId)]?.damageType === enemyDamage
        ? sum
        : sum + (ctx.threatShares[i] ?? 0),
    0,
  );
  if (otherShare > config.maxOtherDamageShare) return null;
  return { kind: 'unneededResist', resist: mr > 0 ? 'magicResist' : 'armor', enemyDamage };
}

function ruleReason(
  cls: SellableClass,
  item: Item,
  occupied: number,
  state: GameState,
  ctx: ItemContext,
  tags: ChampionTagsMap | undefined,
  config: SellConfig,
): SellRuleReason | null {
  if (cls === 'starter') return { kind: 'startingItem' };
  if (cls === 'component') {
    return occupied >= config.componentMinOccupiedSlots ? { kind: 'looseComponent' } : null;
  }
  return unneededResist(item, state, ctx, tags, config);
}

/** Featured first: leftover starter, then data (worst first), then other rules. */
function rank(candidate: SellCandidate): readonly [number, number] {
  if (candidate.source === 'data') {
    return [1, candidate.reason.winRate - candidate.reason.averageWinRate];
  }
  const order = { startingItem: 0, unneededResist: 2, looseComponent: 3 } as const;
  return [order[candidate.reason.kind], 0];
}

/** Sell candidates for `state.me`; every candidate is an item you own. */
export function recommendSells(input: RecommendSellsInput): SellRecommendationResult {
  const config = input.sellConfig ?? DEFAULT_SELL_CONFIG;
  const { state, myRole, items, itemClasses, championTags } = input;
  const occupiedSlots = occupiedMainSlots(state.me.items, itemClasses, myRole === 'ADC');
  if (occupiedSlots < config.minOccupiedSlots) {
    return { candidates: [], occupiedSlots, shortOfSlots: false };
  }

  const classMap = new Map(
    Object.entries(itemClasses.items).map(([id, entry]) => [Number(id), { cls: entry.cls }]),
  );
  const ctx = deriveItemContext(state, myRole, { itemClasses: classMap, items, championTags });
  const build =
    input.build?.championId === state.me.championId && input.build.myRole === myRole
      ? input.build
      : undefined;

  const candidates: SellCandidate[] = [];
  for (const itemId of new Set<ItemId>(state.me.items)) {
    const cls = sellableClass(itemId, items, itemClasses);
    const item = items[String(itemId)];
    if (cls === null || item === undefined) continue;

    const data =
      cls === 'completed' && build !== undefined
        ? compareInSlot(itemId, build, ctx.profileKey, config)
        : null;
    if (data !== null && data.averageWinRate - data.winRate >= config.minWinRateDeficit) {
      const { nEff, winRate, averageWinRate, vsEnemyProfile } = data;
      candidates.push({
        itemId,
        source: 'data',
        nEff,
        reason: { kind: 'underperforms', winRate, averageWinRate, vsEnemyProfile },
      });
      continue;
    }
    if (data?.vsEnemyProfile === true) continue;

    const reason = ruleReason(cls, item, occupiedSlots, state, ctx, championTags, config);
    if (reason !== null) candidates.push({ itemId, source: 'rule', reason });
  }

  candidates.sort((a, b) => {
    const [groupA, scoreA] = rank(a);
    const [groupB, scoreB] = rank(b);
    return groupA - groupB || scoreA - scoreB || a.itemId - b.itemId;
  });
  return {
    candidates: candidates.slice(0, config.topCandidates),
    occupiedSlots,
    shortOfSlots: true,
  };
}
