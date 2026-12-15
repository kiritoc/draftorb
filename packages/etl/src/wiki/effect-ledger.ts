/**
 * Accounts for every number of a rendered effect text (D-177): each plain
 * number or progression-table token is claimed by the reader that stored its
 * meaning, classified as not a value (range, duration, cooldown, gold, size), or
 * left unread. Unread numbers are what the parser does not value yet; the
 * ledger only measures, it never changes what the readers store.
 */

export type TokenStatus = 'read' | 'range' | 'duration' | 'cooldown' | 'gold' | 'size' | 'unread';

export interface LedgerToken {
  /** As written in the lower-cased text: "30%", "1.25", "⟦0⟧", "⁇". */
  readonly raw: string;
  readonly start: number;
  readonly end: number;
  status: TokenStatus;
  /** The readers that claimed a `read` token, joined with "+". */
  reader?: string;
  /**
   * The number is part of a reading but not the value stored: a per-stack
   * value and its stack count restated by the total that was stored. Changing
   * it need not change the stored value (see `effect-mutation.ts`).
   */
  restated?: boolean;
  /** A table token: keyed by a level, or by something else (stacks, distance...). */
  readonly table?: 'level' | 'other';
}

export interface EffectLedger {
  /** Lower-cased rendered text (melee holder) the token offsets refer to. */
  readonly text: string;
  readonly tokens: readonly LedgerToken[];
}

/** A number, a table token or an expression the renderer could not evaluate. */
const TOKEN = /⟦\d+⟧%?|\d+(?:\.\d+)?%?|⁇/g;

const NOT_A_VALUE: readonly (readonly [Exclude<TokenStatus, 'read' | 'unread'>, RegExp])[] = [
  ['cooldown', /^(?:-| )?seconds? cooldown\b|^s cooldown\b/],
  ['duration', /^(?:-| )?(?:seconds?|minutes?)\b/],
  ['range', /^(?:-| )?(?:units?|radius)\b|^ range\b|^ \(\+[^()]*\) units?\b/],
  ['gold', /^ gold\b/],
  // The champion's size ("15% increased size", "(+ 100% bonus size)"): changes
  // the model, never a value the engine reads.
  ['size', /^ (?:increased|bonus) size\b/],
];

export class Ledger {
  readonly tokens: LedgerToken[];

  /** `levelTables[n]` says whether the table of token `⟦n⟧` is keyed by a level. */
  constructor(
    readonly text: string,
    levelTables: readonly boolean[] = [],
  ) {
    this.tokens = [...text.matchAll(TOKEN)].map((match) => {
      const table = /^⟦(\d+)⟧/.exec(match[0])?.[1];
      return {
        raw: match[0],
        start: match.index,
        end: match.index + match[0].length,
        status: 'unread' as TokenStatus,
        ...(table === undefined
          ? {}
          : {
              table: levelTables[Number(table)] === true ? ('level' as const) : ('other' as const),
            }),
      };
    });
  }

  /**
   * Every token starting inside `[start, end)` is read by `reader` (a capture
   * group holds "12" of the token "12%"). A token two readers store is
   * claimed by both; `restated` marks a number the stored value restates.
   */
  claim(start: number, end: number, reader: string, restated = false): void {
    for (const token of this.tokens) {
      if (token.start < start || token.start >= end) continue;
      if (token.status === 'read') {
        const readers = token.reader?.split('+') ?? [];
        if (!readers.includes(reader)) token.reader = [...readers, reader].join('+');
        if (!restated) delete token.restated;
        continue;
      }
      if (token.status !== 'unread') continue;
      token.status = 'read';
      token.reader = reader;
      if (restated) token.restated = true;
    }
  }

  /** Claims capture group `group` of a match made with the `d` flag at offset `base`. */
  claimGroup(
    base: number,
    match: RegExpExecArray,
    group: number,
    reader: string,
    restated = false,
  ): void {
    const span = match.indices?.[group];
    if (span === undefined) return;
    this.claim(base + span[0], base + span[1], reader, restated);
  }

  /** Classifies the tokens no reader claimed. */
  finish(): EffectLedger {
    for (const token of this.tokens) {
      if (token.status !== 'unread') continue;
      const after = this.text.slice(token.end, token.end + 60);
      const kind = NOT_A_VALUE.find(([, pattern]) => pattern.test(after))?.[0];
      if (kind !== undefined) token.status = kind;
    }
    return { text: this.text, tokens: this.tokens };
  }
}

export type Span = readonly [number, number];

/** A value and the spans of the numbers it was read from (relative to its sentence). */
export interface Found<T> {
  readonly value: T;
  readonly spans: readonly Span[];
  /** Numbers of the reading that the stored value restates (see `LedgerToken.restated`). */
  readonly restated?: readonly Span[];
}

export const spansOf = (match: RegExpExecArray, ...groups: number[]): Span[] =>
  groups.flatMap((group) => {
    const span = match.indices?.[group];
    return span === undefined ? [] : [span];
  });

export const shift = (spans: readonly Span[], by: number): Span[] =>
  spans.map(([start, end]) => [start + by, end + by]);

export function claimSpans(
  ledger: Ledger | undefined,
  base: number,
  spans: readonly Span[],
  reader: string,
  restated = false,
): void {
  for (const [start, end] of spans) ledger?.claim(base + start, base + end, reader, restated);
}

/** Claims the value spans of a reading, then the spans it restates. */
export function claimFound(
  ledger: Ledger | undefined,
  base: number,
  found: Found<unknown>,
  reader: string,
): void {
  claimSpans(ledger, base, found.spans, reader);
  claimSpans(ledger, base, found.restated ?? [], reader, true);
}

export type EffectCoverage = 'none' | 'partial' | 'full';

/** No value; a value with numbers left unread; or every number accounted for. */
export function coverageOf(valued: boolean, ledger: EffectLedger): EffectCoverage {
  if (!valued) return 'none';
  return ledger.tokens.some((token) => token.status === 'unread') ? 'partial' : 'full';
}
