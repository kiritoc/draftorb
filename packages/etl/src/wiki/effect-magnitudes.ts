/**
 * Numbers the item model can compute with, read from one rendered effect
 * text (melee or ranged). Precision over recall: a value whose meaning is
 * not certain from the phrasing is left out.
 */

import type { EffectMagnitudes, Scaled } from '@draftorb/shared';

import { NUM, healsSelf, protectsAlly, sentencesOf, shieldsSelf } from './effect-patterns';
import { dealsDamage } from './effect-traits';
import { readStats } from './effect-stats';
import type { Rendered } from './wiki-markup';

type Damage = NonNullable<EffectMagnitudes['damage']>;

const NONE = (value: number): Scaled => ({ min: value, max: value, by: 'none' });
const fraction = (percent: string | undefined): number | undefined =>
  percent === undefined ? undefined : Math.round((Number(percent) / 100) * 1e6) / 1e6;

class Reader {
  constructor(private readonly tables: Rendered['tables']) {}

  /** A number or a level table; undefined for a table keyed by something else. */
  scaled(token: string | undefined): Scaled | undefined {
    if (token === undefined) return undefined;
    const table = /^⟦(\d+)⟧$/.exec(token);
    if (table === null) return NONE(Number(token));
    return this.tables[Number(table[1])];
  }
}

/** A table keyed by "the target's level" is my level when I am the target. */
function forSelf(value: Scaled): Scaled {
  return value.by === 'targetLevel' ? { ...value, by: 'level' } : value;
}

// Only the flat part of an amount is kept: "absorbs 100 to 200 (+ 8% bonus
// health)" reads 100 to 200, the bonus-health ratio is dropped.
const SHIELD_AMOUNT = new RegExp(
  String.raw`\bshield\b(?: that absorbs| for)(?: up to)? ${NUM}(?!\d|\.\d|%)(?! seconds?\b)`,
);
const HEAL_AMOUNT = new RegExp(
  String.raw`\bheal(?:s|ed|ing)?\b[^.]{0,40}?\bfor ${NUM}(?!\d|\.\d|%)(?! (?:every|per|seconds?)\b)`,
);

function readProtection(sentences: readonly string[], reader: Reader, out: EffectMagnitudes): void {
  for (const sentence of sentences) {
    const ally = protectsAlly(sentence);
    const shield = reader.scaled(SHIELD_AMOUNT.exec(sentence)?.[1]);
    if (shield !== undefined) {
      if (shieldsSelf(sentence)) out.selfShield ??= forSelf(shield);
      if (ally) out.allyShield ??= shield;
    }
    const heal = reader.scaled(HEAL_AMOUNT.exec(sentence)?.[1]);
    if (heal !== undefined) {
      if (healsSelf(sentence)) out.selfHeal ??= forSelf(heal);
      if (ally) out.allyHeal ??= heal;
    }
  }
}

function readDamageTaken(sentence: string): EffectMagnitudes['damageTaken'] {
  const team = /\bfrom all sources\b/.test(sentence)
    ? true
    : /\bfrom you\b/.test(sentence)
      ? false
      : undefined;
  const taken =
    /\b(?:receive|take)s? (\d+(?:\.\d+)?)% increased (?:(magic|physical) )?damage\b/.exec(sentence);
  if (taken !== null && team !== undefined) {
    const school = taken[2] === 'magic' || taken[2] === 'physical' ? taken[2] : 'all';
    return { value: fraction(taken[1]) ?? 0, school, team };
  }
  const theyTake = /\bincreas\w* the damage they take(?: from [a-z ]+?)? by (\d+(?:\.\d+)?)%/.exec(
    sentence,
  );
  if (theyTake !== null && team !== undefined) {
    return { value: fraction(theyTake[1]) ?? 0, school: 'all', team };
  }
  const yours = /\bincreas\w* your damage dealt to them by (\d+(?:\.\d+)?)%/.exec(sentence);
  if (yours !== null) return { value: fraction(yours[1]) ?? 0, school: 'all', team: false };
  // "deal 2% increased damage, stacking up to 4 times for a total of 8%"
  const dealt = /(?:^|[,;] |\byou )deal (\d+(?:\.\d+)?)% increased damage\b/.exec(sentence);
  if (dealt !== null) {
    const total = /\bfor a total of (\d+(?:\.\d+)?)%/.exec(sentence);
    return { value: fraction(total?.[1] ?? dealt[1]) ?? 0, school: 'all', team: false };
  }
  return undefined;
}

