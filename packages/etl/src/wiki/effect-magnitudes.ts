/**
 * Numbers the item model can compute with, read from one rendered effect
 * text (melee or ranged). Precision over recall: a value whose meaning is
 * not certain from the phrasing is left out, and its number stays unread in
 * the ledger.
 */

import type { EffectMagnitudes } from '@draftorb/shared';

import { claimFound, spansOf, type Found, type Ledger, type Span } from './effect-ledger';
import { readBuffs } from './effect-buffs';
import { readDamage } from './effect-damage';
import { readProtection } from './effect-protection';
import { Reader, fraction } from './effect-values';
import { sentenceOffsets, sentencesOf } from './effect-patterns';
import { readStats } from './effect-stats';
import type { Rendered } from './wiki-markup';

type DamageTaken = NonNullable<EffectMagnitudes['damageTaken']>;

function readDamageTaken(sentence: string): Found<DamageTaken> | undefined {
  const team = /\bfrom all sources\b/.test(sentence)
    ? true
    : /\bfrom you\b/.test(sentence)
      ? false
      : undefined;
  const taken =
    /\b(?:receive|take)s? (\d+(?:\.\d+)?)% increased (?:(magic|physical) )?damage\b/d.exec(
      sentence,
    );
  if (taken !== null && team !== undefined) {
    const school = taken[2] === 'magic' || taken[2] === 'physical' ? taken[2] : 'all';
    return { value: { value: fraction(taken[1]) ?? 0, school, team }, spans: spansOf(taken, 1) };
  }
  const theyTake = /\bincreas\w* the damage they take(?: from [a-z ]+?)? by (\d+(?:\.\d+)?)%/d.exec(
    sentence,
  );
  if (theyTake !== null && team !== undefined) {
    return {
      value: { value: fraction(theyTake[1]) ?? 0, school: 'all', team },
      spans: spansOf(theyTake, 1),
    };
  }
  const yours = /\bincreas\w* your damage dealt to them by (\d+(?:\.\d+)?)%/d.exec(sentence);
  if (yours !== null) {
    return {
      value: { value: fraction(yours[1]) ?? 0, school: 'all', team: false },
      spans: spansOf(yours, 1),
    };
  }
  // "deal 2% increased damage, stacking up to 4 times for a total of 8%": the
  // total is stored, the per-stack value and the count restate it.
  const dealt = /(?:^|[,;] |\byou )deal (\d+(?:\.\d+)?)% increased damage\b/d.exec(sentence);
  if (dealt !== null) {
    const total = /\bstacking up to (\S+) times for a total of (\d+(?:\.\d+)?)%/d.exec(sentence);
    const value = {
      value: fraction(total?.[2] ?? dealt[1]) ?? 0,
      school: 'all' as const,
      team: false,
    };
    if (total === null) return { value, spans: spansOf(dealt, 1) };
    return {
      value,
      spans: spansOf(total, 2),
      restated: [...spansOf(dealt, 1), ...spansOf(total, 1)],
    };
  }
  return undefined;
}

function readShred(sentence: string, stat: string): Found<number> | undefined {
  const found = (
    match: RegExpExecArray | null,
    restated: Span[] = [],
  ): Found<number> | undefined => {
    const value = fraction(match?.[1]);
    return value === undefined || match === null
      ? undefined
      : { value, spans: spansOf(match, 1), restated };
  };
  if (new RegExp(String.raw`\b${stat} reduction\b`).test(sentence)) {
    // "each stack inflicts 6% armor reduction, up to 30% at 5 stacks".
    const capped = new RegExp(
      String.raw`\b${stat} reduction\b[^.]{0,20}?\bup to (\d+(?:\.\d+)?)%(?: at (\d+) stacks\b)?`,
      'd',
    ).exec(sentence);
    const each = new RegExp(String.raw`(\d+(?:\.\d+)?)% ${stat} reduction\b`, 'd').exec(sentence);
    if (capped !== null) {
      return found(capped, [...spansOf(capped, 2), ...(each === null ? [] : spansOf(each, 1))]);
    }
    return found(each);
  }
  return found(
    new RegExp(
      String.raw`\breduc\w* (?:their|the target's|its) ${stat} by (\d+(?:\.\d+)?)%`,
      'd',
    ).exec(sentence),
  );
}

