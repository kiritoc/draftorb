/**
 * Stats an effect grants for a stated time (D-177): "grants you 15% omnivamp
 * for 8 seconds", "you first gain 100 bonus health for 5 seconds",
 * "grants you and them 40 ability power ... for 6 seconds", "... until the
 * end of combat". The duration is part of the reading: a grant without one
 * ("while moving", "your next attack gains") is not a buff.
 *
 * The duration is read after the granted list ("... for 8 seconds"), right
 * before the grant ("for 6 seconds, granting ..."), or, for "during which" and
 * "while empowered", from the only duration stated earlier in the effect.
 * My own percent movement speed is left to `moveSpeed`; for allies it is a
 * buff of its own.
 */

import type { Buff, EffectMagnitudes, ItemStatKey, Scaled } from '@draftorb/shared';

import type { Ledger, Span } from './effect-ledger';
import { NUM } from './effect-patterns';
import { STAT_ALT, keyOf } from './effect-stat-phrases';
import type { Reader } from './effect-values';

type Buffs = NonNullable<EffectMagnitudes['buffs']>;
type To = Buff['to'];

const ANCHOR = /\b(?:also )?(?:gains?|grants?|granting)\b/g;
const RECIPIENT =
  /^ (you and them|you and (?:all |nearby )?(?:allied champions|allies)(?: within (?:\d+|⟦\d+⟧) units)?|you|them)\b/;
