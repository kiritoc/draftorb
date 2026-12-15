/**
 * @draftorb/engine — What an inventory is worth in this game (D-177).
 *
 * Six terms, each a relative gain over the current inventory:
 *
 * - durability: effective health against the weighted enemy damage mix
 *   (health, resistances, own shields, heals and damage reduction, lane
 *   sustain), at the level expected over the horizon;
 * - damage: my damage against the weighted enemy resistances, procs included;
 * - allyProtect: shields and heals on allies, relative to an ally's
 *   effective health, times the allies a typical fight of this slot reaches;
 * - teamAmp: extra damage the whole team deals (auras, marks, shred), counted
 *   once per team;
 * - counter: anti-heal and anti-shield against what the enemies heal and
 *   shield, spell shields against burst casters;
 * - utility: haste, speed, tenacity against enemy crowd control, mana for
 *   mana users.
 *
 * Every effect is valued only when its parsed conditions hold for that
 * inventory (stat thresholds, an ally in reach); uniqueness by effect name.
 * Effects with no magnitude this model reads (`modelValues`) add nothing and
 * are reported, so the UI never presents them as valued. Pure.
 */

import type {
  ChampionProfile,
  EffectMagnitudes,
  ItemEffect,
  ItemShop,
  ItemShopEntry,
  ItemStatKey,
  Scaled,
} from '@draftorb/shared';

import type { DraftItemConfig, ValueTerm } from './draft-config.js';
import { VALUE_TERMS } from './draft-config.js';
import { atLevel, type Fighter, type GameContext } from './draft-context.js';

type Stats = Partial<Record<ItemStatKey, number>>;
export type Terms = Readonly<Record<ValueTerm, number>>;

/** The enemy team as one weighted opponent. */
export interface Battlefield {
  readonly physicalShare: number;
  readonly armor: number;
  readonly mr: number;
  readonly health: number;
  /** 0..1: how much the enemies heal (life steal, heal effects, healers). */
  readonly healing: number;
  /** 0..1: how much the enemies shield. */
  readonly shields: number;
  /** 0..1: weight of burst casters (assassins and mages). */
  readonly burst: number;
  /** 0..1: enemy crowd control. */
  readonly crowdControl: number;
  /** Share of my team's damage that is physical. */
  readonly alliesPhysical: number;
  /** Ally health and resistances (for ally shields and heals). */
  readonly allyHealth: number;
  readonly allyResist: number;
  /** Team effects allies already bring, by family. */
  readonly alliesBring: ReadonlySet<string>;
}

const scaledAt = (s: Scaled, level: number): number =>
  s.by === 'none' ? s.max : s.min + ((s.max - s.min) * (Math.min(18, Math.max(1, level)) - 1)) / 17;

function physicalPart(p: ChampionProfile): number {
  return p.damage === 'AD' ? 1 : p.damage === 'AP' ? 0 : 0.5;
}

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

/**
 * The effect holds a magnitude this model puts a value on. Shop schema v3
 * also stores magnitudes the model does not use yet (ratio terms of heals
 * and shields, buffs, stat conversions, received healing, redirects,
 * attack-speed slows, basic and critical reduction): an effect with only
 * those adds nothing and is reported as not valued, not valued at 0.
 */
export function modelValues(m: EffectMagnitudes): boolean {
  const amount = (a: Scaled | undefined): boolean => a !== undefined && a.max > 0;
  const d = m.damage;
  return (
    amount(m.selfShield) ||
    amount(m.selfHeal) ||
    amount(m.allyShield) ||
    amount(m.allyHeal) ||
    (d !== undefined &&
      (d.flat.max > 0 ||
        d.apRatio > 0 ||
        d.adRatio > 0 ||
        d.targetMaxHealthRatio > 0 ||
        d.healthRatio > 0)) ||
    m.damageReduction !== undefined ||
    m.damageTaken !== undefined ||
    m.armorShred !== undefined ||
    m.magicShred !== undefined ||
    m.magicShredFlat !== undefined ||
    m.bonusHealthFromItems !== undefined ||
    m.regenMaxHealthPerSecond !== undefined ||
    m.moveSpeed !== undefined ||
    m.slow !== undefined ||
    Object.keys(m.stats ?? {}).length > 0
  );
}

