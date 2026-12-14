/**
 * Accounts for every number of a rendered effect text (D-177): each plain
 * number or progression-table token is claimed by the reader that stored its
 * meaning, classified as not a value (range, duration, cooldown, gold), or
 * left unread. Unread numbers are what the parser does not value yet; the
 * ledger only measures, it never changes what the readers store.
 */

export type TokenStatus = 'read' | 'range' | 'duration' | 'cooldown' | 'gold' | 'unread';

export interface LedgerToken {
  /** As written in the lower-cased text: "30%", "1.25", "⟦0⟧", "⁇". */
  readonly raw: string;
  readonly start: number;
  readonly end: number;
  status: TokenStatus;
  /** The reader that claimed a `read` token. */
  reader?: string;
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
   * Every unclaimed token starting inside `[start, end)` is read by `reader`
   * (a capture group holds "12" of the token "12%").
   */
  claim(start: number, end: number, reader: string): void {
    for (const token of this.tokens) {
      if (token.status !== 'unread' || token.start < start || token.start >= end) continue;
      token.status = 'read';
      token.reader = reader;
    }
  }

  /** Claims capture group `group` of a match made with the `d` flag at offset `base`. */
  claimGroup(base: number, match: RegExpExecArray, group: number, reader: string): void {
    const span = match.indices?.[group];
    if (span === undefined) return;
    this.claim(base + span[0], base + span[1], reader);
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
): void {
  for (const [start, end] of spans) ledger?.claim(base + start, base + end, reader);
}

export type EffectCoverage = 'none' | 'partial' | 'full';

/** No value; a value with numbers left unread; or every number accounted for. */
export function coverageOf(valued: boolean, ledger: EffectLedger): EffectCoverage {
  if (!valued) return 'none';
  return ledger.tokens.some((token) => token.status === 'unread') ? 'partial' : 'full';
}
