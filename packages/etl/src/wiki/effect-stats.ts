/**
 * Stats an effect grants for good ("Gain 15 ultimate haste.", "At maximum
 * stacks, gain 70 bonus magic resistance"), in the units of the item
 * `stats` record. A grant tied to a duration, a next attack or "while" is a
 * temporary buff and is not read as a stat.
 */

import type { EffectMagnitudes, ItemStatKey } from '@draftorb/shared';

import { NUM, sentencesOf } from './effect-patterns';

type Stats = NonNullable<EffectMagnitudes['stats']>;

/** Phrase, key for a flat value, key for a percent value (longest phrases first). */
const STAT_PHRASES: readonly (readonly [
  string,
  ItemStatKey | undefined,
  ItemStatKey | undefined,
])[] = [
  ['heal and shield power', undefined, 'healShieldPower'],
  ['ultimate haste', 'ultimateHaste', undefined],
  ['ability haste', 'abilityHaste', undefined],
  ['ability power', 'ap', undefined],
  ['attack damage', 'ad', undefined],
  ['magic resistance', 'mr', undefined],
  ['armor penetration', undefined, 'armorPenPct'],
  ['magic penetration', 'magicPenFlat', 'magicPenPct'],
  ['critical strike chance', undefined, 'crit'],
  ['attack speed', undefined, 'attackSpeed'],
  ['movement speed', 'moveSpeedFlat', 'moveSpeedPct'],
  ['slow resist', undefined, 'slowResist'],
  ['life steal', undefined, 'lifeSteal'],
  ['lethality', 'lethality', undefined],
  ['omnivamp', undefined, 'omnivamp'],
  ['tenacity', 'tenacity', 'tenacity'],
  ['health', 'hp', undefined],
  ['armor', 'armor', undefined],
  ['mana', 'mana', undefined],
  ['ap', 'ap', undefined],
  ['ad', 'ad', undefined],
];
const STAT_ALT = STAT_PHRASES.map(([phrase]) => phrase).join('|');

const GRANT = new RegExp(
  String.raw`\b(?:gains?|grants? you)\s+${NUM}(%?) (?:bonus )?(${STAT_ALT})\b`,
  'g',
);
const CHAIN = new RegExp(String.raw`^ and ${NUM}(%?) (?:bonus )?(${STAT_ALT})\b`);
const TEMPORARY_BEFORE =
  /\bnext\b|\bwithin (?:\d|⟦)|\bfor (?:\d|⟦)\S* seconds?\b|\bwhile\b|\buntil\b|\bduring\b|\bafter\b|\bupon\b/;
const TEMPORARY_AFTER =
  /\bfor (?:\d|⟦)\S* seconds?\b|\bwhile\b|\buntil\b|\bduring\b|\bdecaying\b|\bevery\b/;
const PER_STACK = /\b(?:for every|for each|per) stack\b/;

function keyOf(phrase: string | undefined, percent: boolean): ItemStatKey | undefined {
  const entry = STAT_PHRASES.find(([p]) => p === phrase);
  return entry === undefined ? undefined : percent ? entry[2] : entry[1];
}

/** A plain number (a progression table cannot be a stat value). */
function plain(token: string | undefined): number | undefined {
  return token !== undefined && /^\d/.test(token) ? Number(token) : undefined;
}

function readSentence(sentence: string, stats: Stats): void {
  for (const match of sentence.matchAll(GRANT)) {
    const before = sentence.slice(0, match.index);
    const after = sentence.slice(match.index + match[0].length);
    if (TEMPORARY_BEFORE.test(before) || TEMPORARY_AFTER.test(after)) continue;
    const percent = match[2] === '%';
    let value = plain(match[1]);
    if (PER_STACK.test(before)) {
      // "For every stack, gain 5 ability power, up to 125 at maximum stacks."
      const cap = /\bup to (\d+(?:\.\d+)?)(%?)(?: [a-z ]+?)? at maximum stacks\b/.exec(after);
      value = cap !== null && (cap[2] === '%') === percent ? Number(cap[1]) : undefined;
    }
    // "grants you 0.6% omnivamp, stacking up to 10 times for a total of 6%"
    const total = /\bstacking up to \S+ times for a total of (\d+(?:\.\d+)?)(%?)/.exec(after);
    if (total !== null && (total[2] === '%') === percent) value = Number(total[1]);
    const key = keyOf(match[3], percent);
    if (key !== undefined && value !== undefined && stats[key] === undefined) stats[key] = value;
    const chained = CHAIN.exec(after);
    const chainedKey = keyOf(chained?.[3], chained?.[2] === '%');
    const chainedValue = plain(chained?.[1]);
    if (chainedKey !== undefined && chainedValue !== undefined && stats[chainedKey] === undefined) {
      stats[chainedKey] = chainedValue;
    }
  }
}

/** Stats granted by the effect text, or undefined when none is stated plainly. */
export function readStats(text: string): Stats | undefined {
  const stats: Stats = {};
  for (const sentence of sentencesOf(text)) readSentence(sentence, stats);
  return Object.keys(stats).length > 0 ? stats : undefined;
}