/** Where a granted list stops. */
const CLAUSE_END =
  / for (?:\d|⟦)| until the end of combat\b|[.;]| \((?!\+)| on-(?:hit|attack)\b| while\b| decaying\b| every\b|, stacking\b| that\b| at (?:\d|⟦|maximum)| if\b| when\b| against\b/;
const ELEMENT = new RegExp(
  String.raw`^${NUM}(%?)((?:\s*\(\+[^()]*\))*) (?:bonus |total )*(${STAT_ALT})$`,
  'd',
);
const AFTER_DURATION = new RegExp(String.raw`^ for ${NUM} seconds?\b`, 'd');
const UNTIL_COMBAT_END = /^ until the end of combat\b/;
const BEFORE_DURATION = new RegExp(String.raw`\bfor ${NUM} seconds?, $`, 'd');
const BACK_REFERENCE = /\b(?:during which|while empowered|over the same duration)\b/;
const DURATION = new RegExp(String.raw`\bfor ${NUM} seconds?\b`, 'dg');
const TOTAL = new RegExp(
  String.raw`^, stacking up to (\S+) times for a total of ${NUM}(%?) (?:bonus )?(${STAT_ALT})\b`,
  'd',
);

function recipientBefore(before: string): To {
  if (/\byou and (?:nearby |all )?(?:allied champions|allies)\b[^,.;]*$/.test(before)) {
    return 'selfAndAllies';
  }
  if (/\b(?:allied champions|allies)\b[^,.;]*$/.test(before)) return 'allies';
  if (/\b(?:enhances?|empowers?) you and them\b[^.;]*$/.test(before)) return 'selfAndAllies';
  return 'self';
}

function toOf(named: string | undefined, before: string): To {
  if (named === undefined) return recipientBefore(before);
  if (named === 'you') return 'self';
  if (named === 'them') return 'allies';
  return 'selfAndAllies';
}

interface Duration {
  readonly seconds?: number;
  readonly untilCombatEnd?: true;
  /** Span of the duration number in the joined text (absent for "until the end of combat"). */
  readonly span?: Span;
  /** End of the duration phrase when it follows the list, in the joined text. */
  readonly end: number;
}

const seconds = (token: string | undefined): number | undefined =>
  token !== undefined && /^\d/.test(token) ? Number(token) : undefined;

/**
 * The duration of a grant. Offsets: `sentenceAt` is the sentence in the
 * joined `text`, `before` the sentence up to the grant, `afterAt` where the
 * granted list ends.
 */
function durationOf(
  text: string,
  sentenceAt: number,
  before: string,
  afterAt: number,
): Duration | undefined {
  const afterClause = text.slice(afterAt);
  const after = AFTER_DURATION.exec(afterClause);
  const value = seconds(after?.[1]);
  const span = after?.indices?.[1];
  if (after !== null && value !== undefined && span !== undefined) {
    return {
      seconds: value,
      span: [afterAt + span[0], afterAt + span[1]],
      end: afterAt + after[0].length,
    };
  }
  const until = UNTIL_COMBAT_END.exec(afterClause);
  if (until !== null) return { untilCombatEnd: true, end: afterAt + until[0].length };
  const lead = BEFORE_DURATION.exec(before);
  const leadValue = seconds(lead?.[1]);
  const leadSpan = lead?.indices?.[1];
  if (leadValue !== undefined && leadSpan !== undefined) {
    return {
      seconds: leadValue,
      span: [sentenceAt + leadSpan[0], sentenceAt + leadSpan[1]],
      end: afterAt,
    };
  }
  if (!BACK_REFERENCE.test(before)) return undefined;
  // "during which", "while empowered": the one duration stated earlier.
  const earlier = [...text.slice(0, sentenceAt + before.length).matchAll(DURATION)];
  const values = new Set(earlier.map((m) => m[1]));
  const only = earlier[0];
  const onlyValue = seconds(only?.[1]);
  const onlySpan = only?.indices?.[1];
  if (values.size !== 1 || onlyValue === undefined || onlySpan === undefined) return undefined;
  return { seconds: onlyValue, span: [onlySpan[0], onlySpan[1]], end: afterAt };
}

interface Granted {
  readonly key: ItemStatKey;
  readonly value: Scaled;
  readonly span: Span;
}

function grantedList(clause: string, clauseAt: number, reader: Reader): Granted[] {
  const out: Granted[] = [];
  let at = 0;
  for (const part of clause.split(/(, and |, | and )/)) {
    const element = ELEMENT.exec(part);
    const key = keyOf(element?.[4], element?.[2] === '%');
    const value = reader.scaled(element?.[1]);
    const span = element?.indices?.[1];
    if (key !== undefined && value !== undefined && span !== undefined) {
      out.push({ key, value, span: [clauseAt + at + span[0], clauseAt + at + span[1]] });
    }
    at += part.length;
  }
  return out;
}

function merge(buffs: Buffs, buff: Buff): void {
  const same = buffs.find(
    (b) =>
      b.to === buff.to && b.seconds === buff.seconds && b.untilCombatEnd === buff.untilCombatEnd,
  );
  if (same === undefined) {
    buffs.push(buff);
    return;
  }
  for (const [key, value] of Object.entries(buff.stats) as [ItemStatKey, Scaled][]) {
    same.stats[key] ??= value;
  }
}

/**
 * The timed stat grants of an effect, from its lower-cased sentences (offsets
 * in their join, which the ledger is built on).
 */
export function readBuffs(
  sentences: readonly string[],
  offsets: readonly number[],
  reader: Reader,
  ledger?: Ledger,
): Buffs | undefined {
  const text = sentences.join(' ');
  const buffs: Buffs = [];
  sentences.forEach((sentence, k) => {
    const sentenceAt = offsets[k] ?? 0;
    for (const anchor of sentence.matchAll(ANCHOR)) {
      readGrant(
        text,
        sentenceAt,
        sentence.slice(0, anchor.index),
        sentenceAt + anchor.index + anchor[0].length,
      );
    }
  });
  return buffs.length > 0 ? buffs : undefined;

  function readGrant(text: string, sentenceAt: number, before: string, verbEnd: number): void {
    // Allied minions gaining resistances are not allied champions.
    if (/\bminions?\b[^,.;]*$/.test(before)) return;
    let at = verbEnd;
    const named = RECIPIENT.exec(text.slice(at));
    if (named !== null) at += named[0].length;
    if (text[at] !== ' ') return;
    at += 1;
    const rest = text.slice(at);
    const end = CLAUSE_END.exec(rest)?.index ?? rest.length;
    const granted = grantedList(rest.slice(0, end), at, reader);
    if (granted.length === 0) return;
    const duration = durationOf(text, sentenceAt, before, at + end);
    if (duration === undefined) return;
    const to = toOf(named?.[1], before);
    const claims: { span: Span; restated: boolean }[] = [];
    // "8% bonus attack speed for 4 seconds, stacking up to 4 times for a total of 32%".
    const tail = TOTAL.exec(text.slice(duration.end));
    const first = granted[0];
    if (tail !== null && granted.length === 1 && first !== undefined) {
      const totalKey = keyOf(tail[4], tail[3] === '%');
      const total = reader.scaled(tail[2]);
      const totalSpan = tail.indices?.[2];
      const countSpan = tail.indices?.[1];
      if (totalKey === first.key && total !== undefined && totalSpan !== undefined) {
        const tailAt = duration.end;
        granted[0] = {
          ...first,
          value: total,
          span: [tailAt + totalSpan[0], tailAt + totalSpan[1]],
        };
        claims.push({ span: first.span, restated: true });
        if (countSpan !== undefined) {
          claims.push({ span: [tailAt + countSpan[0], tailAt + countSpan[1]], restated: true });
        }
      }
    }
    const timing = {
      ...(duration.seconds !== undefined ? { seconds: duration.seconds } : {}),
      ...(duration.untilCombatEnd === true ? { untilCombatEnd: true as const } : {}),
    };
    const own: Buff['stats'] = {};
    const alliesSpeed: Buff['stats'] = {};
    for (const { key, value, span } of granted) {
      // My percent movement speed is `moveSpeed`; allies get theirs here.
      if (key === 'moveSpeedPct') {
        if (to === 'self') continue;
        alliesSpeed[key] = value;
      } else own[key] = value;
      claims.push({ span, restated: false });
    }
    if (Object.keys(own).length > 0) merge(buffs, { stats: own, ...timing, to });
    if (Object.keys(alliesSpeed).length > 0) {
      merge(buffs, { stats: alliesSpeed, ...timing, to: 'allies' });
    }
    if (claims.some((c) => !c.restated)) {
      for (const { span, restated } of claims) ledger?.claim(span[0], span[1], 'buffs', restated);
      if (duration.span !== undefined) ledger?.claim(duration.span[0], duration.span[1], 'buffs');
    }
  }
}
