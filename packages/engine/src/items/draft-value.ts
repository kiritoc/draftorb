/**
 * @draftorb/engine — What an inventory is worth in this game (D-177).
 *
 * Six terms, each a relative gain over the current inventory:
 *
 * - durability: effective health against the weighted enemy damage mix
 *   (health, resistances, own shields and heals with their ratio terms,
 *   temporary health, damage reduction against all, basic or critical
 *   damage and attack-speed slows by the enemies' reliance on basic attacks,
 *   healing and shielding received, lane sustain), at the level expected
 *   over the horizon;
 * - damage: my damage against the weighted enemy resistances, procs included;
 * - allyProtect: shields and heals on allies and damage redirected from an
 *   ally, relative to an ally's effective health, times the allies a
 *   typical fight of this slot reaches;
 * - teamAmp: extra damage the whole team deals (auras, marks, shred), counted
 *   once per team;
 * - counter: anti-heal and anti-shield against what the enemies heal and
 *   shield, spell shields against burst casters;
 * - utility: haste, speed, tenacity against enemy crowd control, mana for
 *   mana users.
 *
 * Which magnitude feeds which term is the registry of `draft-magnitudes.ts`;
 * every effect is valued only when its parsed conditions hold for that
 * inventory (`draft-loadout.ts`). Pure.
 */

import type { Amount, ItemEffect, ItemShop, ItemShopEntry, RatioKey } from '@draftorb/shared';

import type { DraftItemConfig, ValueTerm } from './draft-config.js';
import { VALUE_TERMS } from './draft-config.js';
import { atLevel, type GameContext } from './draft-context.js';
import {
  AUTO_SHARE,
  battlefield,
  neutralField,
  physicalPart,
  type Battlefield,
} from './draft-field.js';
import {
  loadout,
  lowHealthUptime,
  scaledAt,
  type EffectStatus,
  type Stats,
  type ValuationCache,
} from './draft-loadout.js';
import { ratioModelled } from './draft-magnitudes.js';

export type { Battlefield } from './draft-field.js';
export { battlefield, neutralField } from './draft-field.js';
export type { EffectStatus } from './draft-loadout.js';
export {
  MODELLED_MAGNITUDES,
  NOT_MODELLED_MAGNITUDES,
  modelValues,
  notModelledParts,
} from './draft-magnitudes.js';

export type Terms = Readonly<Record<ValueTerm, number>>;

function mitigation(resist: number, penPct: number, penFlat: number): number {
  return 100 / (100 + Math.max(0, resist * (1 - Math.min(100, penPct) / 100) - penFlat));
}