const teamEffects = (e: EffectMagnitudes): string[] => [
  ...(e.damageTaken?.team === true ? [`taken:${e.damageTaken.school}`] : []),
  ...(e.armorShred !== undefined ? ['armorShred'] : []),
  ...(e.magicShred !== undefined || e.magicShredFlat !== undefined ? ['magicShred'] : []),
];

export function battlefield(ctx: GameContext, shop: ItemShop): Battlefield {
  const enemies = ctx.enemies;
  const weighted = (of: (e: Fighter) => number, fallback: number): number =>
    enemies.length === 0 ? fallback : enemies.reduce((s, e) => s + of(e) * e.weight, 0);
  const entries = (f: Fighter): ItemShopEntry[] =>
    f.items.flatMap((id) => shop.items[String(id)] ?? []);
  const statOf = (f: Fighter, key: ItemStatKey): number =>
    entries(f).reduce((s, e) => s + (e.stats[key] ?? 0), 0);
  const has = (f: Fighter, test: (m: EffectMagnitudes, e: ItemEffect) => boolean): boolean =>
    entries(f).some((entry) => entry.effects.some((e) => test(e.magnitudes, e)));
  const allies = ctx.allies;
  const allyWeight = allies.reduce((s, a) => s + a.weight, 0) || 1;
  const alliesBring = new Set(
    allies.flatMap((a) =>
      entries(a).flatMap((entry) => entry.effects.flatMap((e) => teamEffects(e.magnitudes))),
    ),
  );
  return {
    physicalShare: weighted((e) => physicalPart(e.profile), 0.5),
    armor: weighted((e) => atLevel(e.profile.armor, e.level) + statOf(e, 'armor'), 60),
    mr: weighted((e) => atLevel(e.profile.mr, e.level) + statOf(e, 'mr'), 40),
    health: weighted((e) => atLevel(e.profile.hp, e.level) + statOf(e, 'hp'), 1500),
    healing: weighted(
      (e) =>
        Math.min(
          1,
          (statOf(e, 'lifeSteal') + statOf(e, 'omnivamp')) / 15 +
            (has(e, (m) => m.selfHeal !== undefined || m.allyHeal !== undefined) ? 0.5 : 0) +
            (e.profile.class === 'enchanter' ? 0.5 : 0),
        ),
      0,
    ),
    shields: weighted(
      (e) =>
        Math.min(
          1,
          (has(e, (m) => m.selfShield !== undefined || m.allyShield !== undefined) ? 0.5 : 0) +
            (e.profile.class === 'enchanter' ? 0.5 : 0),
        ),
      0,
    ),
    burst: weighted(
      (e) => (e.profile.class === 'assassin' || e.profile.class === 'mage' ? 1 : 0),
      0,
    ),
    crowdControl: weighted((e) => (e.profile.class === 'tank' ? 1 : 0.4), 0),
    alliesPhysical:
      allies.length === 0
        ? physicalPart(ctx.me)
        : allies.reduce((s, a) => s + physicalPart(a.profile) * a.weight, 0) / allyWeight,
    allyHealth:
      allies.length === 0
        ? 1500
        : allies.reduce((s, a) => s + atLevel(a.profile.hp, a.level) * a.weight, 0) / allyWeight,
    allyResist: 40 + 3 * ctx.levelAhead,
    alliesBring,
  };
}

function mitigation(resist: number, penPct: number, penFlat: number): number {
  return 100 / (100 + Math.max(0, resist * (1 - Math.min(100, penPct) / 100) - penFlat));
}

/** Effect reasons: which effects counted, which did not and why. */
export interface EffectStatus {
  readonly inactive: readonly string[];
  readonly unvalued: readonly string[];
}

interface Loadout {
  readonly stats: Stats;
  readonly effects: readonly { effect: ItemEffect; m: EffectMagnitudes; uptime: number }[];
  readonly status: EffectStatus;
  readonly itemHealth: number;
}

function effectLabel(entry: ItemShopEntry, effect: ItemEffect): string {
  return effect.name ?? `${entry.name} (${effect.active ? 'active' : 'passive'})`;
}

