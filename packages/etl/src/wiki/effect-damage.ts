/**
 * The damage an effect deals, read from its sentences: the first typed damage
 * phrase with its flat part and recognised ratios ("(+ 40% AP)"). With the
 * spans of the numbers it was read from, for the ledger.
 */

import type { EffectMagnitudes, Ratios } from '@draftorb/shared';

import { shift, spansOf, type Found, type Span } from './effect-ledger';
import { NUM } from './effect-patterns';
import { dealsDamage } from './effect-traits';
import { NONE, fraction, ratioTerms, type Reader } from './effect-values';

type Damage = NonNullable<EffectMagnitudes['damage']>;

/**
 * Adds the ratio groups of `text` to `damage`: AP and total AD in their
 * fields, my maximum or bonus health in `healthRatio` (one field for both,
 * as before), other known stats (bonus or base AD, bonus armor, lethality)
 * in `ratios`. Unknown groups (critical strike chance, per stack) are left.
 * `at` is the offset of `text` in its sentence.
 */
function withRatios(text: string, damage: Damage, at: number, spans: Span[]): Damage {
  const out = { ...damage };
  const extra: Ratios = { ...(damage.ratios ?? {}) };
  for (const term of ratioTerms(text)) {
    if (term.key === 'ap') out.apRatio += term.value;
    else if (term.key === 'ad') out.adRatio += term.value;
    else if (term.key === 'maxHealth' || term.key === 'bonusHealth') out.healthRatio += term.value;
    else extra[term.key] = (extra[term.key] ?? 0) + term.value;
    spans.push(...shift(term.spans, at));
  }
  return Object.keys(extra).length > 0 ? { ...out, ratios: extra } : out;
}

const RATIOS = String.raw`((?:\s*\(\+[^()]*\))*)`;
const PRIMARY = String.raw`${NUM}(%\s(?:of (?:the )?target's maximum health|(?:of your )?(?:maximum|bonus) health|base ad|bonus ad|ad|ap))?`;
const DAMAGE_AFTER = new RegExp(
  String.raw`(?:^|[^\w.⟧%])${PRIMARY}${RATIOS}\s+(?:bonus |total )?(?:physical|magic|true) damage\b`,
  'd',
);
const DAMAGE_BEFORE = new RegExp(
  String.raw`(?:physical|magic|true) damage\b[^.]{0,40}?\bequal to (\d+(?:\.\d+)?)% of (the target's|target's|your) (maximum|bonus|current) health|\btake (\d+(?:\.\d+)?)% of (?:the )?target's maximum health as (?:true|magic|physical) damage\b`,
  'd',
);

/** The damage of the effect and the offset of its sentence in the joined text. */
export function readDamage(
  sentences: readonly string[],
  offsets: readonly number[],
  reader: Reader,
): (Found<Damage> & { readonly base: number }) | undefined {
  const zero: Damage = {
    flat: NONE(0),
    apRatio: 0,
    adRatio: 0,
    targetMaxHealthRatio: 0,
    healthRatio: 0,
  };
  for (const [k, sentence] of sentences.entries()) {
    if (!dealsDamage(sentence)) continue;
    const at = offsets[k] ?? 0;
    const found = (value: Damage, spans: Span[], restated: Span[] = []) => ({
      value,
      spans,
      restated,
      base: at,
    });
    const after = DAMAGE_AFTER.exec(sentence);
    const before = DAMAGE_BEFORE.exec(sentence);
    if (before !== null && (after === null || before.index < after.index)) {
      if (before[4] !== undefined)
        return found(
          { ...zero, targetMaxHealthRatio: fraction(before[4]) ?? 0 },
          spansOf(before, 4),
        );
      const value = fraction(before[1]) ?? 0;
      const whose = before[2] === 'your' ? 'mine' : 'target';
      if (whose === 'mine') {
        return before[3] === 'current'
          ? undefined
          : found({ ...zero, healthRatio: value }, spansOf(before, 1));
      }
      if (before[3] === 'maximum')
        return found({ ...zero, targetMaxHealthRatio: value }, spansOf(before, 1));
      if (before[3] === 'current')
        return found({ ...zero, targetCurrentHealthRatio: value }, spansOf(before, 1));
      return undefined;
    }
    if (after === null) continue;
    const [, token, suffix, extra = ''] = after;
    const extraAt = after.indices?.[3]?.[0] ?? 0;
    const spans = spansOf(after, 1);
    if (suffix !== undefined) {
      const value = token !== undefined && /^\d/.test(token) ? fraction(token) : undefined;
      if (value === undefined) return undefined;
      const base: Damage = suffix.endsWith('base ad')
        ? { ...zero, ratios: { baseAd: value } }
        : suffix.endsWith('bonus ad')
          ? { ...zero, ratios: { bonusAd: value } }
          : suffix.endsWith('ad')
            ? { ...zero, adRatio: value }
            : suffix.endsWith('ap')
              ? { ...zero, apRatio: value }
              : suffix.includes("target's")
                ? { ...zero, targetMaxHealthRatio: value }
                : { ...zero, healthRatio: value };
      return found(withRatios(extra, base, extraAt, spans), spans);
    }
    const flat = reader.scaled(token);
    // The first damage of the effect is unreadable (e.g. a stack table): stop
    // rather than read a later, secondary number.
    if (flat === undefined) return undefined;
    // "..., for a total of 60 (+ 6% AP)": the whole burn, not one tick.
    const restAt = after.index + after[0].length;
    const rest = sentence.slice(restAt);
    const total = new RegExp(String.raw`\bfor a total of ${NUM}${RATIOS}`, 'd').exec(rest);
    const totalFlat = reader.scaled(total?.[1]);
    if (total !== null && totalFlat !== undefined) {
      // The tick and its ratios are restated by the total.
      const restated = [...spans];
      withRatios(extra, zero, extraAt, restated);
      const totalSpans = shift(spansOf(total, 1), restAt);
      const totalAt = restAt + (total.indices?.[2]?.[0] ?? 0);
      return found(
        withRatios(total[2] ?? '', { ...zero, flat: totalFlat }, totalAt, totalSpans),
        totalSpans,
        restated,
      );
    }
    return found(withRatios(extra, { ...zero, flat }, extraAt, spans), spans);
  }
  return undefined;
}
