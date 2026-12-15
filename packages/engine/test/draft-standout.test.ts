/**
 * The "stands out in this game" pick (D-177, measurement only): among the
 * candidates the screen does not show, the item with the largest context
 * part of its value (value in this game minus value against the neutral
 * field), above a threshold, with the term and the signal behind it.
 * Real 16.24 catalog; the ranking is never changed.
 */
import { describe, expect, it } from 'vitest';

import type { ItemId } from '@draftorb/shared';

import {
  FIXTURE_ROLES,
  PRIORS,
  SHOP,
  baseLineup,
  followedItems,
  gameAt,
  inputOf,
  withMe,
  type FixtureRole,
  type Game,
} from './item-model-fixture.js';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  STANDOUT_SIGNALS,
  VALUE_TERMS,
  neutralField,
  prepareDraft,
  recommendDraftItems,
  standoutPick,
  type Battlefield,
  type DraftItemInput,
} from '../src/index.js';

const game = (role: FixtureRole, slot: number): Game =>
  gameAt(role, baseLineup(role), slot, followedItems(role, baseLineup(role), slot - 1));

/** The screen's input: the role's priors, the shipped list length. */
const screenInput = (g: Game): DraftItemInput => {
  const input = inputOf(g, { priors: PRIORS[g.role as FixtureRole] });
  return { ...input, config: DEFAULT_DRAFT_ITEM_CONFIG };
};
const shownOf = (input: DraftItemInput): ItemId[] => {
  const r = recommendDraftItems(input);
  return [...r.picks.map((p) => p.itemId), ...(r.boots === null ? [] : [r.boots.itemId])];
};

describe('stand-out pick', () => {
  it('the signals are the ones the neutral field replaces', () => {
    // Distinct sentinel values: a key the neutral field rewrites changes.
    const field = Object.fromEntries(
      Object.keys(neutralField({} as Battlefield, DEFAULT_DRAFT_ITEM_CONFIG)).map((k, i) => [
        k,
        k === 'alliesBring' ? new Set(['sentinel']) : 1000 + i,
      ]),
    ) as unknown as Battlefield;
    const neutral = neutralField(field, DEFAULT_DRAFT_ITEM_CONFIG);
    const replaced = (Object.keys(field) as (keyof Battlefield)[]).filter(
      (k) => neutral[k] !== field[k],
    );
    expect([...STANDOUT_SIGNALS].sort()).toEqual([...replaced].sort());
  });

  for (const role of FIXTURE_ROLES) {
    for (const slot of [1, 2, 4]) {
      it(`never proposes a shown, owned, excluded or unpurchasable item [${role}, slot ${slot}]`, () => {
        const input = screenInput(game(role, slot));
        const shown = shownOf(input);
        const pick = standoutPick(input, { shown, threshold: -Infinity });
        expect(pick).not.toBeNull();
        if (pick === null) return;
        expect(shown).not.toContain(pick.itemId);
        expect(input.state.me.items.map(Number)).not.toContain(pick.itemId);
        expect(input.exclude ?? []).not.toContain(pick.itemId);
        const entry = SHOP.items[String(pick.itemId)];
        expect(entry?.kind).toBe('legendary');
        expect(entry?.purchasable).not.toBe(false);
      });
    }

    it(`the context part is the sum of its terms; the term and the signal are the largest [${role}]`, () => {
      const input = screenInput(game(role, 2));
      const pick = standoutPick(input, { shown: shownOf(input), threshold: -Infinity });
      expect(pick).not.toBeNull();
      if (pick === null) return;
      const sum = VALUE_TERMS.reduce((s, t) => s + pick.terms[t], 0);
      expect(pick.context).toBeCloseTo(sum, 9);
      const maxTerm = Math.max(...VALUE_TERMS.map((t) => pick.terms[t]));
      expect(pick.terms[pick.term]).toBe(maxTerm);
      const parts = Object.values(pick.signals);
      expect(pick.signals[pick.signal]).toBe(Math.max(...parts));
    });

    it(`is the candidate with the largest context part among those not shown [${role}]`, () => {
      const input = screenInput(game(role, 2));
      const shown = shownOf(input);
      const pick = standoutPick(input, { shown, threshold: -Infinity });
      expect(pick).not.toBeNull();
      if (pick === null) return;
      // Excluding the pick as well gives one with a context part no larger.
      const next = standoutPick(input, { shown: [...shown, pick.itemId], threshold: -Infinity });
      expect(next).not.toBeNull();
      expect(next?.context ?? Infinity).toBeLessThanOrEqual(pick.context);
    });

    it(`exists only above the threshold [${role}]`, () => {
      const input = screenInput(game(role, 2));
      const shown = shownOf(input);
      const pick = standoutPick(input, { shown, threshold: -Infinity });
      expect(pick).not.toBeNull();
      if (pick === null) return;
      expect(standoutPick(input, { shown, threshold: pick.context - 1e-9 })?.itemId).toBe(
        pick.itemId,
      );
      expect(standoutPick(input, { shown, threshold: pick.context + 1e-9 })).toBeNull();
    });

    it(`in a neutral game (neutral field, no lead) only the team's frontline need is left [${role}]`, () => {
      const input = screenInput(game(role, 2));
      const pick = standoutPick(input, {
        shown: shownOf(input),
        threshold: -Infinity,
        neutralGame: true,
      });
      const { ctx } = prepareDraft(input);
      if (ctx.frontlineNeed === 0) {
        // Every candidate's context part is exactly zero.
        expect(pick?.context ?? 0).toBeCloseTo(0, 12);
      } else {
        expect(pick?.signal).toBe('frontlineNeed');
        for (const s of STANDOUT_SIGNALS) expect(pick?.signals[s] ?? 0).toBeCloseTo(0, 12);
      }
    });

    it(`at the first item, keeps the lane rule: an item finished after the lane is never the pick [${role}]`, () => {
      const input = screenInput(game(role, 1));
      const pick = standoutPick(input, { shown: shownOf(input), threshold: -Infinity });
      expect(pick).not.toBeNull();
      expect(pick?.afterLane).toBe(false);
    });

    it(`is deterministic and leaves the ranking unchanged [${role}]`, () => {
      const input = screenInput(game(role, 2));
      const before = recommendDraftItems(input);
      const shown = shownOf(input);
      expect(standoutPick(input, { shown, threshold: 0 })).toEqual(
        standoutPick(input, { shown, threshold: 0 }),
      );
      expect(recommendDraftItems(input)).toEqual(before);
    });

    for (const slot of [1, 2]) {
      it(`five seconds later and two more minions keep the pick [${role}, slot ${slot}]`, () => {
        const g = game(role, slot);
        const pickOf = (x: Game) => {
          const input = screenInput(x);
          return standoutPick(input, { shown: shownOf(input), threshold: -Infinity })?.itemId;
        };
        const first = pickOf(g);
        expect(first).toBeDefined();
        expect(pickOf({ ...g, time: g.time + 5 })).toBe(first);
        expect(pickOf(withMe(g, { cs: (g.me.cs ?? 0) + 2 }))).toBe(first);
      });
    }
  }
});
