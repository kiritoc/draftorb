/**
 * Coverage of the legendary and boots effects by the parser (D-177): how
 * many have no value, a partial value (numbers left unread) or a full one,
 * the unread numbers grouped by phrasing family, most frequent first, so
 * parser work goes where the most numbers are lost, and the mutation check
 * of every claim. Measurement only.
 */

import type { ItemEffectKind } from '@draftorb/shared';

import { familyOf, isCount } from './effect-family';
import { coverageOf, type EffectCoverage, type TokenStatus } from './effect-ledger';
import { mutationCheck, type MutationVerdict } from './effect-mutation';
import type { AuditedShopItem } from './item-shop';

export { familyOf };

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
  readonly unread: readonly {
    readonly raw: string;
    readonly family: string;
    /** Counts stacks, times, charges or targets rather than an amount. */
    readonly count: boolean;
  }[];
}

export interface CoverageFamily {
  readonly family: string;
  readonly tokens: number;
  readonly effects: number;
  /** Up to three effect labels. */
  readonly examples: readonly string[];
}

export interface MutationIssue {
  readonly label: string;
  readonly raw: string;
  readonly status: TokenStatus;
  readonly reader?: string;
  readonly verdict: Exclude<MutationVerdict, 'ok' | 'skipped'>;
  readonly changed: readonly string[];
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
    /** Partly valued with at least one unread amount (not only counts). */
    readonly partialAmount: number;
    readonly full: number;
    /** Unread numbers that are counts, and the others (amounts). */
    readonly unreadCounts: number;
    readonly unreadAmounts: number;
  };
  readonly tokens: Readonly<Record<TokenStatus, number>>;
  readonly families: readonly CoverageFamily[];
  /** Tokens per mutation verdict, and every token that failed. */
  readonly mutation: {
    readonly verdicts: Readonly<Record<MutationVerdict, number>>;
    readonly issues: readonly MutationIssue[];
  };
}

/** Coverage of the legendary and boots effects of an audited shop. */
export function coverageReport(items: readonly AuditedShopItem[]): CoverageReport {
  const tokens: Record<TokenStatus, number> = {
    read: 0,
    range: 0,
    duration: 0,
    cooldown: 0,
    gold: 0,
    size: 0,
    unread: 0,
  };
  const verdicts: Record<MutationVerdict, number> = {
    ok: 0,
    inert: 0,
    leak: 0,
    unclaimed: 0,
    skipped: 0,
  };
  const issues: MutationIssue[] = [];
  const effects: CoverageEffect[] = [];
  for (const item of items) {
    if (item.kind !== 'legendary' && item.kind !== 'boots') continue;
    for (const { effect, ledger, melee } of item.effects) {
      const label = `${item.name} / ${effect.name ?? effect.slot}`;
      for (const token of ledger.tokens) tokens[token.status] += 1;
      for (const finding of mutationCheck(melee, ledger)) {
        verdicts[finding.verdict] += 1;
        if (finding.verdict === 'ok' || finding.verdict === 'skipped') continue;
        issues.push({
          label,
          raw: finding.token.raw,
          status: finding.token.status,
          ...(finding.token.reader !== undefined ? { reader: finding.token.reader } : {}),
          verdict: finding.verdict,
          changed: finding.changed,
        });
      }
      effects.push({
        label,
        coverage: coverageOf(effect.valued, ledger),
        counter: effect.kinds.some((kind) => COUNTER_KINDS.includes(kind)),
        unread: ledger.tokens
          .filter((token) => token.status === 'unread')
          .map((token) => ({
            raw: token.raw,
            family: familyOf(ledger.text, token),
            count: isCount(ledger.text, token),
          })),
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
      partialAmount: effects.filter(
        (e) => e.coverage === 'partial' && e.unread.some((u) => !u.count),
      ).length,
      full: count('full'),
      unreadCounts: effects.reduce((s, e) => s + e.unread.filter((u) => u.count).length, 0),
      unreadAmounts: effects.reduce((s, e) => s + e.unread.filter((u) => !u.count).length, 0),
    },
    tokens,
    families,
    mutation: { verdicts, issues },
  };
}

const cell = (text: string): string => text.replace(/\|/g, '\\|');

/** The report as Markdown. */
export function formatCoverageReport(
  report: CoverageReport,
  meta: { readonly patch: string; readonly source: string },
): string {
  const { counts, tokens, mutation } = report;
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
    `| of which with an unread amount | ${String(counts.partialAmount)} |`,
    `| of which with only unread counts | ${String(counts.partial - counts.partialAmount)} |`,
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
    `| of the unread: counts | ${String(counts.unreadCounts)} |`,
    `| of the unread: amounts | ${String(counts.unreadAmounts)} |`,
    '',
    '## Mutation check',
    '',
    'Each number is changed in turn and the effect read again: a claimed number must move what its reader stored and nothing else (`inert`, `leak`); a restated number may move nothing; any other number must move nothing (`unclaimed`). Tables not keyed by a level are not mutated (`skipped`).',
    '',
    '| Verdict | Numbers |',
    '| --- | ---: |',
    ...(Object.keys(mutation.verdicts) as MutationVerdict[]).map(
      (verdict) => `| ${verdict} | ${String(mutation.verdicts[verdict])} |`,
    ),
    '',
    ...mutation.issues.map(
      (i) =>
        `- ${i.verdict}: ${i.label}: ${i.raw} (${i.status}${i.reader !== undefined ? ` by ${i.reader}` : ''}) moved ${i.changed.length > 0 ? i.changed.join(', ') : 'nothing'}`,
    ),
    ...(mutation.issues.length > 0 ? [''] : []),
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
