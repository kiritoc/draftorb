/**
 * Engine mutation check (D-177 phase 2), mirroring the parser's: on the real
 * 16.24 catalog, every stored magnitude of every legendary and boots effect
 * is changed in turn and the item valued again. A modelled magnitude may
 * move only the terms the registry (`draft-magnitudes.ts`) says it feeds,
 * and every modelled key moves one of them somewhere; a not-modelled part
 * moves nothing.
 */
import { describe, expect, it } from 'vitest';

import type { EffectMagnitudes, ItemId, ItemShop } from '@draftorb/shared';

import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  MODELLED_MAGNITUDES,
  VALUE_TERMS,
  buildContext,
  valuer,
  type ValueTerm,
} from '../src/index.js';
import {
  SHOP,
  baseLineup,
  entryOf,
  gameAt,
  inputOf,
  statOf,
  type FixtureRole,
} from './item-model-fixture.js';

const CONFIG = DEFAULT_DRAFT_ITEM_CONFIG;
const ITEMS: readonly ItemId[] = Object.entries(SHOP.items)
  .filter(([, e]) => e.kind === 'legendary' || e.kind === 'boots')
  .map(([id]) => Number(id));
const CRIT = ITEMS.find((id) => entryOf(id)?.kind === 'legendary' && statOf(id, 'crit') >= 25);

/** A game where every condition can hold: allies near, enemies with critical strikes. */
function context(role: FixtureRole) {
  const game = gameAt(role, baseLineup(role), 1, []);
  const enemies = game.enemies.map((seat, k) =>
    k === 0 && CRIT !== undefined
      ? { ...seat, player: { ...seat.player, items: [...seat.player.items, CRIT] } }
      : seat,
  );
  const input = inputOf({ ...game, enemies });
  return buildContext(input, CONFIG);
}

/** Every number inside a magnitude, changed (strings and booleans kept). */
function perturb(value: unknown): unknown {
  if (typeof value === 'number') return value === 0 ? 0.05 : value * 1.5;
  if (Array.isArray(value)) return value.map(perturb);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, perturb(v)]));
  }
  return value;
}

/** The shop with one magnitude of one effect replaced. */
function edited(
  id: ItemId,
  slot: number,
  edit: (m: EffectMagnitudes) => EffectMagnitudes,
): ItemShop {
  const copy = structuredClone(SHOP);
  const entry = copy.items[String(id)];
  const effect = entry?.effects[slot];
  if (effect === undefined) return copy;
  effect.magnitudes = edit(effect.magnitudes);
  if (effect.ranged !== undefined) effect.ranged = edit(effect.ranged);
  return copy;
}

function moved(role: FixtureRole, shop: ItemShop, id: ItemId): ValueTerm[] {
  const ctx = context(role);
  const before = valuer(ctx, SHOP, [], CONFIG).terms([id]);
  const after = valuer(ctx, shop, [], CONFIG).terms([id]);
  return VALUE_TERMS.filter((t) => Math.abs(after[t] - before[t]) > 1e-12);
}

describe('engine mutation check', () => {
  for (const role of ['SUPPORT', 'TOP', 'JUNGLE'] as const) {
    it(`a modelled magnitude moves only the terms it feeds [${role}]`, () => {
      const leaks: string[] = [];
      const seen = new Map<string, boolean>();
      for (const id of ITEMS) {
        const entry = entryOf(id);
        const inactive = valuer(context(role), SHOP, [], CONFIG).status([id]).inactive;
        entry?.effects.forEach((effect, slot) => {
          const active = !inactive.includes(effect.name ?? '');
          for (const key of Object.keys(effect.magnitudes) as (keyof EffectMagnitudes)[]) {
            const terms = MODELLED_MAGNITUDES[key] ?? [];
            const changed = moved(
              role,
              edited(id, slot, (m) => ({ ...m, [key]: perturb(m[key]) })),
              id,
            );
            const foreign = changed.filter((t) => !terms.includes(t));
            if (foreign.length > 0) {
              leaks.push(
                `${entry.name} / ${effect.name ?? effect.slot}: ${key} moved ${foreign.join(', ')}`,
              );
            }
            if (active) seen.set(key, (seen.get(key) ?? false) || changed.length > 0);
          }
        });
      }
      expect(leaks).toEqual([]);
      // Every modelled key held by an effect active in this game moves a term
      // for some effect (an inactive one, gated on a stat, moves nothing).
      expect([...seen].filter(([, any]) => !any).map(([key]) => key)).toEqual([]);
    });
  }

  it('a not-modelled part moves nothing', () => {
    const checked: string[] = [];
    for (const id of ITEMS) {
      entryOf(id)?.effects.forEach((effect, slot) => {
        const m = effect.magnitudes;
        // The tethered ally's damage as a heal ratio.
        for (const amount of ['selfHeal', 'selfShield', 'allyHeal', 'allyShield'] as const) {
          const ratio = m[amount]?.ratios?.allyDamageDealt;
          if (ratio === undefined) continue;
          const shop = edited(id, slot, (x) => {
            const a = x[amount];
            return a === undefined
              ? x
              : { ...x, [amount]: { ...a, ratios: { ...a.ratios, allyDamageDealt: ratio * 3 } } };
          });
          for (const role of ['SUPPORT', 'TOP'] as const) expect(moved(role, shop, id)).toEqual([]);
          checked.push(`${String(id)}:${amount}`);
        }
        // A buff for allies only.
        if ((m.buffs ?? []).some((b) => b.to === 'allies')) {
          const shop = edited(id, slot, (x) => ({
            ...x,
            buffs: (x.buffs ?? []).map((b) => (b.to === 'allies' ? (perturb(b) as typeof b) : b)),
          }));
          for (const role of ['SUPPORT', 'TOP'] as const) expect(moved(role, shop, id)).toEqual([]);
          checked.push(`${String(id)}:buffs`);
        }
      });
    }
    expect(checked.length).toBeGreaterThan(0);
  });
});