/** Stats and active effects of an inventory; conditions checked against it. */
function loadout(
  entries: readonly ItemShopEntry[],
  ctx: GameContext,
  config: DraftItemConfig,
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
  const itemHealth = stats.hp ?? 0;
  const fromItems = all.reduce((s, x) => s + (x.m.bonusHealthFromItems ?? 0), 0);
  const bonus = (stat: string): number => {
    if (stat === 'bonusHealth') return itemHealth * (1 + fromItems);
    if (stat === 'abilityHaste') return stats.abilityHaste ?? 0;
    return stats[stat as ItemStatKey] ?? 0;
  };
  const inactive: string[] = [];
  const unvalued: string[] = [];
  const active: { effect: ItemEffect; m: EffectMagnitudes; uptime: number }[] = [];
  for (const { entry, effect, m } of all) {
    const c = effect.conditions;
    const unmet =
      (c.minStat ?? []).some((t) => bonus(t.stat) < t.value) ||
      (c.requiresAlly === true && ctx.alliesInFight <= 0);
    if (unmet) {
      inactive.push(effectLabel(entry, effect));
      continue;
    }
    // Counters carry a kind but rarely a number: the engine values them with
    // a game constant or a fixed share (see `raw`), so they count as valued.
    const counter = effect.kinds.some(
      (k) => k === 'antiHeal' || k === 'antiShield' || k === 'spellShield',
    );
    if (!modelValues(m) && !counter) {
      unvalued.push(effectLabel(entry, effect));
      continue;
    }
    // Effects that need a moment (low health, stacks, being hit, a takedown,
    // being out of combat) are up for part of a fight only.
    const partial =
      c.healthBelow !== undefined ||
      c.stacks === true ||
      c.onDamageTaken === true ||
      c.onTakedown === true ||
      c.outOfCombat === true;
    active.push({ effect, m, uptime: partial ? config.conditionalUptime : 1 });
  }
  // Stats an effect grants count for the share of the fight it is up (a
  // stacking or takedown bonus is not there from the purchase on).
  for (const { m, uptime } of active) {
    for (const [key, value] of Object.entries(m.stats ?? {}) as [ItemStatKey, number][]) {
      stats[key] = (stats[key] ?? 0) + value * uptime;
    }
  }
  return {
    stats,
    effects: active,
    status: { inactive, unvalued },
    itemHealth: itemHealth * (1 + fromItems),
  };
}

function damagePerFight(
  me: ChampionProfile,
  level: number,
  stats: Stats,
  field: Battlefield,
  autoShare: number,
  config: DraftItemConfig,
): number {
  const haste = 1 + (stats.abilityHaste ?? 0) / 100;
  const physical = (): number => {
    const ad = atLevel(me.ad, level) + (stats.ad ?? 0);
    const crit = Math.min(100, stats.crit ?? 0) / 100;
    const critDamage = 0.75 + (stats.critDamage ?? 0) / 100;
    const attacks = me.attackSpeed * (1 + (stats.attackSpeed ?? 0) / 100);
    const autos = ad * attacks * (1 + crit * critDamage);
    const output = autoShare * autos + (1 - autoShare) * ad * haste;
    return output * mitigation(field.armor, stats.armorPenPct ?? 0, stats.lethality ?? 0);
  };
  const magic = (): number =>
    (config.baseAbilityPower + (stats.ap ?? 0)) *
    haste *
    mitigation(field.mr, stats.magicPenPct ?? 0, stats.magicPenFlat ?? 0);
  const perSecond =
    me.damage === 'AD' ? physical() : me.damage === 'AP' ? magic() : (physical() + magic()) / 2;
  return perSecond * config.fightSeconds;
}

const AUTO_SHARE: Readonly<Record<ChampionProfile['class'], number>> = {
  tank: 0.3,
  fighter: 0.6,
  assassin: 0.25,
  mage: 0,
  marksman: 1,
  enchanter: 0.1,
};

/** Raw (absolute) term inputs of an inventory, before comparison. */
interface Raw {
  readonly ehp: number;
  readonly damage: number;
  readonly allyProtect: number;
  readonly teamAmp: number;
  readonly counter: number;
  readonly utility: number;
}