/** "cripples the attack speed of enemy champions within 700 units by 20%". */
const ATTACK_SPEED_SLOW =
  /\b(?:cripples?|reduc\w*|slows?) the attack speed of (?:all |nearby )?enem(?:y|ies)(?: champions)?(?: within (?:\d+|⟦\d+⟧) units)? by (\d+(?:\.\d+)?)%|\b(?:cripples?|reduc\w*|slows?) (?:their|the target's|enemies'?) attack speed by (\d+(?:\.\d+)?)%/d;

/**
 * A percent movement speed I gain. A share of movement speed ("10% of your
 * movement speed", "equal to 5% of your total movement speed") is not one;
 * the excluded clause reaches no further than its own number (B-192).
 */
const SPEED_SHARE =
  /\b(?:of your (?:bonus |total )?|equal to (?:\d+(?:\.\d+)?% (?:of your )?(?:bonus |total )?))movement speed\b/g;

/** `text` without the matches of `re`, and the original offset of each kept character. */
function strip(text: string, re: RegExp): { readonly text: string; readonly origin: number[] } {
  let out = '';
  const origin: number[] = [];
  let from = 0;
  const keep = (end: number): void => {
    for (let i = from; i < end; i += 1) origin.push(i);
    out += text.slice(from, end);
  };
  for (const match of text.matchAll(re)) {
    keep(match.index);
    from = match.index + match[0].length;
  }
  keep(text.length);
  return { text: out, origin };
}

/**
 * Every magnitude the text states plainly. With a ledger (built on the
 * joined lower-cased sentences), each stored value claims its numbers.
 */
