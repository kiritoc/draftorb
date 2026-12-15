/**
 * Stats granted as a share of another of my stats (D-177): "ability power
 * equal to 2% bonus health", "increase your ability power by 30%", "15
 * ability power for every additional 100% base mana regeneration".
 */

import type { RatioKey, StatRatio } from '@draftorb/shared';

import type { Ledger, Span } from './effect-ledger';
import { STAT_ALT, anyKey, keyOf } from './effect-stat-phrases';
import { fraction } from './effect-values';

type Source = StatRatio['of'];

/** What a share is taken of, as written after "equal to N%" or "increase your". */
const SOURCES: readonly (readonly [RegExp, Source])[] = [
  [/^(?:ability power|ap)$/, 'ap'],
  [/^bonus (?:attack damage|ad)$/, 'bonusAd'],
  [/^base (?:attack damage|ad)$/, 'baseAd'],
  [/^bonus health$/, 'bonusHealth'],
  [/^bonus mana$/, 'bonusMana'],
  [/^maximum mana$/, 'maxMana'],
  [/^bonus armor$/, 'bonusArmor'],
  [/^bonus magic resistance$/, 'bonusMr'],
];
const sourceOf = (phrase: string | undefined): Source | undefined =>
  SOURCES.find(([pattern]) => pattern.test((phrase ?? '').trim()))?.[1];

/** Ratio keys of a "(+ 13% bonus AD)" group a stat conversion can be a share of. */
export const RATIO_SOURCES: Partial<Record<RatioKey, Source>> = {
  ap: 'ap',
  bonusAd: 'bonusAd',
  baseAd: 'baseAd',
  bonusHealth: 'bonusHealth',
  bonusArmor: 'bonusArmor',
  bonusMr: 'bonusMr',
};

export function claimRatio(ledger: Ledger | undefined, base: number, span: Span | undefined) {
  if (span !== undefined) ledger?.claim(base + span[0], base + span[1], 'statRatios');
}

/** "grants ability power equal to 1% bonus mana", "gain bonus attack damage equal to 50% base AD". */
const CONVERT = new RegExp(
  String.raw`\b(?:grants?|gains?) (?:bonus )?(${STAT_ALT}) equal to (\d+(?:\.\d+)?)% (?:of )?(?:your )?((?:bonus|base|maximum) [a-z]+(?: [a-z]+)?|ability power|ap)\b(?! from)`,
  'dg',
);
/** "increase your ability power by 30%", "increase your bonus armor and bonus magic resistance by 30%". */
const MULTIPLY = /\bincreas\w* your ((?:bonus )?[a-z ]+?) by (\d+(?:\.\d+)?)%/dg;
/** "gain 2% heal and shield power and 15 ability power for every additional 100% base mana regeneration". */
const PER_EVERY = new RegExp(
  String.raw`\bgains? ((?:\d+(?:\.\d+)?%? (?:${STAT_ALT})(?:,? and )?)+) for every (?:additional )?(\d+(?:\.\d+)?)% base mana regeneration\b`,
  'd',
);
const LIST_ITEM = new RegExp(String.raw`(\d+(?:\.\d+)?)(%?) (${STAT_ALT})\b`, 'dg');

/** The stat conversions of one sentence, appended to `ratios`. */
export function readConversions(
  sentence: string,
  ratios: StatRatio[],
  base: number,
  ledger: Ledger | undefined,
): void {
  for (const match of sentence.matchAll(CONVERT)) {
    const stat = anyKey(match[1]);
    const of = sourceOf(match[3]);
    const ratio = fraction(match[2]);
    if (stat === undefined || of === undefined || ratio === undefined) continue;
    ratios.push({ stat, ratio, of });
    claimRatio(ledger, base, match.indices?.[2]);
  }
  for (const match of sentence.matchAll(MULTIPLY)) {
    // "For each champion afflicted, increase ...": a count the model does not hold.
    if (/\bfor each\b|\bper\b/.test(sentence.slice(0, match.index))) continue;
    const ratio = fraction(match[2]);
    const parts = (match[1] ?? '').split(' and ');
    const read = parts.map((part) => ({
      of: sourceOf(part),
      stat: anyKey(part.replace(/^bonus /, '')),
    }));
    if (ratio === undefined || read.some((r) => r.of === undefined || r.stat === undefined))
      continue;
    for (const { of, stat } of read) {
      if (of !== undefined && stat !== undefined) ratios.push({ stat, ratio, of });
    }
    claimRatio(ledger, base, match.indices?.[2]);
  }
  const every = PER_EVERY.exec(sentence);
  const per = Number(every?.[2]);
  if (every !== null && per > 0) {
    const listAt = every.indices?.[1]?.[0] ?? 0;
    for (const item of (every[1] ?? '').matchAll(LIST_ITEM)) {
      const stat = keyOf(item[3], item[2] === '%');
      if (stat === undefined) continue;
      ratios.push({
        stat,
        ratio: Math.round((Number(item[1]) / per) * 1e6) / 1e6,
        of: 'manaRegenPct',
      });
      claimRatio(ledger, base + listAt, item.indices?.[1]);
    }
    claimRatio(ledger, base, every.indices?.[2]);
  }
}