function raw(
  entries: readonly ItemShopEntry[],
  ctx: GameContext,
  field: Battlefield,
  config: DraftItemConfig,
): { raw: Raw; status: EffectStatus } {
  const me = ctx.me;
  const level = ctx.levelAhead;
  const out = loadout(entries, ctx, config);
  const s = out.stats;
  const uses = (e: ItemEffect): number =>
    e.cooldown === undefined ? 1 : Math.min(2, Math.max(0.5, 30 / Math.max(e.cooldown, 1)));

  const damage = damagePerFight(me, level, s, field, AUTO_SHARE[me.class], config);
  let procs = 0;
  let selfAmp = 0;
  let selfHeal = 0;
  let selfShield = 0;
  let reduction = 1;
  let regen = 0;
  let protect = 0;
  let amp = 0;
  let counter = 0;
  let mobility = 0;
  let slows = 0;
  const allyEhp = field.allyHealth * (1 + field.allyResist / 100);
  const ampFamilies = new Set<string>();
  let antiHeal = false;
  let antiShield = false;
  let spellShield = false;
  for (const { effect, m, uptime } of out.effects) {
    const k = uptime * uses(effect);
    if (m.damage !== undefined) {
      const d = m.damage;
      const health = atLevel(me.hp, level) + (s.hp ?? 0);
      procs +=
        k *
        (scaledAt(d.flat, level) +
          d.apRatio * (s.ap ?? 0) +
          d.adRatio * (atLevel(me.ad, level) + (s.ad ?? 0)) +
          d.targetMaxHealthRatio * field.health +
          d.healthRatio * health) *
        mitigation(physicalPart(me) > 0.5 ? field.armor : field.mr, 0, 0);
    }
    if (m.selfHeal !== undefined) selfHeal += k * scaledAt(m.selfHeal, level);
    if (m.selfShield !== undefined) selfShield += k * scaledAt(m.selfShield, level);
    if (m.damageReduction !== undefined) reduction *= 1 - m.damageReduction * uptime;
    if (m.regenMaxHealthPerSecond !== undefined) {
      // Out-of-combat regeneration: health back between fights (about 10 s
      // of it), worth most in lane and half as much once fights are grouped.
      regen +=
        m.regenMaxHealthPerSecond *
        (atLevel(me.hp, level) + (s.hp ?? 0)) *
        10 *
        (0.5 + 0.5 * ctx.laneFocus);
    }
    const reach =
      effect.conditions.area === true ? ctx.alliesInFight : Math.min(1, ctx.alliesInFight);
    const boost = 1 + (s.healShieldPower ?? 0) / 100;
    if (m.allyShield !== undefined) protect += k * reach * boost * scaledAt(m.allyShield, level);
    if (m.allyHeal !== undefined) protect += k * reach * boost * scaledAt(m.allyHeal, level);
    if (m.damageTaken !== undefined) {
      const share =
        m.damageTaken.school === 'all'
          ? 1
          : m.damageTaken.school === 'physical'
            ? m.damageTaken.team
              ? field.alliesPhysical
              : physicalPart(me)
            : 1 - (m.damageTaken.team ? field.alliesPhysical : physicalPart(me));
      if (m.damageTaken.team) {
        const family = `taken:${m.damageTaken.school}`;
        if (!field.alliesBring.has(family) && !ampFamilies.has(family)) {
          ampFamilies.add(family);
          amp += m.damageTaken.value * share * uptime;
        }
      } else selfAmp += m.damageTaken.value * share * uptime;
    }
    const shred = (
      family: string,
      resist: number,
      pct: number,
      flatValue: number,
      share: number,
    ): void => {
      if (field.alliesBring.has(family) || ampFamilies.has(family)) return;
      ampFamilies.add(family);
      amp +=
        (mitigation(resist, pct * 100, flatValue) / mitigation(resist, 0, 0) - 1) * share * uptime;
    };
    if (m.armorShred !== undefined)
      shred('armorShred', field.armor, m.armorShred, 0, field.alliesPhysical);
    if (m.magicShred !== undefined || m.magicShredFlat !== undefined) {
      shred(
        'magicShred',
        field.mr,
        m.magicShred ?? 0,
        m.magicShredFlat ?? 0,
        1 - field.alliesPhysical,
      );
    }
    if (effect.kinds.includes('antiHeal')) antiHeal = true;
    if (effect.kinds.includes('antiShield')) antiShield = true;
    if (effect.kinds.includes('spellShield')) spellShield = true;
    if (m.moveSpeed !== undefined) mobility += m.moveSpeed * uptime;
    if (m.slow !== undefined) slows += m.slow * uptime * uses(effect);
  }
  // Anti-heal and spell shields have kinds but rarely numbers: the game
  // constant (Grievous Wounds) and a fixed share stand in, once each.
  if (antiHeal) counter += config.grievousWounds * field.healing;
  if (antiShield) counter += 0.5 * field.shields;
  if (spellShield) counter += 0.3 * field.burst * (1 - field.physicalShare);

  // Durability: effective health against the weighted mix, with sustain.
  const health =
    atLevel(me.hp, level) +
    (s.hp ?? 0) +
    (out.itemHealth - (s.hp ?? 0)) +
    selfShield +
    selfHeal +
    regen +
    (((s.hpRegenPct ?? 0) / 100) * (7 + 0.6 * level) + (s.hpRegenFlat ?? 0)) * 6 * ctx.laneFocus +
    (((s.lifeSteal ?? 0) + (s.omnivamp ?? 0)) / 100) * (damage + procs);
  const physical = health * (1 + (atLevel(me.armor, level) + (s.armor ?? 0)) / 100);
  const magic = health * (1 + (atLevel(me.mr, level) + (s.mr ?? 0)) / 100);
  const p = field.physicalShare;
  const ehp = 1 / (p / physical + (1 - p) / magic) / Math.max(reduction, 0.2);

  // Utility: haste, speed, tenacity against crowd control, mana for mana users.
  const mana =
    me.resource === 'mana'
      ? Math.min(1, ((s.mana ?? 0) + atLevel(me.mana, level)) / 1500) * 0.3 +
        ((s.manaRegenPct ?? 0) / 100) * 0.15
      : 0;
  const utility =
    (s.abilityHaste ?? 0) / 100 +
    (s.ultimateHaste ?? 0) / 300 +
    (s.moveSpeedFlat ?? 0) / 400 +
    (s.moveSpeedPct ?? 0) / 100 +
    mobility / 2 +
    ((s.tenacity ?? 0) / 100 + (s.slowResist ?? 0) / 200) * field.crowdControl +
    slows / 4 +
    mana;
  // Heal and shield power multiplies what an enchanter's own kit gives allies.
  const kit = me.class === 'enchanter' ? (100 + 25 * level) * Math.min(1, ctx.alliesInFight) : 0;
  protect += kit * ((s.healShieldPower ?? 0) / 100);

  return {
    raw: {
      ehp,
      damage: damage * (1 + selfAmp) + procs,
      allyProtect: protect / allyEhp,
      teamAmp: amp,
      counter,
      utility,
    },
    status: out.status,
  };
}