function readShred(sentence: string, stat: string): number | undefined {
  if (new RegExp(String.raw`\b${stat} reduction\b`).test(sentence)) {
    const capped = new RegExp(
      String.raw`\b${stat} reduction\b[^.]{0,20}?\bup to (\d+(?:\.\d+)?)%`,
    ).exec(sentence);
    const each = new RegExp(String.raw`(\d+(?:\.\d+)?)% ${stat} reduction\b`).exec(sentence);
    return fraction(capped?.[1] ?? each?.[1]);
  }
  return fraction(
    new RegExp(String.raw`\breduc\w* (?:their|the target's|its) ${stat} by (\d+(?:\.\d+)?)%`).exec(
      sentence,
    )?.[1],
  );
}

const RATIO_TERM = /\(\+\s*(\d+(?:\.\d+)?)%\s*(ap|ad|maximum health|bonus health)\)/g;

/** Ratios of "(+ X% AP)" groups; others (bonus AD, armor, per lethality) are dropped. */
function ratios(text: string, damage: Damage): Damage {
  const out = { ...damage };
  for (const term of text.matchAll(RATIO_TERM)) {
    const value = fraction(term[1]) ?? 0;
    if (term[2] === 'ap') out.apRatio += value;
    else if (term[2] === 'ad') out.adRatio += value;
    else out.healthRatio += value;
  }
  return out;
}

const RATIOS = String.raw`((?:\s*\(\+[^()]*\))*)`;
const PRIMARY = String.raw`${NUM}(%\s(?:of (?:the )?target's maximum health|(?:of your )?(?:maximum|bonus) health|ad|ap))?`;
const DAMAGE_AFTER = new RegExp(
  String.raw`(?:^|[^\w.⟧%])${PRIMARY}${RATIOS}\s+(?:bonus |total )?(?:physical|magic|true) damage\b`,
);
const DAMAGE_BEFORE = new RegExp(
  String.raw`(?:physical|magic|true) damage\b[^.]{0,40}?\bequal to (\d+(?:\.\d+)?)% of (the target's|target's|your) (maximum|bonus) health|\btake (\d+(?:\.\d+)?)% of (?:the )?target's maximum health as (?:true|magic|physical) damage\b`,
);

function readDamage(sentences: readonly string[], reader: Reader): Damage | undefined {
  const zero: Damage = {
    flat: NONE(0),
    apRatio: 0,
    adRatio: 0,
    targetMaxHealthRatio: 0,
    healthRatio: 0,
  };
  for (const sentence of sentences) {
    if (!dealsDamage(sentence)) continue;
    const after = DAMAGE_AFTER.exec(sentence);
    const before = DAMAGE_BEFORE.exec(sentence);
    if (before !== null && (after === null || before.index < after.index)) {
      if (before[4] !== undefined)
        return { ...zero, targetMaxHealthRatio: fraction(before[4]) ?? 0 };
      const value = fraction(before[1]) ?? 0;
      if (before[2] === 'your') return { ...zero, healthRatio: value };
      return before[3] === 'maximum' ? { ...zero, targetMaxHealthRatio: value } : undefined;
    }
    if (after === null) continue;
    const [, token, suffix, extra = ''] = after;
    if (suffix !== undefined) {
      const value = token !== undefined && /^\d/.test(token) ? fraction(token) : undefined;
      if (value === undefined) return undefined;
      const base = suffix.endsWith('ad')
        ? { ...zero, adRatio: value }
        : suffix.endsWith('ap')
          ? { ...zero, apRatio: value }
          : suffix.includes("target's")
            ? { ...zero, targetMaxHealthRatio: value }
            : { ...zero, healthRatio: value };
      return ratios(extra, base);
    }
    const flat = reader.scaled(token);
    // The first damage of the effect is unreadable (e.g. a stack table): stop
    // rather than read a later, secondary number.
    if (flat === undefined) return undefined;
    // "..., for a total of 60 (+ 6% AP)": the whole burn, not one tick.
    const rest = sentence.slice(after.index + after[0].length);
    const total = new RegExp(String.raw`\bfor a total of ${NUM}${RATIOS}`).exec(rest);
    const totalFlat = reader.scaled(total?.[1]);
    if (total !== null && totalFlat !== undefined)
      return ratios(total[2] ?? '', { ...zero, flat: totalFlat });
    return ratios(extra, { ...zero, flat });
  }
  return undefined;
}