function damagePerFight(
  ctx: GameContext,
  stats: Stats,
  field: Battlefield,
  config: DraftItemConfig,
): number {
  const me = ctx.me;
  const level = ctx.levelAhead;
  const autoShare = AUTO_SHARE[me.class];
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

/** Raw (absolute) term inputs of an inventory, before comparison. */
interface Raw {
  readonly ehp: number;
  readonly damage: number;
  readonly allyProtect: number;
  readonly teamAmp: number;
  readonly counter: number;
  readonly utility: number;
}

/** A heal or shield at my level and stats; a ratio the model does not read adds nothing. */
function amountAt(a: Amount, level: number, stat: (k: RatioKey) => number): number {
  let value = scaledAt(a, level);
  for (const [k, r] of Object.entries(a.ratios ?? {}) as [RatioKey, number][]) {
    if (ratioModelled(k)) value += r * stat(k);
  }
  return value;
}

function raw(
  entries: readonly ItemShopEntry[],
  ctx: GameContext,
  field: Battlefield,
  config: DraftItemConfig,
  cache?: ValuationCache,
): { raw: Raw; status: EffectStatus } {
  const me = ctx.me;
  const level = ctx.levelAhead;
  const out = loadout(entries, ctx, field, config, cache);
  const s = out.stats;
  // Uses per fight of an effect with a cooldown: fight interval / cooldown,
  // clamped to 0.5..2. The 0.5 floor is a fixed prior calibration does not
  // fit (D-177 answer f; phase 4 reports it against no floor).
  const uses = (e: ItemEffect): number =>
    e.cooldown === undefined
      ? 1
      : Math.min(2, Math.max(0.5, config.fightIntervalSeconds / Math.max(e.cooldown, 1)));
  const baseHealth = atLevel(me.hp, level);
  const bonusHealth = out.itemHealth + out.effectHealth;
  const maxHealth = baseHealth + bonusHealth;
  /** The holder's stat a ratio term is a share of (`effectDamage` is set per effect). */
  const stat = (k: RatioKey, effectDamage = 0): number => {
    switch (k) {
      case 'ap':
        return s.ap ?? 0;
      case 'ad':
        return atLevel(me.ad, level) + (s.ad ?? 0);
      case 'bonusAd':
        return s.ad ?? 0;
      case 'baseAd':
        return atLevel(me.ad, level);
      case 'maxHealth':
        return maxHealth;
      case 'bonusHealth':
        return bonusHealth;
      case 'baseHealth':
        return baseHealth;
      case 'missingHealth':
        return maxHealth * config.missingHealthShare;
      case 'bonusArmor':
        return s.armor ?? 0;
      case 'bonusMr':
        return s.mr ?? 0;
      case 'lethality':
        return s.lethality ?? 0;
      case 'effectDamage':
        return effectDamage;
      case 'allyDamageDealt':
        return 0;
    }
  };

  const damage = damagePerFight(ctx, s, field, config);
  let procs = 0;
  let selfAmp = 0;
  let selfHeal = 0;
  let selfShield = 0;
  let shieldPhysical = 0;
  let shieldMagic = 0;
  const received = { healing: 0, shielding: 0, regeneration: 0 };
  let reduction = 1;
  let regen = 0;
  let protect = 0;
  let amp = 0;
  let counter = 0;
  let mobility = 0;
  let slows = 0;
  const allyEhp = field.allyHealth * (1 + field.allyResist / 100);
  const families = new Set<string>();
  let antiHeal: number | undefined;
  let antiShield = false;
  let spellShield = false;
  const reach1 = Math.min(1, ctx.alliesInFight);
  for (const { effect, m, uptime } of out.effects) {
    const k = uptime * uses(effect);
    let effectDamage = 0;
    if (m.damage !== undefined) {
      const d = m.damage;
      let perProc =
        scaledAt(d.flat, level) +
        d.apRatio * (s.ap ?? 0) +
        d.adRatio * (atLevel(me.ad, level) + (s.ad ?? 0)) +
        d.targetMaxHealthRatio * field.health +
        d.healthRatio * (baseHealth + (s.hp ?? 0)) +
        (d.targetCurrentHealthRatio ?? 0) * field.health * config.targetHealthShare;
      for (const [key, r] of Object.entries(d.ratios ?? {}) as [RatioKey, number][]) {
        if (ratioModelled(key)) perProc += r * stat(key);
      }
      effectDamage = perProc * mitigation(physicalPart(me) > 0.5 ? field.armor : field.mr, 0, 0);
      procs += k * effectDamage;
    }
    const of = (key: RatioKey): number => stat(key, effectDamage);
    if (m.selfHeal !== undefined) selfHeal += k * amountAt(m.selfHeal, level, of);
    if (m.selfShield !== undefined) {
      const v = k * amountAt(m.selfShield, level, of);
      // A shield that absorbs one damage type only protects against that share.
      if (m.selfShield.school === 'physical') shieldPhysical += v;
      else if (m.selfShield.school === 'magic') shieldMagic += v;
      else selfShield += v;
    }
    if (m.received !== undefined) {
      received.healing += (m.received.healing ?? 0) * uptime;
      received.shielding += (m.received.shielding ?? 0) * uptime;
      received.regeneration += (m.received.regeneration ?? 0) * uptime;
    }
    if (m.damageReduction !== undefined) reduction *= 1 - m.damageReduction * uptime;
    // Basic-attack defences count for the share of enemy damage from basic
    // attacks (critical strikes for the critical one).
    if (m.basicDamageReduction !== undefined) {
      reduction *= 1 - m.basicDamageReduction * field.autoReliance * uptime;
    }
    if (m.critDamageReduction !== undefined) {
      reduction *= 1 - m.critDamageReduction * field.critShare * uptime;
    }
    if (m.attackSpeedSlow !== undefined && !field.alliesBring.has('attackSpeedSlow')) {
      if (!families.has('attackSpeedSlow')) {
        families.add('attackSpeedSlow');
        reduction *= 1 - m.attackSpeedSlow * field.autoReliance * uptime;
      }
    }
    if (m.regenMaxHealthPerSecond !== undefined) {
      // Out-of-combat regeneration: health back between fights (about 10 s
      // of it), worth most in lane and half as much once fights are grouped.
      regen += m.regenMaxHealthPerSecond * maxHealth * 10 * (0.5 + 0.5 * ctx.laneFocus);
    }
    const reach = effect.conditions.area === true ? ctx.alliesInFight : reach1;
    const boost = 1 + (s.healShieldPower ?? 0) / 100;
    if (m.allyShield !== undefined) {
      protect += k * reach * boost * amountAt(m.allyShield, level, of);
    }
    if (m.allyHeal !== undefined) protect += k * reach * boost * amountAt(m.allyHeal, level, of);
    if (m.redirect !== undefined) {
      // The ally takes `value` less damage: its effective health grows by
      // value / (1 - value); I take that damage instead (a cost to mine).
      const v = Math.min(0.9, m.redirect.value);
      const up =
        uptime *
        (m.redirect.healthAbove !== undefined ? 1 - lowHealthUptime(field.burst, config) : 1);
      protect += allyEhp * (v / (1 - v)) * up * reach1;
      reduction *= 1 + v * up * reach1;
    }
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
        if (!field.alliesBring.has(family) && !families.has(family)) {
          families.add(family);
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
      if (field.alliesBring.has(family) || families.has(family)) return;
      families.add(family);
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
    if (effect.kinds.includes('antiHeal') || m.antiHeal !== undefined) {
      antiHeal = Math.max(antiHeal ?? 0, m.antiHeal ?? config.grievousWounds);
    }
    if (effect.kinds.includes('antiShield')) antiShield = true;
    if (effect.kinds.includes('spellShield')) spellShield = true;
    if (m.moveSpeed !== undefined) mobility += m.moveSpeed * uptime;
    if (m.slow !== undefined) slows += m.slow * uptime * uses(effect);
  }
  // Anti-heal and spell shields have kinds but rarely numbers: the stated
  // strength or the game constant (Grievous Wounds) and a fixed share stand
  // in, once each.
  if (antiHeal !== undefined) counter += antiHeal * field.healing;
  if (antiShield) counter += 0.5 * field.shields;
  if (spellShield) counter += 0.3 * field.burst * (1 - field.physicalShare);

  // Durability: effective health against the weighted mix, with sustain.
  // Healing and shielding received scale my own heals and shields and the
  // support my team gives me (counted only through that scaling).
  const kit = config.supportKit.base + config.supportKit.perLevel * level;
  const laneRegen =
    (((s.hpRegenPct ?? 0) / 100) * (7 + 0.6 * level) + (s.hpRegenFlat ?? 0)) * 6 * ctx.laneFocus;
  const lifeSteal = (((s.lifeSteal ?? 0) + (s.omnivamp ?? 0)) / 100) * (damage + procs);
  const health =
    maxHealth +
    selfShield * (1 + received.shielding) +
    (selfHeal + lifeSteal) * (1 + received.healing) +
    (regen + laneRegen) * (1 + received.regeneration) +
    received.healing * field.allyHealing * kit +
    received.shielding * field.allyShielding * kit;
  const shieldsFor = (school: number): number => school * (1 + received.shielding);
  const physical =
    (health + shieldsFor(shieldPhysical)) * (1 + (atLevel(me.armor, level) + (s.armor ?? 0)) / 100);
  const magic =
    (health + shieldsFor(shieldMagic)) * (1 + (atLevel(me.mr, level) + (s.mr ?? 0)) / 100);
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
  if (me.class === 'enchanter') protect += kit * reach1 * ((s.healShieldPower ?? 0) / 100);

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

export function valuer(
  ctx: GameContext,
  shop: ItemShop,
  current: readonly number[],
  config: DraftItemConfig,
  neutral = false,
  /** Replaces signals of the real field (tests change one signal alone). */
  fieldOverride?: Partial<Battlefield>,
  /** The real field when the caller already built it (once per decision). */
  built?: Battlefield,
): Valuer {
  const real = { ...(built ?? battlefield(ctx, shop)), ...fieldOverride };
  const field = neutral ? neutralField(real, config) : real;
  const entriesOf = (inventory: readonly number[]): ItemShopEntry[] =>
    inventory.flatMap((id) => shop.items[String(id)] ?? []);
  const valuations: ValuationCache = new Map();
  const base = raw(entriesOf(current), ctx, field, config, valuations).raw;
  const cache = new Map<string, { raw: Raw; status: EffectStatus }>();
  const evaluate = (inventory: readonly number[]): { raw: Raw; status: EffectStatus } => {
    const key = [...inventory].sort((a, b) => a - b).join(',');
    let hit = cache.get(key);
    if (hit === undefined) {
      hit = raw(entriesOf(inventory), ctx, field, config, valuations);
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
