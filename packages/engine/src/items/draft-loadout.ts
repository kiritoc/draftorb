/**
 * @draftorb/engine — The stats and active effects of an inventory (D-177).
 *
 * Item stats first, then each effect whose conditions this inventory meets,
 * with the share of a fight it is up (`uptime`): its permanent stats, its
 * timed stats (buffs, scaled by duration and cooldown) and its stat
 * conversions. Every effect lands in at most one report list: inactive (a
 * condition unmet), not valued (no magnitude the model reads), partly valued
 * (an amount unread or a part not modelled) or with unread counts only. Pure.
 */

import type {
  Buff,
  EffectMagnitudes,
  ItemEffect,
  ItemShopEntry,
  ItemStatKey,
  Scaled,
  StatRatio,
} from '@draftorb/shared';

import type { DraftItemConfig } from './draft-config.js';
import { atLevel, type GameContext } from './draft-context.js';
import type { Battlefield } from './draft-field.js';
import { holderBuff, modelValues, notModelledParts } from './draft-magnitudes.js';

export type Stats = Partial<Record<ItemStatKey, number>>;

export const scaledAt = (s: Scaled, level: number): number =>
  s.by === 'none' ? s.max : s.min + ((s.max - s.min) * (Math.min(18, Math.max(1, level)) - 1)) / 17;

function entryStats(entry: ItemShopEntry, ranged: boolean): Stats {
  return ranged && entry.rangedStats !== undefined
    ? { ...entry.stats, ...entry.rangedStats }
    : entry.stats;
}

function sumStats(entries: readonly ItemShopEntry[], ranged: boolean): Stats {
  const total: Stats = {};
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entryStats(entry, ranged)) as [
      ItemStatKey,
      number,
    ][]) {
      total[key] = (total[key] ?? 0) + value;
    }
  }
  return total;
}

const magnitudesOf = (effect: ItemEffect, ranged: boolean): EffectMagnitudes =>
  ranged && effect.ranged !== undefined
    ? { ...effect.magnitudes, ...effect.ranged }
    : effect.magnitudes;

/** Effect reasons: which effects counted, which did not and why (one list per effect). */
export interface EffectStatus {
  readonly inactive: readonly string[];
  readonly unvalued: readonly string[];
  /** Valued, with an amount left unread or a part the model does not value. */
  readonly partlyValued: readonly string[];
  /** Valued, with only counts (stacks, charges...) left unread. */
  readonly unreadCounts: readonly string[];
}

export interface ActiveEffect {
  readonly effect: ItemEffect;
  readonly m: EffectMagnitudes;
  /** Share of a fight the effect is up. */
  readonly uptime: number;
}

export interface Loadout {
  readonly stats: Stats;
  readonly effects: readonly ActiveEffect[];
  readonly status: EffectStatus;
  /** Health from item stats, with bonus health from items added again (Warmog-like). */
  readonly itemHealth: number;
  /** Health granted by effects (permanent, timed or converted), share of fight applied. */
  readonly effectHealth: number;
}

export function effectLabel(entry: ItemShopEntry, effect: ItemEffect): string {
  return effect.name ?? `${entry.name} (${effect.active ? 'active' : 'passive'})`;
}

/** Share of a fight an effect gated on my low health is up, from the enemy burst. */
export const lowHealthUptime = (burst: number, config: DraftItemConfig): number =>
  Math.min(1, Math.max(0, config.lowHealthUptime.base + config.lowHealthUptime.perBurst * burst));

/** How often an effect with a cooldown is up: once per fight at most, rarer with a long cooldown. */
const fightShare = (effect: ItemEffect, config: DraftItemConfig): number =>
  effect.cooldown === undefined
    ? 1
    : Math.min(1, config.fightIntervalSeconds / Math.max(effect.cooldown, 1));

/** Share of a fight a timed stat is up, from its duration and the effect's cooldown. */
export function buffUptime(buff: Buff, effect: ItemEffect, config: DraftItemConfig): number {
  const lasts =
    buff.untilCombatEnd === true ? 1 : Math.min(1, (buff.seconds ?? 0) / config.fightSeconds);
  return lasts * fightShare(effect, config);
}

/** My stat a conversion is a share of. */
function source(of: StatRatio['of'], s: Stats, ctx: GameContext, bonusHealth: number): number {
  const level = ctx.levelAhead;
  switch (of) {
    case 'ap':
      return s.ap ?? 0;
    case 'bonusAd':
      return s.ad ?? 0;
    case 'baseAd':
      return atLevel(ctx.me.ad, level);
    case 'bonusHealth':
      return bonusHealth;
    case 'bonusMana':
      return s.mana ?? 0;
    case 'maxMana':
      return atLevel(ctx.me.mana, level) + (s.mana ?? 0);
    case 'bonusArmor':
      return s.armor ?? 0;
    case 'bonusMr':
      return s.mr ?? 0;
    case 'manaRegenPct':
      return s.manaRegenPct ?? 0;
  }
}

export type Valuation = 'unvalued' | 'partly' | 'counts' | 'full';
/** Valuations already worked out, per effect (one cache per valuer, i.e. per decision). */
export type ValuationCache = Map<ItemEffect, Valuation>;