/** Every magnitude the text states plainly. */
export function readMagnitudes(rendered: Rendered): EffectMagnitudes {
  const reader = new Reader(rendered.tables);
  const sentences = sentencesOf(rendered.text);
  const text = sentences.join(' ');
  const out: EffectMagnitudes = {};
  readProtection(sentences, reader, out);
  for (const sentence of sentences) {
    out.damageTaken ??= readDamageTaken(sentence);
    out.armorShred ??= readShred(sentence, 'armor');
    out.magicShred ??= readShred(sentence, 'magic resistance');
    const flatShred =
      /\breduc\w* (?:their|the target's|its) magic resistance by (\d+(?:\.\d+)?)(?!\d|\.\d|%)/.exec(
        sentence,
      );
    if (flatShred?.[1] !== undefined) out.magicShredFlat ??= Number(flatShred[1]);
    const slow =
      /\bslow(?:s|ing)? (?:them|the target|it|(?:all |nearby )?enem(?:y|ies)(?: champions?)?(?: hit)?) by (\d+(?:\.\d+)?)%/.exec(
        sentence,
      ) ?? /\b(?:are|is) slowed by (\d+(?:\.\d+)?)%/.exec(sentence);
    out.slow ??= fraction(slow?.[1]);
  }
  // Damage stored and taken later is delayed, not removed.
  if (!/\bstores?\b|\bstored\b/.test(text)) {
    const reduction =
      /\breduces? (?:all )?(?:incoming )?damage (?:taken |received )?by (\d+(?:\.\d+)?)%/.exec(
        text,
      ) ?? /\btake (\d+(?:\.\d+)?)% (?:less|reduced) damage\b/.exec(text);
    const value = fraction(reduction?.[1]);
    if (value !== undefined) out.damageReduction = value;
  }
  const antiHeal =
    /\bgrievous wounds\b[^.]{0,30}?\b(\d+(?:\.\d+)?)%|(\d+(?:\.\d+)?)% grievous wounds\b/.exec(
      text,
    );
  const antiHealValue = fraction(antiHeal?.[1] ?? antiHeal?.[2]);
  if (antiHealValue !== undefined) out.antiHeal = antiHealValue;
  const damage = readDamage(sentences, reader);
  if (damage !== undefined) out.damage = damage;
  const fromItems =
    /\bbonus health equal to (\d+(?:\.\d+)?)% (?:of )?(?:your )?bonus health from items\b/.exec(
      text,
    );
  const fromItemsValue = fraction(fromItems?.[1]);
  if (fromItemsValue !== undefined) out.bonusHealthFromItems = fromItemsValue;
  const regen =
    /\bregenerat\w* (\d+(?:\.\d+)?)% (?:of )?(?:your )?maximum health (?:every (\d+(?:\.\d+)?) seconds?|(?:per|every) second)\b/.exec(
      text,
    );
  if (regen?.[1] !== undefined) {
    const perSecond = Number(regen[1]) / 100 / Number(regen[2] ?? 1);
    out.regenMaxHealthPerSecond = Math.round(perSecond * 1e6) / 1e6;
  }
  const stats = readStats(rendered.text);
  if (stats !== undefined) out.stats = stats;
  if (stats?.moveSpeedPct === undefined) {
    const speed = /(\d+(?:\.\d+)?)% (?:bonus )?(?:total )?movement speed\b/.exec(
      text.replace(/\b(?:of your|equal to) [^.]*?movement speed\b/g, ''),
    );
    const value = fraction(speed?.[1]);
    if (value !== undefined) out.moveSpeed = value;
  }
  // `??=` leaves keys holding undefined; only read values remain.
  return Object.fromEntries(
    Object.entries(out).filter(([, value]) => value !== undefined),
  ) as EffectMagnitudes;
}
