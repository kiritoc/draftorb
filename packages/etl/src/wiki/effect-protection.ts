/**
 * Heals and shields (on me or on allies), healing and shielding I receive,
 * and damage I take for an ally, read from the sentences of one effect.
 *
 * An amount is its flat part plus the ratio groups written with it
 * ("absorbs 200 (+ 150% bonus AD) magic damage"), or a share of a stat
 * ("absorbs damage equal to 60% of bonus health", "heals you for 75% bonus
 * AD"). A ratio group naming a stat the model does not know is left out and
 * its number stays unread.
 */

import type { Amount, EffectMagnitudes, Ratios } from '@draftorb/shared';

import { shift, spansOf, type Ledger, type Span } from './effect-ledger';
import { NUM, healsSelf, protectsAlly, shieldsSelf } from './effect-patterns';
import { Reader, forSelf, fraction, ratioKeyOf, ratioTerms, ratiosOf } from './effect-values';

const RATIOS = String.raw`((?:\s*\(\+[^()]*\))*)`;
const SCHOOL = String.raw`(?: (magic|physical) damage\b)?`;
const SHARE_OF = String.raw`((?:of (?:your )?)?(?:bonus ad|base ad|ap|ad|(?:maximum|bonus|base|missing) health))`;

/** "shield that absorbs 200 (+ 150% bonus AD) magic damage", "a shield for ⟦0⟧". */
const SHIELD_FLAT = new RegExp(
  String.raw`\bshield\b(?: that absorbs| for)(?: up to)? ${NUM}(?!\d|\.\d|%)(?! seconds?\b)${RATIOS}${SCHOOL}`,
  'd',
);
/** "a shield that absorbs magic damage equal to 15% of maximum health". */
const SHIELD_SHARE = new RegExp(
  String.raw`\bshield that absorbs (?:(magic|physical) )?damage equal to (\d+(?:\.\d+)?)% ${SHARE_OF}`,
  'd',
);
const HEAL_FLAT = new RegExp(
  String.raw`\bheal(?:s|ed|ing)?\b[^.]{0,40}?\bfor ${NUM}(?!\d|\.\d|%)(?! (?:every|per|seconds?)\b)${RATIOS}`,
  'd',
);
/** "heals you for 75% bonus AD", "heal for 50% of base health". */
const HEAL_SHARE = new RegExp(
  String.raw`\bheal(?:s|ed|ing)?(?: you| yourself)? for (\d+(?:\.\d+)?)% ${SHARE_OF}${RATIOS}`,
  'd',
);
/** "you heal for 12% of the post-mitigation damage dealt by your worthy ally". */
const HEAL_ALLY_DAMAGE =
  /\bheals? for (\d+(?:\.\d+)?)% of the post-mitigation damage dealt by your (?:\w+ )?ally\b/d;
/** "heal yourself equal to 250% of the post-mitigation damage dealt." (this effect's damage) */
const HEAL_OWN_DAMAGE =
  /\bheal(?:s|ing)? (?:you|yourself) equal to (\d+(?:\.\d+)?)% of the post-mitigation damage dealt\b(?! by)/d;

interface AmountRead {
  readonly amount: Amount;
  /** Spans relative to the sentence. */
  readonly spans: readonly Span[];
}

function withTerms(flat: Amount, tail: string | undefined, tailAt: number, spans: Span[]): Amount {
  const terms = ratioTerms(tail ?? '');
  for (const term of terms) spans.push(...shift(term.spans, tailAt));
  if (terms.length === 0) return flat;
  const ratios: Ratios = { ...(flat.ratios ?? {}) };
  for (const [key, value] of Object.entries(ratiosOf(terms)) as [keyof Ratios, number][]) {
    ratios[key] = Math.round(((ratios[key] ?? 0) + value) * 1e6) / 1e6;
  }
  return { ...flat, ratios };
}

const share = (key: keyof Ratios, value: number): Amount => ({
  min: 0,
  max: 0,
  by: 'none',
  ratios: { [key]: value },
});

function readShield(sentence: string, reader: Reader): AmountRead | undefined {
  const flat = SHIELD_FLAT.exec(sentence);
  const scaled = reader.scaled(flat?.[1]);
  if (flat !== null && scaled !== undefined) {
    const spans = spansOf(flat, 1);
    const amount: Amount = withTerms(scaled, flat[2], flat.indices?.[2]?.[0] ?? 0, spans);
    const school = flat[3];
    if (school === 'magic' || school === 'physical')
      return { amount: { ...amount, school }, spans };
    return { amount, spans };
  }
  const part = SHIELD_SHARE.exec(sentence);
  const key = ratioKeyOf(part?.[3] ?? '');
  const value = fraction(part?.[2]);
  if (part === null || key === undefined || value === undefined) return undefined;
  const school = part[1];
  const base = share(key, value);
  const amount: Amount = school === 'magic' || school === 'physical' ? { ...base, school } : base;
  return { amount, spans: spansOf(part, 2) };
}

