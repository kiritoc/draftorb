/**
 * The phrasing family of a number left unread (D-177): the local wording
 * around it with numbers as N ("N% tenacity", "ratio (+ N% bonus armor)",
 * "count: N stacks"), so unread numbers can be grouped across effects.
 */

import type { LedgerToken } from './effect-ledger';

const STOP = new Set([
  'after',
  'against',
  'and',
  'as',
  'at',
  'by',
  'capped',
  'during',
  'every',
  'for',
  'from',
  'if',
  'in',
  'on',
  'or',
  'over',
  'per',
  'that',
  'to',
  'until',
  'when',
  'which',
  'while',
  'with',
  'within',
]);

/** Up to `max` words of `text` before punctuation, a number or a stop word. */
function unit(text: string, max = 4): string {
  const words: string[] = [];
  for (const word of text.trimStart().split(' ')) {
    if (words.length >= max || STOP.has(word)) break;
    const clean = /^[a-z'-]+/.exec(word)?.[0];
    if (clean === undefined) break;
    words.push(clean);
    if (clean !== word) break;
  }
  return words.join(' ');
}

const numbersAsN = (text: string): string =>
  text.replace(/⟦\d+⟧|\d+(?:\.\d+)?/g, 'N').replace(/\s+/g, ' ');

const COUNT = /^ (?:[a-z-]+ ){0,2}?(times|stacks?|charges?|targets?|enemies|rockets|attacks)\b/;
/** The rest of the sentence gives each counted target the damage. */
const PER_TARGET_DAMAGE = /^[^.]*?\b(?:each dealing|dealing the same damage)\b/;

/**
 * The token counts something (stacks, times, charges, targets, attacks) or
 * caps a stack count ("generates energize stacks, up to 100"), rather than
 * being an amount of health, damage or a stat. Counts are the mechanism of a
 * stacking effect; an unread count leaves no value missing on its own.
 */
export function isCount(text: string, token: LedgerToken): boolean {
  const family = familyOf(text, token);
  // A count of targets that each take the damage ("bolts at up to 2 enemies,
  // each dealing ...", "strike up to 4 targets, dealing the same damage")
  // multiplies that damage: an amount, not the mechanism of a stack.
  if (
    /count: N (?:targets?|enemies)$/.test(family) &&
    PER_TARGET_DAMAGE.test(text.slice(token.end))
  ) {
    return false;
  }
  // A number inside a ratio group ("(+ 3 per stack)") is an amount per stack.
  if (/^(?:\[non-level table\] )?count: /.test(family)) return true;
  return /\bstacks?,? up to $/.test(text.slice(Math.max(0, token.start - 40), token.start));
}

/** A phrasing family of an unread token: the local wording around it, numbers as N. */
export function familyOf(text: string, token: LedgerToken): string {
  const prefix = token.table === 'other' ? '[non-level table] ' : '';
  const before = text.slice(0, token.start);
  const after = text.slice(token.end);
  const percent = token.raw.endsWith('%') ? '%' : '';
  const open = before.lastIndexOf('(+');
  if (open >= 0 && !before.slice(open).includes(')')) {
    const close = text.indexOf(')', token.end);
    if (close >= 0) return `${prefix}ratio ${numbersAsN(text.slice(open, close + 1))}`;
  }
  const count = percent === '' ? COUNT.exec(after) : null;
  if (count?.[1] !== undefined) return `${prefix}count: N ${count[1]}`;
  if (percent === '%' && after.startsWith(' of ')) {
    const of = unit(after.slice(4), 5);
    if (of !== '') return `${prefix}N% of ${of}`;
  }
  const words = unit(after);
  if (/\bequal to $/.test(before) && words !== '') return `${prefix}equal to N${percent} ${words}`;
  if (words !== '') return `${prefix}N${percent} ${words}`;
  const by = /((?:[a-z'-]+ ){1,3})by $/.exec(before);
  if (by?.[1] !== undefined) return `${prefix}${by[1]}by N${percent}`;
  const lead = /((?:[a-z'-]+ ){1,2})$/.exec(before);
  if (lead?.[1] !== undefined) return `${prefix}${lead[1]}N${percent}`;
  return `${prefix}N${percent} (no unit)`;
}
