/**
 * Coverage of the legendary and boots effects by the parser (D-177): how
 * many have no value, a partial value (numbers left unread) or a full one,
 * and the unread numbers grouped by phrasing family, most frequent first,
 * so parser work goes where the most numbers are lost. Measurement only.
 */

import type { ItemEffectKind } from '@draftorb/shared';

import {
  coverageOf,
  type EffectCoverage,
  type LedgerToken,
  type TokenStatus,
} from './effect-ledger';
import type { AuditedShopItem } from './item-shop';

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

/**
 * Kinds the engine values with a game constant or a fixed share when no
 * number is parsed (`draft-value.ts`), so it does not list them as "Not valued".
 */
const COUNTER_KINDS: readonly ItemEffectKind[] = ['antiHeal', 'antiShield', 'spellShield'];

export interface CoverageEffect {
  /** "Item / effect name" (the slot when the effect has no name). */
  readonly label: string;
  readonly coverage: EffectCoverage;
  /** A counter kind the engine values without a parsed number. */
  readonly counter: boolean;
  readonly unread: readonly { readonly raw: string; readonly family: string }[];
}

export interface CoverageFamily {
  readonly family: string;
  readonly tokens: number;
  readonly effects: number;
  /** Up to three effect labels. */
  readonly examples: readonly string[];
}

export interface CoverageReport {
  readonly effects: readonly CoverageEffect[];
  readonly counts: {
    readonly total: number;
    readonly none: number;
    /** No value although the text holds unread numbers. */
    readonly noneWithUnread: number;
    /** No value but a counter kind: the engine values it, so it is not shown as "Not valued". */
    readonly noneCounter: number;
    readonly partial: number;
    readonly full: number;
  };
  readonly tokens: Readonly<Record<TokenStatus, number>>;
  readonly families: readonly CoverageFamily[];
}

/** Coverage of the legendary and boots effects of an audited shop. */
export function coverageReport(items: readonly AuditedShopItem[]): CoverageReport {
  const tokens: Record<TokenStatus, number> = {
    read: 0,
    range: 0,
    duration: 0,
    cooldown: 0,
    gold: 0,
    unread: 0,
  };
  const effects: CoverageEffect[] = [];
  for (const item of items) {
    if (item.kind !== 'legendary' && item.kind !== 'boots') continue;
    for (const { effect, ledger } of item.effects) {
      for (const token of ledger.tokens) tokens[token.status] += 1;
      effects.push({
        label: `${item.name} / ${effect.name ?? effect.slot}`,
        coverage: coverageOf(effect.valued, ledger),
        counter: effect.kinds.some((kind) => COUNTER_KINDS.includes(kind)),
        unread: ledger.tokens
          .filter((token) => token.status === 'unread')
          .map((token) => ({ raw: token.raw, family: familyOf(ledger.text, token) })),
      });
    }
  }
  const byFamily = new Map<string, { tokens: number; labels: string[] }>();
  for (const effect of effects) {
    for (const { family } of effect.unread) {
      const entry = byFamily.get(family) ?? { tokens: 0, labels: [] };
      entry.tokens += 1;
      if (!entry.labels.includes(effect.label)) entry.labels.push(effect.label);
      byFamily.set(family, entry);
    }
  }
  const families = [...byFamily.entries()]
    .map(([family, { tokens: count, labels }]) => ({
      family,
      tokens: count,
      effects: labels.length,
      examples: labels.slice(0, 3),
    }))
    .sort(
      (a, b) => b.tokens - a.tokens || b.effects - a.effects || a.family.localeCompare(b.family),
    );
  const count = (coverage: EffectCoverage): number =>
    effects.filter((effect) => effect.coverage === coverage).length;
  return {
    effects,
    counts: {
      total: effects.length,
      none: count('none'),
      noneWithUnread: effects.filter((e) => e.coverage === 'none' && e.unread.length > 0).length,
      noneCounter: effects.filter((e) => e.coverage === 'none' && e.counter).length,
      partial: count('partial'),
      full: count('full'),
    },
    tokens,
    families,
  };
}

const cell = (text: string): string => text.replace(/\|/g, '\\|');

/** The report as Markdown. */
export function formatCoverageReport(
  report: CoverageReport,
  meta: { readonly patch: string; readonly source: string },
): string {
  const { counts, tokens } = report;
  const listOf = (pick: (effect: CoverageEffect) => boolean, withUnread: boolean): string[] =>
    report.effects
      .filter(pick)
      .map((effect) =>
        withUnread
          ? `- ${effect.label}: ${effect.unread.map((u) => `${u.raw} (${u.family})`).join('; ')}`
          : `- ${effect.label}`,
      );
  return [
    `# Item effect coverage, patch ${meta.patch}`,
    '',
    `Source: \`${meta.source}\`. Legendary and boots effects of the ranked shop (melee text).`,
    '',
    '## Effects',
    '',
    '| Coverage | Effects |',
    '| --- | ---: |',
    `| No value | ${String(counts.none)} |`,
    `| of which with unread numbers | ${String(counts.noneWithUnread)} |`,
    `| of which a counter kind the engine values with a constant | ${String(counts.noneCounter)} |`,
    `| of which shown as "Not valued" by the engine | ${String(counts.none - counts.noneCounter)} |`,
    `| Partly valued (a value, numbers left unread) | ${String(counts.partial)} |`,
    `| Fully valued | ${String(counts.full)} |`,
    `| Total | ${String(counts.total)} |`,
    '',
    '## Numbers',
    '',
    '| Status | Numbers |',
    '| --- | ---: |',
    ...(Object.keys(tokens) as TokenStatus[]).map(
      (status) => `| ${status} | ${String(tokens[status])} |`,
    ),
    '',
    '## Unread numbers by phrasing family',
    '',
    '| Family | Numbers | Effects | Examples |',
    '| --- | ---: | ---: | --- |',
    ...report.families.map(
      (f) =>
        `| ${cell(f.family)} | ${String(f.tokens)} | ${String(f.effects)} | ${cell(f.examples.join('; '))} |`,
    ),
    '',
    '## Partly valued effects',
    '',
    ...listOf((e) => e.coverage === 'partial', true),
    '',
    '## No value, with unread numbers',
    '',
    ...listOf((e) => e.coverage === 'none' && e.unread.length > 0, true),
    '',
    '## No value, no unread number',
    '',
    ...listOf((e) => e.coverage === 'none' && e.unread.length === 0, false),
    '',
  ].join('\n');
}
