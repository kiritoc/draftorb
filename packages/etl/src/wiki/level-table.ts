/**
 * Reads the wiki's progression tables (`{{pp}}`, `{{pplevel}}`, `{{rd|..|pp=true}}`)
 * into a `Scaled` value: the value at level 1 and at level 18.
 *
 * Row syntax (Template:Pp documentation): values and levels are `;`-separated
 * segments; `A to B` fills linearly, `for N` fixes its column count, `by S`
 * steps by S, a lone `A to B` fills the columns left (18 by default), and a
 * formula in `x` is evaluated with x = column index (1-based). A table whose
 * scaling variable is not a level (stacks, distance, health...) yields
 * `undefined`: the caller must not invent a level curve for it.
 */

import type { Scaled } from '@draftorb/shared';

const DEFAULT_COLUMNS = 18;
const MAX_LEVEL = 18;

/**
 * Safe arithmetic on numbers, `+ - * /`, parentheses and an optional `x`.
 * Never evaluates code; returns undefined on anything else.
 */
export function evaluate(expression: string, x?: number): number | undefined {
  const tokens = expression.replace(/\s+/g, '').match(/\d+(?:\.\d+)?|[-+*/()x]|./g) ?? [];
  let i = 0;
  const peek = (): string | undefined => tokens[i];
  const factor = (): number | undefined => {
    const token = tokens[i++];
    if (token === undefined) return undefined;
    if (token === '-') {
      const value = factor();
      return value === undefined ? undefined : -value;
    }
    if (token === '(') {
      const value = sum();
      return tokens[i++] === ')' ? value : undefined;
    }
    if (token === 'x') return x;
    return /^\d/.test(token) ? Number(token) : undefined;
  };
  const product = (): number | undefined => {
    let value = factor();
    while (value !== undefined && (peek() === '*' || peek() === '/')) {
      const op = tokens[i++];
      const right = factor();
      if (right === undefined) return undefined;
      value = op === '*' ? value * right : value / right;
    }
    return value;
  };
  const sum = (): number | undefined => {
    let value = product();
    while (value !== undefined && (peek() === '+' || peek() === '-')) {
      const op = tokens[i++];
      const right = product();
      if (right === undefined) return undefined;
      value = op === '+' ? value + right : value - right;
    }
    return value;
  };
  if (tokens.length === 0) return undefined;
  const value = sum();
  return i === tokens.length && value !== undefined && Number.isFinite(value) ? value : undefined;
}

interface Segment {
  /** Columns this segment fills; undefined = fills what the row leaves. */
  readonly size: number | undefined;
  readonly fill: (columns: number) => number[] | undefined;
}

function linear(from: number, to: number, columns: number): number[] {
  if (columns === 1) return [from];
  return Array.from({ length: columns }, (_, k) => from + ((to - from) * k) / (columns - 1));
}

function parseSegment(text: string, alone: boolean): Segment | undefined {
  if (/\bthen\b/.test(text)) return undefined;
  const range = /^(.+?)\s+to\s+(.+?)(?:\s+(for|by)\s+(.+))?$/.exec(text);
  if (range?.[1] !== undefined && range[2] !== undefined) {
    const from = evaluate(range[1]);
    const to = evaluate(range[2]);
    if (from === undefined || to === undefined) return undefined;
    if (range[3] === 'by') {
      const step = evaluate(range[4] ?? '');
      if (step === undefined || step === 0 || (to - from) / step < 0) return undefined;
      const size = Math.floor((to - from) / step + 1e-9) + 1;
      return { size, fill: () => Array.from({ length: size }, (_, k) => from + step * k) };
    }
    const size = range[3] === 'for' ? evaluate(range[4] ?? '') : undefined;
    if (size !== undefined && (!Number.isInteger(size) || size < 1)) return undefined;
    return { size, fill: (columns) => linear(from, to, columns) };
  }
  if (/x/.test(text)) {
    // A formula in x only when it is the whole row: x is then the column index.
    if (!alone) return undefined;
    const formula = /^(.+?)(?:\s+for\s+(\d+))?$/.exec(text);
    const body = formula?.[1] ?? '';
    const size = formula?.[2] === undefined ? undefined : Number(formula[2]);
    return {
      size,
      fill: (columns) => {
        const out: number[] = [];
        for (let column = 1; column <= columns; column += 1) {
          const value = evaluate(body, column);
          if (value === undefined) return undefined;
          out.push(value);
        }
        return out;
      },
    };
  }
  const value = evaluate(text);
  return value === undefined ? undefined : { size: 1, fill: () => [value] };
}

