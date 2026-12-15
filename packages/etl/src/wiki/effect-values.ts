/** Number helpers shared by the effect magnitude readers. */

import type { RatioKey, Ratios, Scaled } from '@draftorb/shared';

import { spansOf, type Span } from './effect-ledger';
import type { Rendered } from './wiki-markup';

export const NONE = (value: number): Scaled => ({ min: value, max: value, by: 'none' });
export const fraction = (percent: string | undefined): number | undefined =>
  percent === undefined ? undefined : Math.round((Number(percent) / 100) * 1e6) / 1e6;

export class Reader {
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
export function forSelf<T extends Scaled>(value: T): T {
  return value.by === 'targetLevel' ? { ...value, by: 'level' } : value;
}

/** How a ratio group names a stat ("bonus magic resistance", "of your missing health"). */
const RATIO_PHRASES: readonly (readonly [RegExp, RatioKey])[] = [
  [/^ap$/, 'ap'],
  [/^ad$/, 'ad'],
  [/^bonus ad$/, 'bonusAd'],
  [/^base ad$/, 'baseAd'],
  [/^(?:of (?:your )?)?maximum health$/, 'maxHealth'],
  [/^(?:of (?:your )?)?bonus health$/, 'bonusHealth'],
  [/^(?:of (?:your )?)?base health$/, 'baseHealth'],
  [/^(?:of (?:your )?)?missing health$/, 'missingHealth'],
  [/^bonus armor$/, 'bonusArmor'],
  [/^bonus magic resistance$/, 'bonusMr'],
];

/** The ratio key a stat phrase names, or undefined when it is not one of mine the model knows. */
export function ratioKeyOf(phrase: string): RatioKey | undefined {
  const clean = phrase.trim();
  return RATIO_PHRASES.find(([pattern]) => pattern.test(clean))?.[1];
}

/** A ratio group: "(+ 175% bonus armor)" or "(+ 1.5 per 1 lethality)". */
const RATIO_GROUP = /\(\+\s*(\d+(?:\.\d+)?)(%?)\s*(?:per (\d+(?:\.\d+)?) )?([a-z' ]+?)\s*\)/dg;

export interface RatioTerm {
  readonly key: RatioKey;
  readonly value: number;
  /** Spans of the numbers, relative to the text read. */
  readonly spans: readonly Span[];
}

/**
 * The ratio terms of `text` (the groups after an amount). A group naming a
 * stat the model does not know (critical strike chance, per stack, size) is
 * left out, so its number stays unread.
 */
export function ratioTerms(text: string): RatioTerm[] {
  const out: RatioTerm[] = [];
  for (const group of text.matchAll(RATIO_GROUP)) {
    const [, amount, percent, per, phrase = ''] = group;
    if (per !== undefined) {
      // "(+ 1.5 per 1 lethality)": a flat amount per point.
      if (percent !== '' || phrase.trim() !== 'lethality' || Number(per) === 0) continue;
      out.push({
        key: 'lethality',
        value: Number(amount) / Number(per),
        spans: spansOf(group, 1, 3),
      });
      continue;
    }
    const key = percent === '%' ? ratioKeyOf(phrase) : undefined;
    const value = fraction(amount);
    if (key === undefined || value === undefined) continue;
    out.push({ key, value, spans: spansOf(group, 1) });
  }
  return out;
}

/** Ratio terms summed by key. */
export function ratiosOf(terms: readonly RatioTerm[]): Ratios {
  const out: Ratios = {};
  for (const term of terms)
    out[term.key] = Math.round(((out[term.key] ?? 0) + term.value) * 1e6) / 1e6;
  return out;
}
