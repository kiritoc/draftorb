import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { itemClassesFileSchema, type ItemsMap, type Role } from '@draftorb/shared';

import { recommendSells, type RecommendSellsInput } from '../src/items/sell';
import type { SellRecommendationResult } from '../src/items/sell-types';
import { buildOf, CLASSES, context, ID, ITEMS, STATES, stateWith, TAGS } from './sell-fixtures';

function run(overrides: Partial<RecommendSellsInput> = {}): SellRecommendationResult {
  return recommendSells({
    state: STATES.fullSupport,
    myRole: 'SUPPORT',
    items: ITEMS,
    itemClasses: CLASSES,
    championTags: TAGS,
    ...overrides,
  });
}

const ids = (result: SellRecommendationResult): number[] => result.candidates.map((c) => c.itemId);

/** A catalog entry that must exist, to copy from. */
function entry(id: number) {
  const found = ITEMS[String(id)];
  if (found === undefined) throw new Error(`fixture item ${id} missing`);
  return found;
}

describe('recommendSells: fixture states', () => {
  it('stays quiet while there is room', () => {
    expect(run({ state: STATES.roomLeft })).toEqual({
      candidates: [],
      occupiedSlots: 3,
      shortOfSlots: false,
    });
  });

  it('labels thin-data suggestions as rules, without numbers (D-103)', () => {
    const result = run();
    expect(result.candidates).toEqual([
      { itemId: ID.doransShield, source: 'rule', reason: { kind: 'startingItem' } },
      {
        itemId: ID.mrItem,
        source: 'rule',
        reason: { kind: 'unneededResist', resist: 'magicResist', enemyDamage: 'AD' },
      },
      { itemId: ID.ruby, source: 'rule', reason: { kind: 'looseComponent' } },
    ]);
  });

  it('keeps a component while one slot is still free', () => {
    const state = stateWith([ID.atlas, ID.ruby, ID.locket, ID.redemption, ID.ardent]);
    expect(run({ state }).candidates).toEqual([]);
  });

  it('flags armor against an AP team and never a dual-resist item', () => {
    const state = stateWith(
      [ID.atlas, ID.armorItem, ID.locket, ID.redemption, ID.ardent],
      [105, 105, 105],
    );
    expect(run({ state }).candidates).toEqual([
      {
        itemId: ID.armorItem,
        source: 'rule',
        reason: { kind: 'unneededResist', resist: 'armor', enemyDamage: 'AP' },
      },
    ]);
  });

  it.each([
    ['a mixed enemy team', [101, 102, 105]],
    ['too few known enemies', [101, 102]],
    ['enemies without damage tags', [901, 902, 903]],
  ])('does not apply the resist rule with %s', (_, enemies) => {
    const state = stateWith(STATES.completedOnly.me.items, enemies);
    expect(run({ state }).candidates).toEqual([]);
  });

  it('does not apply the resist rule when the lone AP enemy is fed', () => {
    const state = stateWith(STATES.completedOnly.me.items, [101, 102, 103, 104, 105]);
    const fed = state.enemies.map((e) => (e.championId === 105 ? { ...e, kills: 15 } : e));
    expect(run({ state: { ...state, enemies: fed } }).candidates).toEqual([]);
  });
});

describe('recommendSells: data layer', () => {
  const state = STATES.completedOnly;
  /** Ardent wins 40% where the slot averages about 55%. */
  const weakArdent = context(2, 'AD', [
    [ID.ardent, 40, 100],
    [ID.redemption, 60, 100],
    [ID.locket, 65, 100],
  ]);

  it('reports the shortfall with its sample size, ahead of rules', () => {
    const [first, second] = run({ state, build: buildOf([weakArdent]) }).candidates;
    expect(first).toMatchObject({
      itemId: ID.ardent,
      source: 'data',
      nEff: 100,
      reason: { kind: 'underperforms', vsEnemyProfile: true },
    });
    if (first?.source !== 'data') throw new Error('expected data');
    expect(first.reason.averageWinRate).toBeCloseTo(0.55, 10);
    expect(first.reason.winRate).toBeCloseTo(0.55 - 15 / 140, 10);
    expect(second).toMatchObject({ itemId: ID.mrItem, source: 'rule' });
  });

  it('compares within a slot, not across slots', () => {
    // 40% is average for slot 1 even though slot 3 wins far more often.
    const build = buildOf([
      context(1, 'AD', [
        [ID.ardent, 40, 100],
        [ID.redemption, 40, 100],
      ]),
      context(3, 'AD', [
        [ID.locket, 70, 100],
        [ID.redemption, 70, 100],
      ]),
    ]);
    expect(run({ state, build }).candidates.filter((c) => c.source === 'data')).toEqual([]);
  });

  it('lets profile data that clears an item silence its rule', () => {
    const build = buildOf([
      context(2, 'AD', [
        [ID.mrItem, 60, 100],
        [ID.redemption, 50, 100],
      ]),
    ]);
    expect(ids(run({ state, build }))).not.toContain(ID.mrItem);
  });

  it('keeps the rule when the clearing data ignores the enemy profile', () => {
    const build = buildOf([
      context(2, 'AP', [
        [ID.mrItem, 60, 100],
        [ID.redemption, 50, 100],
      ]),
    ]);
    expect(run({ state, build }).candidates).toMatchObject([
      { itemId: ID.redemption, source: 'data', reason: { vsEnemyProfile: false } },
      { itemId: ID.mrItem, source: 'rule' },
    ]);
  });

  it.each([
    [
      'fewer than 25 games',
      context(2, 'AD', [
        [ID.ardent, 2, 24],
        [ID.locket, 20, 24],
      ]),
    ],
    ['an item alone in its slot', context(2, 'AD', [[ID.ardent, 2, 100]])],
    [
      'starter-slot rows',
      context(0, 'AD', [
        [ID.ardent, 2, 100],
        [ID.locket, 90, 100],
      ]),
    ],
    [
      'quest-slot rows',
      context(7, 'AD', [
        [ID.ardent, 2, 100],
        [ID.locket, 90, 100],
      ]),
    ],
  ])('ignores %s', (_, thin) => {
    const result = run({ state, build: buildOf([thin]) });
    expect(result.candidates.filter((c) => c.source === 'data')).toEqual([]);
  });

  it('ignores a build for another champion or role', () => {
    const build = buildOf([weakArdent]);
    for (const other of [
      { ...build, championId: 41 },
      { ...build, myRole: 'TOP' as const },
    ]) {
      expect(ids(run({ state, build: other }))).toEqual([ID.mrItem]);
    }
  });
});

