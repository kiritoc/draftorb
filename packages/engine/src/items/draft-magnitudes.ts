/**
 * @draftorb/engine — What the draft value model reads of an item effect
 * (D-177 phase 2): one source of truth. Every magnitude path of shop schema
 * v3 is either modelled, with the value terms it feeds, or listed as not
 * modelled with the reason. `modelValues` (is an effect worth anything to
 * the model) and `notModelledParts` (what of it is left out) derive from
 * this registry, and a test fails when a schema path is in neither list or
 * in both (`test/draft-magnitudes.test.ts`). Pure.
 */

import type { Amount, EffectMagnitudes, RatioKey } from '@draftorb/shared';

import { VALUE_TERMS, type ValueTerm } from './draft-config.js';

const ALL: readonly ValueTerm[] = VALUE_TERMS;
// Stats feed every stat-based term and can unlock a stat-gated effect of any kind.
const STATS = ALL;
const AMOUNT: readonly ValueTerm[] = ['durability', 'allyProtect'];
const DAMAGE: readonly ValueTerm[] = ['damage', 'durability'];
const RATIO: readonly ValueTerm[] = ['durability', 'allyProtect', 'damage'];
const DURABILITY: readonly ValueTerm[] = ['durability'];
const AMP: readonly ValueTerm[] = ['damage', 'teamAmp'];
const REDIRECT: readonly ValueTerm[] = ['allyProtect', 'durability'];

const each = (prefix: string, keys: readonly string[], terms: readonly ValueTerm[]) =>
  Object.fromEntries(keys.map((k) => [`${prefix}.${k}`, terms]));

/** Not modelled, with the reason (one line each). */
export const NOT_MODELLED_MAGNITUDES: Readonly<Record<string, string>> = {
  'ratio.allyDamageDealt':
    'a heal from the damage the tethered ally deals: the model has no damage estimate per ally',
  'buffTo.allies':
    'stats an effect grants allies (the ally part of a buff): no term values allies stats',
};

/** Modelled paths and the value terms each feeds. */
export const MODELLED_MAGNITUDES: Readonly<Record<string, readonly ValueTerm[]>> = {
  allyShield: ['allyProtect'],
  allyHeal: ['allyProtect'],
  selfShield: DURABILITY,
  selfHeal: DURABILITY,
  damageReduction: DURABILITY,
  basicDamageReduction: DURABILITY,
  critDamageReduction: DURABILITY,
  received: DURABILITY,
  redirect: REDIRECT,
  attackSpeedSlow: DURABILITY,
  damageTaken: AMP,
  armorShred: ['teamAmp'],
  magicShred: ['teamAmp'],
  magicShredFlat: ['teamAmp'],
  antiHeal: ['counter'],
  damage: DAMAGE,
  bonusHealthFromItems: STATS,
  regenMaxHealthPerSecond: DURABILITY,
  moveSpeed: ['utility'],
  slow: ['utility'],
  stats: STATS,
  buffs: STATS,
  statRatios: STATS,
  ...each('amount', ['min', 'max', 'by', 'ratios', 'school'], AMOUNT),
  ...each(
    'ratio',
    [
      'ap',
      'ad',
      'bonusAd',
      'baseAd',
      'maxHealth',
      'bonusHealth',
      'baseHealth',
      'missingHealth',
      'bonusArmor',
      'bonusMr',
      'lethality',
      'effectDamage',
    ],
    RATIO,
  ),
  ...each(
    'damage',
    [
      'flat',
      'apRatio',
      'adRatio',
      'targetMaxHealthRatio',
      'healthRatio',
      'targetCurrentHealthRatio',
      'ratios',
    ],
    DAMAGE,
  ),
  ...each('received', ['healing', 'shielding', 'regeneration'], DURABILITY),
  ...each('redirect', ['value', 'healthAbove'], REDIRECT),
  ...each('damageTaken', ['value', 'school', 'team'], AMP),
  ...each('buff', ['stats', 'seconds', 'untilCombatEnd', 'to'], STATS),
  ...each('buffTo', ['self', 'selfAndAllies'], STATS),
  ...each('statRatio', ['stat', 'ratio', 'of'], STATS),
  ...each(
    'statSource',
    [
      'ap',
      'bonusAd',
      'baseAd',
      'bonusHealth',
      'bonusMana',
      'maxMana',
      'bonusArmor',
      'bonusMr',
      'manaRegenPct',
    ],
    STATS,
  ),
  ...each(
    'stat',
    [
      'ad',
      'ap',
      'hp',
      'armor',
      'mr',
      'abilityHaste',
      'lethality',
      'armorPenPct',
      'magicPenFlat',
      'magicPenPct',
      'attackSpeed',
      'crit',
      'critDamage',
      'mana',
      'moveSpeedFlat',
      'moveSpeedPct',
      'healShieldPower',
      'lifeSteal',
      'omnivamp',
      'tenacity',
      'hpRegenPct',
      'manaRegenPct',
      'hpRegenFlat',
      'ultimateHaste',
      'slowResist',
    ],
    STATS,
  ),
};

