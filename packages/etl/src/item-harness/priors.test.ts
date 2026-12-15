import { describe, expect, it } from 'vitest';

import { itemShopSchema, type ItemShop } from '@draftorb/shared';

import { buildItemPriors, priorSlotKey } from './priors';
import type { DecisionRecord } from './types';

const LEGENDARY = 3190;
const OTHER = 3107;
const BOOTS = 3111;
const BASIC_BOOTS = 1001;

const entry = (name: string, kind: 'legendary' | 'boots', cost: number) => ({
  name,
  kind,
  cost,
  stats: {},
  groups: [],
  effects: [],
});
const SHOP: ItemShop = itemShopSchema.parse({
  schemaVersion: 3,
  patch: '16.24',
  source: { url: 'synthetic', license: 'test' },
  items: {
    [LEGENDARY]: entry('Legendary', 'legendary', 2200),
    [OTHER]: entry('Other', 'legendary', 2300),
    [BOOTS]: entry('Boots', 'boots', 1100),
    [BASIC_BOOTS]: entry('Basic boots', 'boots', 300),
  },
});

function record(
  player: number,
  bought: number,
  extra: Partial<DecisionRecord> = {},
): DecisionRecord {
  return {
    m: player,
    patch: '16.23',
    role: 'SUPPORT',
    champ: 12,
    player,
    expert: true,
    win: true,
    slot: 1,
    bought,
    boughtAt: 600,
    decisionAt: 300,
    goldEarned: null,
    rankScore: 6.5,
    state: {
      time: 300,
      me: { championId: 12, kills: 0, deaths: 0, assists: 0, items: [] },
      allies: [],
      enemies: [],
    },
    lane: { allies: [], enemies: [] },
    ...extra,
  };
}

const build = (records: DecisionRecord[], expertOnly = true) =>
  buildItemPriors(records, {
    shop: SHOP,
    classOf: () => 'tank',
    contextOf: () => ['profile:AD', 'team:even', 'me:even'],
    patch: '16.24',
    patches: ['16.23'],
    role: 'SUPPORT',
    cap: 2,
    minPlayers: 3,
    expertOnly,
  });

describe('buildItemPriors (D-177, D-102 evidence rule)', () => {
  it('keys a decision by finished items owned + 1, tier-2 boots apart', () => {
    expect(priorSlotKey(record(1, LEGENDARY), SHOP)).toBe('1');
    const later = record(1, OTHER, {
      state: {
        ...record(1, OTHER).state,
        me: { ...record(1, OTHER).state.me, items: [LEGENDARY] },
      },
    });
    expect(priorSlotKey(later, SHOP)).toBe('2');
    expect(priorSlotKey(record(1, BOOTS), SHOP)).toBe('boots');
    expect(priorSlotKey(record(1, BASIC_BOOTS), SHOP)).toBeNull();
  });

  it('counts experts only, caps each player and drops rows under the distinct-player minimum', () => {
    const records = [
      // Three players buy LEGENDARY; player 1 five times (capped at 2).
      ...[1, 1, 1, 1, 1, 2, 3].map((p) => record(p, LEGENDARY)),
      // Only two players buy OTHER: below the minimum of three.
      record(1, OTHER),
      record(2, OTHER),
      // A non-expert never counts.
      record(9, OTHER, { expert: false }),
    ];
    const slot = build(records).slots['1'];
    expect(slot?.role).toEqual({ [LEGENDARY]: 4 });
    expect(slot?.classes.tank).toEqual({ [LEGENDARY]: 4 });
    expect(slot?.champions['12']).toEqual({ [LEGENDARY]: 4 });
    expect(slot?.players).toBe(3);
    expect(slot?.classPlayers.tank).toBe(3);
    expect(slot?.championPlayers['12']).toBe(3);
    expect(slot?.contexts['profile:AD']?.role).toEqual({ [LEGENDARY]: 4 });
    expect(slot?.contexts['profile:AD']?.classes.tank).toEqual({ [LEGENDARY]: 4 });
    // Without the expert rule the non-expert makes OTHER reach three players.
    expect(build(records, false).slots['1']?.role[OTHER]).toBe(3);
  });

  it('ignores other roles and writes no identifiers', () => {
    const records = [1, 2, 3].map((p) => record(p, LEGENDARY, { role: 'TOP' }));
    expect(build(records).slots).toEqual({});
    const text = JSON.stringify(build([1, 2, 3].map((p) => record(p, LEGENDARY))));
    expect(text).not.toMatch(/puuid|EUW1_/);
  });
});