function parseRow(row: string): Segment[] | undefined {
  const parts = row
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part !== '');
  if (parts.length === 0) return undefined;
  const segments = parts.map((part) => parseSegment(part, parts.length === 1));
  if (segments.some((segment) => segment === undefined)) return undefined;
  const list = segments as Segment[];
  return list.filter((segment) => segment.size === undefined).length > 1 ? undefined : list;
}

function fixedSize(row: readonly Segment[]): number | undefined {
  if (row.some((segment) => segment.size === undefined)) return undefined;
  return row.reduce((total, segment) => total + (segment.size ?? 0), 0);
}

function expand(row: readonly Segment[], columns: number): number[] | undefined {
  const known = row.reduce((total, segment) => total + (segment.size ?? 0), 0);
  const out: number[] = [];
  for (const segment of row) {
    const size = segment.size ?? columns - known;
    if (size < 1) return undefined;
    const values = segment.fill(size);
    if (values === undefined || values.length !== size) return undefined;
    out.push(...values);
  }
  return out.length === columns ? out : undefined;
}

const round = (value: number): number => Math.round(value * 1e4) / 1e4;

/** Which level a table is keyed by, from its `type` / `label1` argument. */
export function levelBasis(label: string | undefined): Scaled['by'] | undefined {
  const text = (label ?? '')
    .replace(/'{2,}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .trim()
    .toLowerCase();
  if (text === '' || /^(?:the )?(?:champion's |your )?level$/.test(text)) return 'level';
  if (/^(?:the )?target's level$/.test(text)) return 'targetLevel';
  return undefined;
}

/**
 * The value at level 1 and level 18 of a level table, or undefined when the
 * table is not keyed by a level or cannot be read.
 */
export function parseLevelTable(
  valuesRow: string,
  levelsRow: string | undefined,
  label: string | undefined,
): Scaled | undefined {
  const by = levelBasis(label);
  if (by === undefined) return undefined;
  const values = parseRow(valuesRow);
  const levels = levelsRow === undefined || levelsRow.trim() === '' ? [] : parseRow(levelsRow);
  if (values === undefined || levels === undefined) return undefined;
  const sizes = [fixedSize(values), levels.length === 0 ? undefined : fixedSize(levels)];
  const [valuesSize, levelsSize] = sizes;
  if (valuesSize !== undefined && levelsSize !== undefined && valuesSize !== levelsSize) {
    return undefined;
  }
  const columns = valuesSize ?? levelsSize ?? DEFAULT_COLUMNS;
  const valueList = expand(values, columns);
  const levelList =
    levels.length === 0
      ? Array.from({ length: columns }, (_, k) => k + 1)
      : expand(levels, columns);
  if (valueList === undefined || levelList === undefined) return undefined;
  // A level row must be ascending whole levels starting at 1.
  if (levelList[0] !== 1) return undefined;
  for (let k = 0; k < levelList.length; k += 1) {
    const level = levelList[k] ?? NaN;
    if (!Number.isInteger(Math.round(level * 1e6) / 1e6) || level > 41) return undefined;
    if (k > 0 && level <= (levelList[k - 1] ?? Infinity)) return undefined;
  }
  let last = 0;
  for (let k = 0; k < levelList.length; k += 1)
    if ((levelList[k] ?? Infinity) <= MAX_LEVEL) last = k;
  const min = valueList[0];
  const max = valueList[last];
  if (min === undefined || max === undefined) return undefined;
  return { min: round(min), max: round(max), by };
}
