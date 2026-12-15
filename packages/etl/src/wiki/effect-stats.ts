/**
 * Stats an effect grants for good ("Gain 15 ultimate haste.", "At maximum
 * stacks, gain 70 bonus magic resistance"), in the units of the item
 * `stats` record, with the stat conversions of `effect-conversions.ts`.
 * A grant tied to a duration, a next attack or "while" is not a stat (see
 * `effect-buffs.ts` for grants with a stated duration).
 */

import type { EffectMagnitudes, ItemStatKey, StatRatio } from '@draftorb/shared';

import type { Ledger, Span } from './effect-ledger';
import { NUM, sentenceOffsets, sentencesOf } from './effect-patterns';
import { RATIO_SOURCES, claimRatio, readConversions } from './effect-conversions';
import { STAT_ALT, keyOf } from './effect-stat-phrases';
import { ratioTerms } from './effect-values';

type Stats = NonNullable<EffectMagnitudes['stats']>;

const RATIOS = String.raw`((?:\s*\(\+[^()]*\))*)`;
const GRANT = new RegExp(
  String.raw`\b(?:gains?|grants? you)\s+${NUM}(%?)${RATIOS} (?:bonus )?(${STAT_ALT})\b`,
  'dg',
);
const CHAIN = new RegExp(String.raw`^ and ${NUM}(%?) (?:bonus )?(${STAT_ALT})\b`, 'd');
const TEMPORARY_BEFORE =
  /\bnext\b|\bwithin (?:\d|⟦)|\bfor (?:\d|⟦)\S* seconds?\b|\bwhile\b|\buntil\b|\bduring\b|\bafter\b|\bupon\b/;
const TEMPORARY_AFTER =
  /\bfor (?:\d|⟦)\S* seconds?\b|\bwhile\b|\buntil\b|\bduring\b|\bdecaying\b|\bevery\b/;
const PER_STACK = /\b(?:for every|for each|per) stack\b/;

/** A plain number (a progression table cannot be a stat value). */
function plain(token: string | undefined): number | undefined {
  return token !== undefined && /^\d/.test(token) ? Number(token) : undefined;
}

interface Out {
  readonly stats: Stats;
  readonly ratios: StatRatio[];
}

function claim(ledger: Ledger | undefined, base: number, span: Span | undefined, restated = false) {
  if (span !== undefined) ledger?.claim(base + span[0], base + span[1], 'stats', restated);
}
function readGrants(sentence: string, out: Out, base: number, ledger: Ledger | undefined): void {
  for (const match of sentence.matchAll(GRANT)) {
    const before = sentence.slice(0, match.index);
    const afterAt = match.index + match[0].length;
    const after = sentence.slice(afterAt);
    if (TEMPORARY_BEFORE.test(before) || TEMPORARY_AFTER.test(after)) continue;
    const percent = match[2] === '%';
    let value = plain(match[1]);
    const valueSpan = match.indices?.[1];
    let stored: Span | undefined = valueSpan;
    const restated: Span[] = [];
    if (PER_STACK.test(before)) {
      // "For every stack, gain 5 ability power, up to 125 at maximum stacks."
      const cap = /\bup to (\d+(?:\.\d+)?)(%?)(?: [a-z ]+?)? at maximum stacks\b/d.exec(after);
      const ok = cap !== null && (cap[2] === '%') === percent;
      value = ok ? Number(cap[1]) : undefined;
      const capSpan = cap?.indices?.[1];
      stored =
        ok && capSpan !== undefined ? [afterAt + capSpan[0], afterAt + capSpan[1]] : undefined;
      if (valueSpan !== undefined) restated.push(valueSpan);
    }
    // "grants you 0.6% omnivamp, stacking up to 10 times for a total of 6%"
    const total = /\bstacking up to (\S+) times for a total of (\d+(?:\.\d+)?)(%?)/d.exec(after);
    if (total !== null && (total[3] === '%') === percent) {
      value = Number(total[2]);
      const [count, sum] = [total.indices?.[1], total.indices?.[2]];
      if (valueSpan !== undefined) restated.push(valueSpan);
      if (count !== undefined) restated.push([afterAt + count[0], afterAt + count[1]]);
      stored = sum === undefined ? undefined : [afterAt + sum[0], afterAt + sum[1]];
    }
    const key = keyOf(match[4], percent);
    if (key !== undefined && value !== undefined && out.stats[key] === undefined) {
      out.stats[key] = value;
      claim(ledger, base, stored);
      for (const span of restated) claim(ledger, base, span, true);
      // "gain 5 (+ 13% bonus AD) ability haste": the share is a conversion.
      const groupsAt = match.indices?.[3]?.[0] ?? 0;
      for (const term of ratioTerms(match[3] ?? '')) {
        const of = RATIO_SOURCES[term.key];
        if (of === undefined) continue;
        out.ratios.push({ stat: key, ratio: term.value, of });
        for (const span of term.spans) claimRatio(ledger, base + groupsAt, span);
      }
    }
    const chained = CHAIN.exec(after);
    const chainedKey = keyOf(chained?.[3], chained?.[2] === '%');
    const chainedValue = plain(chained?.[1]);
    if (
      chained !== null &&
      chainedKey !== undefined &&
      chainedValue !== undefined &&
      out.stats[chainedKey] === undefined
    ) {
      out.stats[chainedKey] = chainedValue;
      ledger?.claimGroup(base + afterAt, chained, 1, 'stats');
    }
  }
}

