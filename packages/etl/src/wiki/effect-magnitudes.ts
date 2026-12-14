/**
 * Numbers the item model can compute with, read from one rendered effect
 * text (melee or ranged). Precision over recall: a value whose meaning is
 * not certain from the phrasing is left out.
 */

import type { EffectMagnitudes } from '@draftorb/shared';

import { claimSpans, spansOf, type Found, type Ledger, type Span } from './effect-ledger';
import { readDamage } from './effect-damage';
import { Reader, forSelf, fraction } from './effect-values';
import {
  NUM,
  healsSelf,
  protectsAlly,
  sentenceOffsets,
  sentencesOf,
  shieldsSelf,
} from './effect-patterns';
import { readStats } from './effect-stats';
import type { Rendered } from './wiki-markup';

// Only the flat part of an amount is kept: "absorbs 100 to 200 (+ 8% bonus
// health)" reads 100 to 200, the bonus-health ratio is dropped.
const SHIELD_AMOUNT = new RegExp(
  String.raw`\bshield\b(?: that absorbs| for)(?: up to)? ${NUM}(?!\d|\.\d|%)(?! seconds?\b)`,
  'd',
);
const HEAL_AMOUNT = new RegExp(
  String.raw`\bheal(?:s|ed|ing)?\b[^.]{0,40}?\bfor ${NUM}(?!\d|\.\d|%)(?! (?:every|per|seconds?)\b)`,
  'd',
);

function readProtection(
  sentences: readonly string[],
  offsets: readonly number[],
  reader: Reader,
  out: EffectMagnitudes,
  ledger: Ledger | undefined,
): void {
  sentences.forEach((sentence, k) => {
    const base = offsets[k] ?? 0;
    const ally = protectsAlly(sentence);
    const shieldMatch = SHIELD_AMOUNT.exec(sentence);
    const shield = reader.scaled(shieldMatch?.[1]);
    if (shield !== undefined && shieldMatch !== null) {
      const stored: string[] = [];
      if (shieldsSelf(sentence) && out.selfShield === undefined) {
        out.selfShield = forSelf(shield);
        stored.push('selfShield');
      }
      if (ally && out.allyShield === undefined) {
        out.allyShield = shield;
        stored.push('allyShield');
      }
      if (stored.length > 0) ledger?.claimGroup(base, shieldMatch, 1, stored.join('+'));
    }
    const healMatch = HEAL_AMOUNT.exec(sentence);
    const heal = reader.scaled(healMatch?.[1]);
    if (heal !== undefined && healMatch !== null) {
      const stored: string[] = [];
      if (healsSelf(sentence) && out.selfHeal === undefined) {
        out.selfHeal = forSelf(heal);
        stored.push('selfHeal');
      }
      if (ally && out.allyHeal === undefined) {
        out.allyHeal = heal;
        stored.push('allyHeal');
      }
      if (stored.length > 0) ledger?.claimGroup(base, healMatch, 1, stored.join('+'));
    }
  });
}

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
  // "deal 2% increased damage, stacking up to 4 times for a total of 8%"
  const dealt = /(?:^|[,;] |\byou )deal (\d+(?:\.\d+)?)% increased damage\b/d.exec(sentence);
  if (dealt !== null) {
    const total = /\bfor a total of (\d+(?:\.\d+)?)%/d.exec(sentence);
    // The per-stack value, the stack count and the total form one reading.
    const [first, last] = [...spansOf(dealt, 1), ...(total === null ? [] : spansOf(total, 1))];
    const spans: Span[] =
      first === undefined ? [] : [[first[0], Math.max(first[1], last?.[1] ?? first[1])]];
    return {
      value: { value: fraction(total?.[1] ?? dealt[1]) ?? 0, school: 'all', team: false },
      spans,
    };
  }
  return undefined;
}

function readShred(sentence: string, stat: string): Found<number> | undefined {
  const found = (match: RegExpExecArray | null): Found<number> | undefined => {
    const value = fraction(match?.[1]);
    return value === undefined || match === null ? undefined : { value, spans: spansOf(match, 1) };
  };
  if (new RegExp(String.raw`\b${stat} reduction\b`).test(sentence)) {
    const capped = new RegExp(
      String.raw`\b${stat} reduction\b[^.]{0,20}?\bup to (\d+(?:\.\d+)?)%`,
      'd',
    ).exec(sentence);
    const each = new RegExp(String.raw`(\d+(?:\.\d+)?)% ${stat} reduction\b`, 'd').exec(sentence);
    return found(capped ?? each);
  }
  return found(
    new RegExp(
      String.raw`\breduc\w* (?:their|the target's|its) ${stat} by (\d+(?:\.\d+)?)%`,
      'd',
    ).exec(sentence),
  );
}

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
      claimSpans(ledger, base, taken.spans, 'damageTaken');
    }
    const armor = readShred(sentence, 'armor');
    if (out.armorShred === undefined && armor !== undefined) {
      out.armorShred = armor.value;
      claimSpans(ledger, base, armor.spans, 'armorShred');
    }
    const magic = readShred(sentence, 'magic resistance');
    if (out.magicShred === undefined && magic !== undefined) {
      out.magicShred = magic.value;
      claimSpans(ledger, base, magic.spans, 'magicShred');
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
    claimSpans(ledger, damage.base, damage.spans, 'damage');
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
    claimSpans(ledger, 0, spansOf(regen, 1, 2), 'regenMaxHealthPerSecond');
  }
  const stats = readStats(rendered.text, ledger);
  if (stats !== undefined) out.stats = stats;
  if (stats?.moveSpeedPct === undefined) {
    const kept = strip(text, /\b(?:of your|equal to) [^.]*?movement speed\b/g);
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