/** The model reads this ratio term (it is not on the not-modelled list). */
export const ratioModelled = (key: string): boolean =>
  MODELLED_MAGNITUDES[`ratio.${key}`] !== undefined;

const ratioEntries = (ratios: Partial<Record<RatioKey, number>> | undefined) =>
  Object.entries(ratios ?? {}) as [RatioKey, number][];

/** A heal or shield the model can put a number on: a flat part or a modelled ratio. */
export function amountValued(a: Amount | undefined): boolean {
  return (
    a !== undefined &&
    (a.max > 0 || ratioEntries(a.ratios).some(([k, v]) => v !== 0 && ratioModelled(k)))
  );
}

function damageValued(d: NonNullable<EffectMagnitudes['damage']>): boolean {
  return (
    d.flat.max > 0 ||
    d.apRatio !== 0 ||
    d.adRatio !== 0 ||
    d.targetMaxHealthRatio !== 0 ||
    d.healthRatio !== 0 ||
    (d.targetCurrentHealthRatio ?? 0) !== 0 ||
    ratioEntries(d.ratios).some(([k, v]) => v !== 0 && ratioModelled(k))
  );
}

/** A buff the holder gains (`self` or the holder part of `selfAndAllies`). */
export const holderBuff = (to: string): boolean =>
  MODELLED_MAGNITUDES[`buffTo.${to}`] !== undefined;

/** Whether a present top-level magnitude gives the model something to value. */
function valued(key: keyof EffectMagnitudes, m: EffectMagnitudes): boolean {
  if (MODELLED_MAGNITUDES[key] === undefined) return false;
  switch (key) {
    case 'selfShield':
    case 'selfHeal':
    case 'allyShield':
    case 'allyHeal':
      return amountValued(m[key]);
    case 'damage':
      return m.damage !== undefined && damageValued(m.damage);
    case 'buffs':
      return (m.buffs ?? []).some((b) => holderBuff(b.to) && Object.keys(b.stats).length > 0);
    case 'stats':
      return Object.keys(m.stats ?? {}).length > 0;
    case 'statRatios':
      return (m.statRatios ?? []).length > 0;
    case 'received':
      return Object.values(m.received ?? {}).some((v) => v !== undefined && v !== 0);
    default:
      return m[key] !== undefined;
  }
}

/**
 * The effect holds a magnitude this model puts a value on. An effect with
 * only not-modelled parts adds nothing and is reported as not valued, never
 * valued at 0.
 */
export function modelValues(m: EffectMagnitudes): boolean {
  return (Object.keys(m) as (keyof EffectMagnitudes)[]).some((key) => valued(key, m));
}

/** Registry paths of the not-modelled parts this effect holds (e.g. `buffTo.allies`). */
export function notModelledParts(m: EffectMagnitudes): string[] {
  const out = new Set<string>();
  const ratios = [m.selfShield, m.selfHeal, m.allyShield, m.allyHeal].flatMap((a) =>
    ratioEntries(a?.ratios),
  );
  for (const [k, v] of [...ratios, ...ratioEntries(m.damage?.ratios)]) {
    const path = `ratio.${k}`;
    if (v !== 0 && NOT_MODELLED_MAGNITUDES[path] !== undefined) out.add(path);
  }
  for (const b of m.buffs ?? []) {
    if ((b.to === 'allies' || b.to === 'selfAndAllies') && Object.keys(b.stats).length > 0) {
      out.add('buffTo.allies');
    }
  }
  return [...out];
}
