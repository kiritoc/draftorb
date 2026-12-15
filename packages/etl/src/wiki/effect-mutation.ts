/**
 * Mutation check of the effect ledger (D-177): a claim is only as good as the
 * reader behind it. Each number of a rendered effect text is changed in turn
 * and the effect is read again.
 *
 * - A number a reader claims must change what that reader stored, and nothing
 *   another reader stored without claiming it (`inert`, `leak`).
 * - A restated number (a per-stack value under a stored total) may leave the
 *   values unchanged, but must not move another reader's value.
 * - A number no reader claims (unread, range, duration, cooldown, gold, size) must
 *   change nothing (`unclaimed`): a value that moves with it was read from it.
 *
 * Tables keyed by something other than a level hold no readable value and
 * are not mutated (`skipped`), nor are expressions the renderer could not
 * evaluate. Measurement only.
 */

import type { EffectConditions, EffectMagnitudes } from '@draftorb/shared';

import type { EffectLedger, LedgerToken } from './effect-ledger';
import { readMagnitudes } from './effect-magnitudes';
import { readConditions, readKinds } from './effect-traits';
import type { Rendered } from './wiki-markup';

export type MutationVerdict = 'ok' | 'inert' | 'leak' | 'unclaimed' | 'skipped';

export interface MutationFinding {
  readonly token: LedgerToken;
  readonly verdict: MutationVerdict;
  /** Paths of the values that changed (`magnitudes.selfHeal.min`, `conditions.healthBelow`). */
  readonly changed: readonly string[];
}

/** Readers that store a condition rather than a magnitude. */
const CONDITION_READERS = new Set(['healthBelow', 'minStat']);

interface Values {
  readonly magnitudes: EffectMagnitudes;
  readonly conditions: EffectConditions;
}

function valuesOf(rendered: Rendered): Values {
  const magnitudes = readMagnitudes(rendered);
  return {
    magnitudes,
    conditions: readConditions(rendered.text, readKinds(rendered.text, magnitudes)),
  };
}

function flatten(value: unknown, path: string, out: Map<string, string>): Map<string, string> {
  if (value !== null && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) flatten(inner, `${path}.${key}`, out);
  } else {
    out.set(path, JSON.stringify(value));
  }
  return out;
}

function changedPaths(before: Values, after: Values): string[] {
  const a = flatten(before, 'v', new Map());
  const b = flatten(after, 'v', new Map());
  const keys = new Set([...a.keys(), ...b.keys()]);
  return [...keys].filter((key) => a.get(key) !== b.get(key)).map((key) => key.slice(2));
}

/** The value paths a token's readers own. */
function ownedRoots(token: LedgerToken): string[] {
  return (token.reader ?? '')
    .split('+')
    .filter((reader) => reader !== '')
    .map((reader) =>
      CONDITION_READERS.has(reader) ? `conditions.${reader}` : `magnitudes.${reader}`,
    );
}

const under = (path: string, root: string): boolean => path === root || path.startsWith(`${root}.`);

/** A different value of the same shape: integers stay integers, a percent keeps its sign. */
function mutated(raw: string): string {
  const percent = raw.endsWith('%') ? '%' : '';
  const value = Number(percent === '' ? raw : raw.slice(0, -1));
  return `${String(value + 7)}${percent}`;
}

/**
 * Mutation findings for every token of a ledger built on the joined sentences
 * of `rendered` (the melee text of one effect).
 */
export function mutationCheck(rendered: Rendered, ledger: EffectLedger): MutationFinding[] {
  const base = valuesOf({ text: ledger.text, tables: rendered.tables });
  return ledger.tokens.map((token): MutationFinding => {
    const table = /^⟦(\d+)⟧/.exec(token.raw)?.[1];
    let next: Rendered | undefined;
    if (table !== undefined) {
      const index = Number(table);
      const curve = rendered.tables[index];
      if (curve !== undefined) {
        const tables = [...rendered.tables];
        tables[index] = { ...curve, min: curve.min + 7, max: curve.max + 7 };
        next = { text: ledger.text, tables };
      }
    } else if (token.raw !== '⁇') {
      const text = `${ledger.text.slice(0, token.start)}${mutated(token.raw)}${ledger.text.slice(token.end)}`;
      next = { text, tables: rendered.tables };
    }
    if (next === undefined) return { token, verdict: 'skipped', changed: [] };
    const changed = changedPaths(base, valuesOf(next));
    if (token.status !== 'read') {
      return { token, verdict: changed.length === 0 ? 'ok' : 'unclaimed', changed };
    }
    const roots = ownedRoots(token);
    const foreign = changed.filter((path) => !roots.some((root) => under(path, root)));
    if (foreign.length > 0) return { token, verdict: 'leak', changed };
    if (changed.length === 0 && token.restated !== true) {
      return { token, verdict: 'inert', changed };
    }
    return { token, verdict: 'ok', changed };
  });
}