/** A stat list "100 bonus health, 300 bonus mana, and 30 ability power". */
function listStats(list: string): { key: ItemStatKey; value: number; span: Span }[] {
  const item = new RegExp(String.raw`(\d+(?:\.\d+)?)(%?) (?:bonus )?(${STAT_ALT})\b`, 'dg');
  return [...list.matchAll(item)].flatMap((m) => {
    const key = keyOf(m[3], m[2] === '%');
    const span = m.indices?.[1];
    return key === undefined || span === undefined ? [] : [{ key, value: Number(m[1]), span }];
  });
}

/**
 * Stats built up to a stated maximum: "gains 10 bonus health ... every
 * minute, up to 10 times, for a maximum of 100 bonus health ...", "grant 5
 * bonus mana, increased to 10 ..., up to a maximum of 360 bonus mana". The
 * maximum is stored; the steps and the count are restated by it.
 */
const BUILT_TIMES =
  /\bgains? ([^.]+?) every [a-z]+, up to (\d+) times, for a maximum of ([^.]+?)\.?$/d;
const BUILT_MAX = new RegExp(
  String.raw`\bgrants? (\d+(?:\.\d+)?) (?:bonus )?(${STAT_ALT})\b([^.]*?), up to a maximum of (\d+(?:\.\d+)?) (?:bonus )?(${STAT_ALT})\b`,
  'd',
);

function readBuilt(sentence: string, out: Out, base: number, ledger: Ledger | undefined): void {
  const times = BUILT_TIMES.exec(sentence);
  if (times !== null) {
    const steps = listStats(times[1] ?? '');
    const maxima = listStats(times[3] ?? '');
    const same =
      steps.length === maxima.length && steps.every((step, k) => step.key === maxima[k]?.key);
    if (same && maxima.every((m) => out.stats[m.key] === undefined)) {
      const stepsAt = times.indices?.[1]?.[0] ?? 0;
      const maxAt = times.indices?.[3]?.[0] ?? 0;
      for (const m of maxima) {
        out.stats[m.key] = m.value;
        claim(ledger, base + maxAt, m.span);
      }
      for (const step of steps) claim(ledger, base + stepsAt, step.span, true);
      claim(ledger, base, times.indices?.[2], true);
    }
  }
  const max = BUILT_MAX.exec(sentence);
  const key = keyOf(max?.[2], false);
  if (
    max !== null &&
    key !== undefined &&
    key === keyOf(max[5], false) &&
    out.stats[key] === undefined
  ) {
    out.stats[key] = Number(max[4]);
    claim(ledger, base, max.indices?.[4]);
    claim(ledger, base, max.indices?.[1], true);
    const middleAt = max.indices?.[3]?.[0] ?? 0;
    for (const step of (max[3] ?? '').matchAll(/\bincreased to (\d+(?:\.\d+)?)\b/dg)) {
      claim(ledger, base + middleAt, step.indices?.[1], true);
    }
  }
}

export interface ReadStats {
  readonly stats?: Stats;
  readonly statRatios?: StatRatio[];
}

/** Stats and stat conversions granted by the effect text, when stated plainly. */
export function readStats(text: string, ledger?: Ledger): ReadStats {
  const out: Out = { stats: {}, ratios: [] };
  const sentences = sentencesOf(text);
  const offsets = sentenceOffsets(sentences);
  sentences.forEach((sentence, k) => {
    const base = offsets[k] ?? 0;
    readGrants(sentence, out, base, ledger);
    readConversions(sentence, out.ratios, base, ledger);
    readBuilt(sentence, out, base, ledger);
  });
  return {
    ...(Object.keys(out.stats).length > 0 ? { stats: out.stats } : {}),
    ...(out.ratios.length > 0 ? { statRatios: out.ratios } : {}),
  };
}