/**
 * What the model makes of an effect, the same for every inventory it is in:
 * not valued, partly valued, valued with unread counts only, or fully valued.
 * Counters carry a kind but rarely a number: the engine values them with a
 * game constant or a fixed share (see `raw`), so they count as valued.
 */
function classify(effect: ItemEffect, m: EffectMagnitudes, cache?: ValuationCache): Valuation {
  const hit = cache?.get(effect);
  if (hit !== undefined) return hit;
  const counter = effect.kinds.some(
    (k) => k === 'antiHeal' || k === 'antiShield' || k === 'spellShield',
  );
  const reads = modelValues(m);
  const valuation: Valuation = !reads
    ? counter
      ? 'full'
      : 'unvalued'
    : effect.unread.some((u) => u.kind === 'amount') || notModelledParts(m).length > 0
      ? 'partly'
      : effect.unread.length > 0
        ? 'counts'
        : 'full';
  cache?.set(effect, valuation);
  return valuation;
}

/** Stats and active effects of an inventory; conditions checked against it. */
export function loadout(
  entries: readonly ItemShopEntry[],
  ctx: GameContext,
  field: Battlefield,
  config: DraftItemConfig,
  /** Per-decision cache; the holder type is fixed within one decision. */
  cache?: ValuationCache,
): Loadout {
  const stats = sumStats(entries, ctx.ranged);
  const seen = new Set<string>();
  const all = entries.flatMap((entry) =>
    entry.effects.flatMap((effect) => {
      const key = effect.name ?? `${entry.name}|${effect.slot}`;
      if (effect.unique && seen.has(key)) return [];
      seen.add(key);
      return [{ entry, effect, m: magnitudesOf(effect, ctx.ranged) }];
    }),
  );
  // Passive stats first (they can unlock thresholds), then the thresholds.
  const itemHp = stats.hp ?? 0;
  const fromItems = all.reduce((s, x) => s + (x.m.bonusHealthFromItems ?? 0), 0);
  const bonus = (stat: string): number => {
    if (stat === 'bonusHealth') return itemHp * (1 + fromItems);
    if (stat === 'abilityHaste') return stats.abilityHaste ?? 0;
    return stats[stat as ItemStatKey] ?? 0;
  };
  const inactive: string[] = [];
  const unvalued: string[] = [];
  const partlyValued: string[] = [];
  const unreadCounts: string[] = [];
  const active: ActiveEffect[] = [];
  for (const { entry, effect, m } of all) {
    const kind = classify(effect, m, cache);
    const c = effect.conditions;
    const label = effectLabel(entry, effect);
    const unmet =
      (c.minStat ?? []).some((t) => bonus(t.stat) < t.value) ||
      (c.requiresAlly === true && ctx.alliesInFight <= 0);
    if (unmet) {
      inactive.push(label);
      continue;
    }
    if (kind === 'unvalued') {
      unvalued.push(label);
      continue;
    }
    if (kind === 'partly') partlyValued.push(label);
    else if (kind === 'counts') unreadCounts.push(label);
    // Effects that need a moment (stacks, being hit, a takedown, being out
    // of combat) are up for part of a fight; one gated on my low health is
    // up more often the more the enemies burst.
    const partial =
      c.stacks === true ||
      c.onDamageTaken === true ||
      c.onTakedown === true ||
      c.outOfCombat === true;
    const uptime =
      c.healthBelow !== undefined
        ? lowHealthUptime(field.burst, config)
        : partial
          ? config.conditionalUptime
          : 1;
    active.push({ effect, m, uptime });
  }
  const level = ctx.levelAhead;
  const add = (key: ItemStatKey, value: number): void => {
    stats[key] = (stats[key] ?? 0) + value;
  };
  // Stats an effect grants count for the share of the fight it is up (a
  // stacking or takedown bonus is not there from the purchase on); a timed
  // stat also for the share of the fight it lasts. The holder gains only its
  // own buffs, never the ally part (D-177: a buff's moveSpeedPct is allies').
  for (const { effect, m, uptime } of active) {
    for (const [key, value] of Object.entries(m.stats ?? {}) as [ItemStatKey, number][]) {
      add(key, value * uptime);
    }
    for (const buff of m.buffs ?? []) {
      if (!holderBuff(buff.to)) continue;
      const up = uptime * buffUptime(buff, effect, config);
      for (const [key, value] of Object.entries(buff.stats) as [ItemStatKey, Scaled][]) {
        add(key, scaledAt(value, level) * up);
      }
    }
  }
  // Conversions last, on the stats above (one pass, in item order).
  for (const { m, uptime } of active) {
    for (const r of m.statRatios ?? []) {
      const bonusHealth = itemHp * (1 + fromItems) + ((stats.hp ?? 0) - itemHp);
      add(r.stat, r.ratio * source(r.of, stats, ctx, bonusHealth) * uptime);
    }
  }
  return {
    stats,
    effects: active,
    status: { inactive, unvalued, partlyValued, unreadCounts },
    itemHealth: itemHp * (1 + fromItems),
    effectHealth: (stats.hp ?? 0) - itemHp,
  };
}
