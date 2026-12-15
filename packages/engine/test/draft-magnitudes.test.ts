/**
 * One source of truth for what the draft value model reads (D-177 phase 2):
 * every magnitude path of shop schema v3 is either modelled (with the terms
 * it feeds) or on the "not modelled" list with a reason, never both, never
 * neither. The paths are enumerated from the shared schemas, so a field
 * added to the schema fails here until it is placed.
 */
import { describe, expect, it } from 'vitest';

import {
  ITEM_STAT_KEYS,
  RATIO_KEYS,
  STAT_SOURCES,
  amountSchema,
  buffSchema,
  effectMagnitudesSchema,
  statRatioSchema,
  type EffectMagnitudes,
} from '@draftorb/shared';

import {
  MODELLED_MAGNITUDES,
  NOT_MODELLED_MAGNITUDES,
  VALUE_TERMS,
  modelValues,
  notModelledParts,
} from '../src/index.js';

/** Keys of an object schema, through `.optional()` (zod objects expose `shape`). */
const keysOf = (schema: unknown): string[] => {
  const s = schema as { unwrap?: () => unknown; shape?: Record<string, unknown> };
  const inner = (typeof s.unwrap === 'function' ? s.unwrap() : s) as { shape?: object };
  return inner.shape === undefined ? [] : Object.keys(inner.shape);
};
const shape = effectMagnitudesSchema.shape;

/** Every magnitude path of the schema, as the registry names them. */
const PATHS: readonly string[] = [
  ...Object.keys(shape),
  ...keysOf(amountSchema).map((k) => `amount.${k}`),
  ...RATIO_KEYS.map((k) => `ratio.${k}`),
  ...keysOf(shape.damage).map((k) => `damage.${k}`),
  ...keysOf(shape.received).map((k) => `received.${k}`),
  ...keysOf(shape.redirect).map((k) => `redirect.${k}`),
  ...keysOf(shape.damageTaken).map((k) => `damageTaken.${k}`),
  ...keysOf(buffSchema).map((k) => `buff.${k}`),
  ...buffSchema.shape.to.options.map((k) => `buffTo.${k}`),
  ...keysOf(statRatioSchema).map((k) => `statRatio.${k}`),
  ...STAT_SOURCES.map((k) => `statSource.${k}`),
  ...ITEM_STAT_KEYS.map((k) => `stat.${k}`),
];

describe('magnitude registry', () => {
  it('places every magnitude path of the schema exactly once', () => {
    const modelled = new Set(Object.keys(MODELLED_MAGNITUDES));
    const notModelled = new Set(Object.keys(NOT_MODELLED_MAGNITUDES));
    expect(PATHS.filter((p) => !modelled.has(p) && !notModelled.has(p))).toEqual([]);
    expect(PATHS.filter((p) => modelled.has(p) && notModelled.has(p))).toEqual([]);
    // Nothing in the registry that the schema does not have.
    const known = new Set(PATHS);
    expect([...modelled, ...notModelled].filter((p) => !known.has(p))).toEqual([]);
  });

  it('names the terms a modelled path feeds, and a reason for every other', () => {
    for (const [path, terms] of Object.entries(MODELLED_MAGNITUDES)) {
      expect(terms.length, path).toBeGreaterThan(0);
      for (const t of terms) expect(VALUE_TERMS, path).toContain(t);
    }
    for (const [path, reason] of Object.entries(NOT_MODELLED_MAGNITUDES)) {
      expect(reason.length, path).toBeGreaterThan(10);
    }
  });

  it('derives modelValues from the registry: a not-modelled part alone is not a value', () => {
    const heal = (ratios: EffectMagnitudes['selfHeal']): EffectMagnitudes => ({ selfHeal: ratios });
    expect(modelValues(heal({ min: 0, max: 0, by: 'none', ratios: { bonusArmor: 1.75 } }))).toBe(
      true,
    );
    expect(
      modelValues(heal({ min: 0, max: 0, by: 'none', ratios: { allyDamageDealt: 0.12 } })),
    ).toBe(false);
    const allies: EffectMagnitudes = {
      buffs: [
        { stats: { moveSpeedPct: { min: 30, max: 30, by: 'none' } }, seconds: 4, to: 'allies' },
      ],
    };
    expect(modelValues(allies)).toBe(false);
    expect(notModelledParts(allies)).toEqual(['buffTo.allies']);
    expect(modelValues({ received: { healing: 0.25 } })).toBe(true);
    expect(modelValues({})).toBe(false);
  });
});