export interface Valuer {
  /** Term gains of an inventory over the current one. */
  readonly terms: (inventory: readonly number[]) => Terms;
  readonly status: (inventory: readonly number[]) => EffectStatus;
}

/**
 * The same game against an average enemy team: what this inventory is worth
 * to this champion at this slot regardless of the matchup. The difference
 * with the real field is the matchup's own contribution (D-177). The averages
 * are priors: a mixed team that heals, shields and controls a little.
 */
export function neutralField(field: Battlefield): Battlefield {
  return {
    ...field,
    physicalShare: 0.55,
    healing: 0.3,
    shields: 0.2,
    burst: 0.35,
    crowdControl: 0.55,
    alliesPhysical: 0.55,
    alliesBring: new Set(),
  };
}

export function valuer(
  ctx: GameContext,
  shop: ItemShop,
  current: readonly number[],
  config: DraftItemConfig,
  neutral = false,
): Valuer {
  const real = battlefield(ctx, shop);
  const field = neutral ? neutralField(real) : real;
  const entriesOf = (inventory: readonly number[]): ItemShopEntry[] =>
    inventory.flatMap((id) => shop.items[String(id)] ?? []);
  const base = raw(entriesOf(current), ctx, field, config).raw;
  const cache = new Map<string, { raw: Raw; status: EffectStatus }>();
  const evaluate = (inventory: readonly number[]): { raw: Raw; status: EffectStatus } => {
    const key = [...inventory].sort((a, b) => a - b).join(',');
    let hit = cache.get(key);
    if (hit === undefined) {
      hit = raw(entriesOf(inventory), ctx, field, config);
      cache.set(key, hit);
    }
    return hit;
  };
  return {
    terms: (inventory) => {
      const r = evaluate(inventory).raw;
      const terms: Record<ValueTerm, number> = {
        durability: r.ehp / base.ehp - 1,
        damage: r.damage / Math.max(base.damage, 1) - 1,
        allyProtect: r.allyProtect - base.allyProtect,
        teamAmp: r.teamAmp - base.teamAmp,
        counter: r.counter - base.counter,
        utility: r.utility - base.utility,
      };
      return terms;
    },
    status: (inventory) => evaluate(inventory).status,
  };
}

export const termVector = (t: Terms): number[] => VALUE_TERMS.map((k) => t[k]);
