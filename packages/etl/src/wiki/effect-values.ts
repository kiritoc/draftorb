/** Number helpers shared by the effect magnitude readers. */

import type { Scaled } from '@draftorb/shared';

import type { Rendered } from './wiki-markup';

export const NONE = (value: number): Scaled => ({ min: value, max: value, by: 'none' });
export const fraction = (percent: string | undefined): number | undefined =>
  percent === undefined ? undefined : Math.round((Number(percent) / 100) * 1e6) / 1e6;

export class Reader {
  constructor(private readonly tables: Rendered['tables']) {}

  /** A number or a level table; undefined for a table keyed by something else. */
  scaled(token: string | undefined): Scaled | undefined {
    if (token === undefined) return undefined;
    const table = /^⟦(\d+)⟧$/.exec(token);
    if (table === null) return NONE(Number(token));
    return this.tables[Number(table[1])];
  }
}

/** A table keyed by "the target's level" is my level when I am the target. */
export function forSelf(value: Scaled): Scaled {
  return value.by === 'targetLevel' ? { ...value, by: 'level' } : value;
}
