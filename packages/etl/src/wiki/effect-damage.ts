/**
 * The damage an effect deals, read from its sentences: the first typed damage
 * phrase with its flat part and recognised ratios ("(+ 40% AP)"). With the
 * spans of the numbers it was read from, for the ledger.
 */

import type { EffectMagnitudes } from '@draftorb/shared';

import { shift, spansOf, type Found, type Span } from './effect-ledger';
import { NUM } from './effect-patterns';
import { dealsDamage } from './effect-traits';
import { NONE, fraction, type Reader } from './effect-values';

type Damage = NonNullable<EffectMagnitudes['damage']>;

const RATIO_TERM = /\(\+\s*(\d+(?:\.\d+)?)%\s*(ap|ad|maximum health|bonus health)\)/dg;

/**
 * Ratios of "(+ X% AP)" groups; others (bonus AD, armor, per lethality) are
 * dropped. `at` is the offset of `text` in its sentence.
 */
function ratios(text: string, damage: Damage, at: number, spans: Span[]): Damage {
  const out = { ...damage };
  for (const term of text.matchAll(RATIO_TERM)) {
    const value = fraction(term[1]) ?? 0;
    if (term[2] === 'ap') out.apRatio += value;
    else if (term[2] === 'ad') out.adRatio += value;
    else out.healthRatio += value;
    spans.push(...shift(spansOf(term, 1), at));
  }
  return out;
}

const RATIOS = String.raw`((?:\s*\(\+[^()]*\))*)`;
const PRIMARY = String.raw`${NUM}(%\s(?:of (?:the )?target's maximum health|(?:of your )?(?:maximum|bonus) health|ad|ap))?`;
const DAMAGE_AFTER = new RegExp(
  String.raw`(?:^|[^\w.⟧%])${PRIMARY}${RATIOS}\s+(?:bonus |total )?(?:physical|magic|true) damage\b`,
  'd',
);
const DAMAGE_BEFORE = new RegExp(
  String.raw`(?:physical|magic|true) damage\b[^.]{0,40}?\bequal to (\d+(?:\.\d+)?)% of (the target's|target's|your) (maximum|bonus) health|\btake (\d+(?:\.\d+)?)% of (?:the )?target's maximum health as (?:true|magic|physical) damage\b`,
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
    const found = (value: Damage, spans: Span[]) => ({ value, spans, base: at });
    const after = DAMAGE_AFTER.exec(sentence);
    const before = DAMAGE_BEFORE.exec(sentence);
    if (before !== null && (after === null || before.index < after.index)) {
      if (before[4] !== undefined)
        return found(
          { ...zero, targetMaxHealthRatio: fraction(before[4]) ?? 0 },
          spansOf(before, 4),
        );
      const value = fraction(before[1]) ?? 0;
      if (before[2] === 'your') return found({ ...zero, healthRatio: value }, spansOf(before, 1));
      return before[3] === 'maximum'
        ? found({ ...zero, targetMaxHealthRatio: value }, spansOf(before, 1))
        : undefined;
    }
    if (after === null) continue;
    const [, token, suffix, extra = ''] = after;
    const extraAt = after.indices?.[3]?.[0] ?? 0;
    const spans = spansOf(after, 1);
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
      return found(ratios(extra, base, extraAt, spans), spans);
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
      ratios(extra, zero, extraAt, spans);
      spans.push(...shift(spansOf(total, 1), restAt));
      const totalAt = restAt + (total.indices?.[2]?.[0] ?? 0);
      return found(ratios(total[2] ?? '', { ...zero, flat: totalFlat }, totalAt, spans), spans);
    }
    return found(ratios(extra, { ...zero, flat }, extraAt, spans), spans);
  }
  return undefined;
}