export function readMagnitudes(rendered: Rendered, ledger?: Ledger): EffectMagnitudes {
  const reader = new Reader(rendered.tables);
  const sentences = sentencesOf(rendered.text);
  const offsets = sentenceOffsets(sentences);
  const text = sentences.join(' ');
  const out: EffectMagnitudes = {};
  readProtection(sentences, offsets, reader, out, ledger);
  sentences.forEach((sentence, k) => {
    const base = offsets[k] ?? 0;
    const taken = readDamageTaken(sentence);
    if (out.damageTaken === undefined && taken !== undefined) {
      out.damageTaken = taken.value;
      claimFound(ledger, base, taken, 'damageTaken');
    }
    const armor = readShred(sentence, 'armor');
    if (out.armorShred === undefined && armor !== undefined) {
      out.armorShred = armor.value;
      claimFound(ledger, base, armor, 'armorShred');
    }
    const magic = readShred(sentence, 'magic resistance');
    if (out.magicShred === undefined && magic !== undefined) {
      out.magicShred = magic.value;
      claimFound(ledger, base, magic, 'magicShred');
    }
    const flatShred =
      /\breduc\w* (?:their|the target's|its) magic resistance by (\d+(?:\.\d+)?)(?!\d|\.\d|%)/d.exec(
        sentence,
      );
    if (flatShred?.[1] !== undefined && out.magicShredFlat === undefined) {
      out.magicShredFlat = Number(flatShred[1]);
      ledger?.claimGroup(base, flatShred, 1, 'magicShredFlat');
    }
    const slow =
      /\bslow(?:s|ing)? (?:them|the target|it|(?:all |nearby )?enem(?:y|ies)(?: champions?)?(?: hit)?) by (\d+(?:\.\d+)?)%/d.exec(
        sentence,
      ) ?? /\b(?:are|is) slowed by (\d+(?:\.\d+)?)%/d.exec(sentence);
    const slowValue = fraction(slow?.[1]);
    if (out.slow === undefined && slowValue !== undefined && slow !== null) {
      out.slow = slowValue;
      ledger?.claimGroup(base, slow, 1, 'slow');
    }
    const crippled = ATTACK_SPEED_SLOW.exec(sentence);
    const crippledValue = fraction(crippled?.[1] ?? crippled?.[2]);
    if (out.attackSpeedSlow === undefined && crippled !== null && crippledValue !== undefined) {
      out.attackSpeedSlow = crippledValue;
      ledger?.claimGroup(base, crippled, crippled[1] !== undefined ? 1 : 2, 'attackSpeedSlow');
    }
    // "reduces all incoming basic damage by 10%", "reduces incoming damage from critical strikes by 30%".
    const basic = /\breduces? (?:all )?incoming basic damage by (\d+(?:\.\d+)?)%/d.exec(sentence);
    if (out.basicDamageReduction === undefined && basic !== null) {
      out.basicDamageReduction = fraction(basic[1]) ?? 0;
      ledger?.claimGroup(base, basic, 1, 'basicDamageReduction');
    }
    const crit =
      /\breduces? (?:all )?incoming damage from critical strikes by (\d+(?:\.\d+)?)%/d.exec(
        sentence,
      );
    if (out.critDamageReduction === undefined && crit !== null) {
      out.critDamageReduction = fraction(crit[1]) ?? 0;
      ledger?.claimGroup(base, crit, 1, 'critDamageReduction');
    }
  });
  // Damage stored and taken later is delayed, not removed.
  if (!/\bstores?\b|\bstored\b/.test(text)) {
    const reduction =
      /\breduces? (?:all )?(?:incoming )?damage (?:taken |received )?by (\d+(?:\.\d+)?)%/d.exec(
        text,
      ) ?? /\btake (\d+(?:\.\d+)?)% (?:less|reduced) damage\b/d.exec(text);
    const value = fraction(reduction?.[1]);
    if (value !== undefined && reduction !== null) {
      out.damageReduction = value;
      ledger?.claimGroup(0, reduction, 1, 'damageReduction');
    }
  }
  const antiHeal =
    /\bgrievous wounds\b[^.]{0,30}?\b(\d+(?:\.\d+)?)%|(\d+(?:\.\d+)?)% grievous wounds\b/d.exec(
      text,
    );
  const antiHealValue = fraction(antiHeal?.[1] ?? antiHeal?.[2]);
  if (antiHealValue !== undefined && antiHeal !== null) {
    out.antiHeal = antiHealValue;
    ledger?.claimGroup(0, antiHeal, antiHeal[1] !== undefined ? 1 : 2, 'antiHeal');
  }
  const damage = readDamage(sentences, offsets, reader);
  if (damage !== undefined) {
    out.damage = damage.value;
    claimFound(ledger, damage.base, damage, 'damage');
  }
  const fromItems =
    /\bbonus health equal to (\d+(?:\.\d+)?)% (?:of )?(?:your )?bonus health from items\b/d.exec(
      text,
    );
  const fromItemsValue = fraction(fromItems?.[1]);
  if (fromItemsValue !== undefined && fromItems !== null) {
    out.bonusHealthFromItems = fromItemsValue;
    ledger?.claimGroup(0, fromItems, 1, 'bonusHealthFromItems');
  }
  const regen =
    /\bregenerat\w* (\d+(?:\.\d+)?)% (?:of )?(?:your )?maximum health (?:every (\d+(?:\.\d+)?) seconds?|(?:per|every) second)\b/d.exec(
      text,
    );
  if (regen?.[1] !== undefined) {
    const perSecond = Number(regen[1]) / 100 / Number(regen[2] ?? 1);
    out.regenMaxHealthPerSecond = Math.round(perSecond * 1e6) / 1e6;
    for (const group of [1, 2]) ledger?.claimGroup(0, regen, group, 'regenMaxHealthPerSecond');
  }
  const { stats, statRatios } = readStats(rendered.text, ledger);
  if (stats !== undefined) out.stats = stats;
  if (statRatios !== undefined) out.statRatios = statRatios;
  const buffs = readBuffs(sentences, offsets, reader, ledger);
  if (buffs !== undefined) out.buffs = buffs;
  if (stats?.moveSpeedPct === undefined) {
    const kept = strip(text, SPEED_SHARE);
    const speed = /(\d+(?:\.\d+)?)% (?:bonus )?(?:total )?movement speed\b/d.exec(kept.text);
    const value = fraction(speed?.[1]);
    if (value !== undefined && speed !== null) {
      out.moveSpeed = value;
      const [start, end] = speed.indices?.[1] ?? [0, 0];
      const from = kept.origin[start];
      const to = kept.origin[end - 1];
      if (from !== undefined && to !== undefined) ledger?.claim(from, to + 1, 'moveSpeed');
    }
  }
  // `??=` leaves keys holding undefined; only read values remain.
  return Object.fromEntries(
    Object.entries(out).filter(([, value]) => value !== undefined),
  ) as EffectMagnitudes;
}