function readHeal(sentence: string, reader: Reader): AmountRead | undefined {
  const flat = HEAL_FLAT.exec(sentence);
  const scaled = reader.scaled(flat?.[1]);
  if (flat !== null && scaled !== undefined) {
    const spans = spansOf(flat, 1);
    return { amount: withTerms(scaled, flat[2], flat.indices?.[2]?.[0] ?? 0, spans), spans };
  }
  const part = HEAL_SHARE.exec(sentence);
  const key = ratioKeyOf(part?.[2] ?? '');
  const value = fraction(part?.[1]);
  if (part !== null && key !== undefined && value !== undefined) {
    const spans = spansOf(part, 1);
    const amount = withTerms(share(key, value), part[3], part.indices?.[3]?.[0] ?? 0, spans);
    return { amount, spans };
  }
  for (const [pattern, ratio] of [
    [HEAL_ALLY_DAMAGE, 'allyDamageDealt'],
    [HEAL_OWN_DAMAGE, 'effectDamage'],
  ] as const) {
    const match = pattern.exec(sentence);
    const of = fraction(match?.[1]);
    if (match !== null && of !== undefined)
      return { amount: share(ratio, of), spans: spansOf(match, 1) };
  }
  return undefined;
}

type Received = NonNullable<EffectMagnitudes['received']>;

/** "increases all healing and shielding received as well as health regeneration by 25%". */
const RECEIVED =
  /\bincreases? (?:all )?((?:healing|shielding)(?:,? (?:and )?(?:healing|shielding))*) received(?: as well as (health regeneration))? by (\d+(?:\.\d+)?)%/d;

function readReceived(sentence: string): { value: Received; spans: Span[] } | undefined {
  const match = RECEIVED.exec(sentence);
  const value = fraction(match?.[3]);
  if (match === null || value === undefined) return undefined;
  const what = match[1] ?? '';
  const out: Received = {
    ...(/\bhealing\b/.test(what) ? { healing: value } : {}),
    ...(/\bshielding\b/.test(what) ? { shielding: value } : {}),
    ...(match[2] !== undefined ? { regeneration: value } : {}),
  };
  return { value: out, spans: spansOf(match, 3) };
}

type Redirect = NonNullable<EffectMagnitudes['redirect']>;

/** "redirect 14% of the pre-mitigation physical and magic damage they take to you". */
const REDIRECT =
  /\bredirect (\d+(?:\.\d+)?)% of the (?:[a-z-]+ )*?damage (?:they|allies|the ally) takes? to you\b/d;
const ABOVE = /\byou are above (\d+(?:\.\d+)?)% of your (?:maximum )?health\b/d;

function readRedirect(sentence: string): { value: Redirect; spans: Span[] } | undefined {
  const match = REDIRECT.exec(sentence);
  const value = fraction(match?.[1]);
  if (match === null || value === undefined) return undefined;
  const above = ABOVE.exec(sentence);
  const healthAbove = fraction(above?.[1]);
  return {
    value: { value, ...(healthAbove !== undefined ? { healthAbove } : {}) },
    spans: [...spansOf(match, 1), ...(above === null ? [] : spansOf(above, 1))],
  };
}

const claim = (ledger: Ledger | undefined, base: number, spans: readonly Span[], who: string) => {
  for (const [start, end] of spans) ledger?.claim(base + start, base + end, who);
};

/** Heals, shields, received healing and redirected damage of the effect, into `out`. */
export function readProtection(
  sentences: readonly string[],
  offsets: readonly number[],
  reader: Reader,
  out: EffectMagnitudes,
  ledger: Ledger | undefined,
): void {
  sentences.forEach((sentence, k) => {
    const base = offsets[k] ?? 0;
    const ally = protectsAlly(sentence);
    const shield = readShield(sentence, reader);
    if (shield !== undefined) {
      if (shieldsSelf(sentence) && out.selfShield === undefined) {
        out.selfShield = forSelf(shield.amount);
        claim(ledger, base, shield.spans, 'selfShield');
      }
      if (ally && out.allyShield === undefined) {
        out.allyShield = shield.amount;
        claim(ledger, base, shield.spans, 'allyShield');
      }
    }
    const heal = readHeal(sentence, reader);
    if (heal !== undefined) {
      if (healsSelf(sentence) && out.selfHeal === undefined) {
        out.selfHeal = forSelf(heal.amount);
        claim(ledger, base, heal.spans, 'selfHeal');
      }
      if (ally && out.allyHeal === undefined) {
        out.allyHeal = heal.amount;
        claim(ledger, base, heal.spans, 'allyHeal');
      }
    }
    const received = readReceived(sentence);
    if (received !== undefined && out.received === undefined) {
      out.received = received.value;
      claim(ledger, base, received.spans, 'received');
    }
    const redirect = readRedirect(sentence);
    if (redirect !== undefined && out.redirect === undefined) {
      out.redirect = redirect.value;
      claim(ledger, base, redirect.spans, 'redirect');
    }
  });
}