describe('recommendSells: quest items and ownership (D-106, D-143)', () => {
  const ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];
  const SELLABLE = new Set(['starter', 'component', 'completed']);

  /** The real 16.22 taxonomy, with a bare catalog so only the class protects. */
  const realClasses = itemClassesFileSchema.parse(
    JSON.parse(readFileSync(join(__dirname, '../../../data/item-classes.generated.json'), 'utf8')),
  );
  const classes = { patch: '16.22', items: realClasses.items };
  const bare: ItemsMap = Object.fromEntries(
    Object.keys(classes.items).map((key) => [
      key,
      { ...entry(ID.mrItem), id: Number(key), name: `Item ${key}` },
    ]),
  );
  const allIds = Object.keys(classes.items).map(Number);
  const idsWhere = (test: (cls: string) => boolean): number[] =>
    allIds.filter((id) => test(classes.items[String(id)]?.cls ?? ''));

  it('never suggests any real quest, path, consumable or boots id in any role', () => {
    const protectedIds = idsWhere((cls) => !SELLABLE.has(cls));
    expect(protectedIds).toEqual(expect.arrayContaining([3865, 3866, 3867, 3869, 3877, 1101]));
    const [starter = 0] = idsWhere((cls) => cls === 'starter');
    expect(starter).not.toBe(0);
    for (const id of protectedIds) {
      // Data that would flag the item if the filter let it through.
      const rows = context(2, 'AD', [
        [id, 1, 100],
        [999999, 90, 100],
      ]);
      for (const myRole of ROLES) {
        const owned = [id, starter, starter, starter, starter, starter, starter];
        const result = recommendSells({
          state: stateWith(owned),
          myRole,
          items: bare,
          itemClasses: classes,
          championTags: TAGS,
          build: { ...buildOf([rows]), myRole },
        });
        expect(result.shortOfSlots).toBe(true);
        expect(ids(result)).toEqual([starter]);
      }
    }
  });

  it('only ever suggests owned, sellable items (seeded inventory sweep)', () => {
    let seed = 46;
    const next = (n: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
    const pool = [...idsWhere((cls) => cls !== 'excluded'), 424242];
    let suggested = 0;
    for (let i = 0; i < 1000; i += 1) {
      const owned = Array.from({ length: next(9) }, () => pool[next(pool.length)] ?? 0);
      const result = recommendSells({
        state: stateWith(owned),
        myRole: ROLES[next(ROLES.length)] ?? 'SUPPORT',
        items: bare,
        itemClasses: classes,
        championTags: TAGS,
      });
      for (const id of ids(result)) {
        expect(owned).toContain(id);
        expect(SELLABLE).toContain(classes.items[String(id)]?.cls);
      }
      expect(new Set(ids(result)).size).toBe(ids(result).length);
      suggested += result.candidates.length;
    }
    expect(suggested).toBeGreaterThan(100);
  });

  it.each([
    ['a new quest reward built from a quest item', { from: [ID.bounty] }],
    ['a new tier-3 boots upgrade', { from: [ID.steelcaps] }],
    ['an income item tagged GoldPer', { tags: ['GoldPer'] }],
    ['an item tagged Boots', { tags: ['Boots'] }],
  ])('protects %s even when it is classed completed', (_, extra) => {
    const id = 3999;
    const items = { ...ITEMS, [id]: { ...entry(ID.mrItem), id, ...extra } };
    const itemClasses = {
      ...CLASSES,
      items: { ...CLASSES.items, [id]: { cls: 'completed' as const } },
    };
    const state = stateWith([id, ID.atlas, ID.locket, ID.redemption, ID.ardent]);
    expect(run({ state, items, itemClasses }).candidates).toEqual([]);
  });

  it('skips items missing from the catalog or the classes', () => {
    const state = stateWith([111, 222, 333, 444, 555, 666]);
    expect(run({ state })).toMatchObject({ candidates: [], shortOfSlots: true });
  });

  it('does not count consumables, or ADC boots, as occupied slots', () => {
    const owned = [ID.doransShield, ID.locket, ID.redemption, ID.ardent, ID.steelcaps];
    const state = stateWith([...owned, ID.trinket, ID.controlWard]);
    expect(run({ state }).occupiedSlots).toBe(5);
    expect(run({ state, myRole: 'ADC' }).occupiedSlots).toBe(4);
  });
});
