/**
 * Renders the wiki markup of `Module:ItemData/data` to plain text for one
 * holder type, keeping what the magnitude reader needs:
 *
 * - `{{rd|A|B}}` keeps A for melee holders and B for ranged ones.
 * - Progression tables (`{{pp}}`, `{{pplevel}}`, `{{rd|..|pp=true}}`) become a
 *   `⟦n⟧` token; `tables[n]` holds the level curve, or undefined when the
 *   table is keyed by something else than a level.
 * - `{{ft|A|B}}` keeps B: the alternate branch spells out totals and computed
 *   numbers ("150 total magic damage over the duration"), the default one
 *   often gives per-tick values or ratios of another number ("10% of that
 *   amount").
 * - `{{fd|1.5}}`, `{{ap|30/4}}` become numbers; wrappers (`as`, `tt`, `tip`,
 *   `stil`, icons, links) become their visible text, so "{{fd|1.5}}%" reads
 *   "1.5%".
 */

import type { Scaled } from '@draftorb/shared';

import { evaluate, parseLevelTable } from './level-table';

export type Holder = 'melee' | 'ranged';

export interface Rendered {
  readonly text: string;
  /** Level curves of the `⟦n⟧` tokens; undefined = not keyed by a level. */
  readonly tables: readonly (Scaled | undefined)[];
}

/** `#vardefine` values, shared by the slots of one item (defined in an earlier slot). */
export type WikiVars = Map<string, string>;

interface Context {
  readonly holder: Holder;
  readonly tables: (Scaled | undefined)[];
  readonly vars: WikiVars;
}

interface Call {
  readonly name: string;
  readonly positional: readonly string[];
  readonly named: Readonly<Record<string, string>>;
}

/** Index of the `}}`/`]]` closing the bracket opened at `start`, or -1. */
function closing(source: string, start: number): number {
  let depth = 0;
  for (let i = start; i < source.length - 1; i += 1) {
    const pair = source.slice(i, i + 2);
    if (pair === '{{' || pair === '[[') {
      depth += 1;
      i += 1;
    } else if (pair === '}}' || pair === ']]') {
      depth -= 1;
      i += 1;
      if (depth === 0) return i - 1;
    }
  }
  return -1;
}

/** Splits on `|` outside nested templates and links. */
function splitTop(inner: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < inner.length; i += 1) {
    const pair = inner.slice(i, i + 2);
    if (pair === '{{' || pair === '[[') {
      depth += 1;
      i += 1;
    } else if (pair === '}}' || pair === ']]') {
      depth -= 1;
      i += 1;
    } else if (inner[i] === '|' && depth === 0) {
      parts.push(inner.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(inner.slice(from));
  return parts;
}

function parseCall(inner: string): Call {
  const [head = '', ...rest] = splitTop(inner);
  // Parser functions: `{{#var:name}}`, `{{#vardefineecho:name|value}}`.
  const colon = head.trim().startsWith('#') ? head.indexOf(':') : -1;
  const name = (colon >= 0 ? head.slice(0, colon) : head).trim().toLowerCase();
  const args = colon >= 0 ? [head.slice(colon + 1), ...rest] : rest;
  const positional: string[] = [];
  const named: Record<string, string> = {};
  for (const arg of args) {
    const match = /^\s*([A-Za-z][\w ]*?)\s*=([\s\S]*)$/.exec(arg);
    if (
      match?.[1] !== undefined &&
      match[2] !== undefined &&
      !arg.slice(0, arg.indexOf('=')).includes('{{')
    ) {
      named[match[1].toLowerCase()] = match[2].trim();
    } else {
      positional.push(arg);
    }
  }
  return { name, positional, named };
}

function formatNumber(value: number): string {
  return String(Math.round(value * 1e4) / 1e4);
}

function table(ctx: Context, values: string, call: Call): string {
  const levels = call.named['levels'] ?? (call.name === 'rd' ? undefined : call.positional[1]);
  const basis =
    call.named['type'] ??
    call.named['label1'] ??
    (call.named['pp'] === 'level' ? 'level' : undefined);
  const index = ctx.tables.length;
  ctx.tables.push(
    parseLevelTable(
      render(values, ctx),
      levels === undefined ? undefined : render(levels, ctx),
      basis,
    ),
  );
  // `key` is the unit of the values row (`key1` belongs to the levels row).
  const key = call.named['key'];
  return `⟦${String(index)}⟧${key === '%' ? '%' : ''}`;
}

function template(call: Call, ctx: Context): string {
  const arg = (k: number): string => render(call.positional[k] ?? '', ctx);
  switch (call.name) {
    case 'rd': {
      const chosen = call.positional[ctx.holder === 'melee' ? 0 : 1] ?? call.positional[0] ?? '';
      if (call.named['pp'] !== undefined || call.named['levels'] !== undefined) {
        return table(ctx, chosen, call);
      }
      return render(chosen, ctx);
    }
    case 'pp':
    case 'pplevel':
      return table(ctx, call.positional[0] ?? '', call);
    case 'ft':
      return ` ${call.positional.length > 1 ? arg(1) : arg(0)} `;
    case 'as':
    case 'tt':
    case 'fd':
      return arg(0);
    case 'ap': {
      const value = evaluate(arg(0));
      // An expression we cannot evaluate must not leave a readable number behind.
      return value === undefined ? '⁇' : formatNumber(value);
    }
    case 'g':
      return `${arg(0)} gold`;
    case 'bug':
      return '';
    case 'degree':
      return '°';
    case '#vardefineecho':
    case '#vardefine': {
      const value = arg(1);
      ctx.vars.set(arg(0).trim(), value);
      return call.name === '#vardefine' ? '' : value;
    }
    case '#var':
      return ctx.vars.get(arg(0).trim()) ?? '⁇';
    default:
      // Keyword and icon templates (`tip`, `stil`, `ii`, `ui`...): the shown
      // text is the second argument when given, else the keyword itself.
      if (call.named['icononly'] === 'true') return '';
      return call.positional.length > 1 ? arg(1) : arg(0);
  }
}

function render(source: string, ctx: Context): string {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const pair = source.slice(i, i + 2);
    if (pair === '{{' || pair === '[[') {
      const end = closing(source, i);
      if (end < 0) {
        out += source.slice(i);
        break;
      }
      const inner = source.slice(i + 2, end);
      if (pair === '{{') {
        out += template(parseCall(inner), ctx);
      } else {
        const parts = splitTop(inner);
        const target = parts[0] ?? '';
        out += /^\s*(?:file|image|category):/i.test(target)
          ? ''
          : render(parts[parts.length - 1] ?? '', ctx);
      }
      i = end + 2;
    } else {
      out += source[i];
      i += 1;
    }
  }
  return out;
}

/** Plain text of a markup string for one holder type. */
export function renderMarkup(markup: string, holder: Holder, vars: WikiVars = new Map()): Rendered {
  const ctx: Context = { holder, tables: [], vars };
  const text = render(markup, ctx)
    .replace(/'{2,}/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { text, tables: ctx.tables };
}
