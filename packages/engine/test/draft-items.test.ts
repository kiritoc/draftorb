import { describe, expect, it } from 'vitest';
import type {
  ChampionProfile,
  ChampionProfiles,
  GameState,
  ItemShop,
  ItemShopEntry,
  ItemsMap,
  PlayerState,
} from '@draftorb/shared';

import { recommendDraftItems } from '../src/index.js';

const profile = (cls: ChampionProfile['class'], damage: ChampionProfile['damage']) => ({
  class: cls,
  damage,
  hp: { base: 620, perLevel: 100 },
  armor: { base: 32, perLevel: 4 },
  mr: { base: 31, perLevel: 2 },
  ad: { base: 60, perLevel: 3 },
});
const TANK = 1;
const MAGE = 2;
const AD = 3;
const AP = 4;
const PROFILES: ChampionProfiles = {
  [TANK]: profile('tank', 'MIXED'),
  [MAGE]: profile('mage', 'AP'),
  [AD]: profile('marksman', 'AD'),
  [AP]: profile('mage', 'AP'),
};

const entry = (
  stats: ItemShopEntry['stats'],
  extra: Partial<ItemShopEntry> = {},
): ItemShopEntry => ({
  name: 'x',
  kind: 'legendary',
  cost: 3000,
  stats,
  groups: [],
  traits: [],
  unmodeled: false,
  ...extra,
});
const ARMOR = 100;
const MR = 101;
const AP_ITEM = 102;
const PEN = 103;
const SHOP: ItemShop = {
  patch: '16.24',
  source: { url: 'u', license: 'l' },
  items: {
    [ARMOR]: entry({ hp: 300, armor: 70 }),
    [MR]: entry({ hp: 300, mr: 70 }),
    [AP_ITEM]: entry({ ap: 120 }),
    [PEN]: entry({ ap: 70, magicPenPct: 40 }, { groups: ['Blight'] }),
    200: entry({ mr: 20 }, { kind: 'component', cost: 900, groups: ['Blight'] }),
    201: entry({ mr: 200 }, { kind: 'component' }),
  },
};
const ITEMS: ItemsMap = {};

const player = (championId: number, extra: Partial<PlayerState> = {}): PlayerState => ({
  championId,
  items: [],
  kills: 0,
  deaths: 0,
  assists: 0,
  level: 11,
  ...extra,
});
const state = (me: PlayerState, enemies: PlayerState[], extra: Partial<GameState> = {}) => ({
  time: 900,
  me,
  allies: [],
  enemies,
  ...extra,
});
const run = (s: GameState, extra: object = {}) =>
  recommendDraftItems({ state: s, shop: SHOP, profiles: PROFILES, items: ITEMS, ...extra });
const first = (s: GameState, extra: object = {}) => run(s, extra).picks[0]?.itemId;

describe('recommendDraftItems', () => {
  it('depends on who you are', () => {
    const enemies = [player(AD)];
    expect(first(state(player(TANK), enemies))).toBe(ARMOR);
    expect(first(state(player(MAGE), enemies))).toBe(AP_ITEM);
  });

  it('answers the enemy damage type', () => {
    expect(first(state(player(TANK), [player(AD), player(AD)]))).toBe(ARMOR);
    expect(first(state(player(TANK), [player(AP), player(AP)]))).toBe(MR);
  });

  it('follows the fed or highlighted enemy', () => {
    const enemies = [player(AD), player(AP, { kills: 12 })];
    expect(first(state(player(TANK), enemies))).toBe(MR);
    expect(run(state(player(TANK), enemies)).fedEnemies).toContain(AP);
    expect(first(state(player(TANK), [player(AD), player(AP)]), { focus: [AD] })).toBe(ARMOR);
  });

  it('prefers penetration once the enemies stack resistance', () => {
    const me = player(MAGE);
    expect(first(state(me, [player(AD)]))).toBe(AP_ITEM);
    expect(first(state(me, [player(AD, { items: [201] })]))).toBe(PEN);
  });

  it('never repeats an item group already owned', () => {
    const picks = run(state(player(MAGE, { items: [200] }), [player(AD)])).picks;
    expect(picks.map((p) => p.itemId)).not.toContain(PEN);
  });

  it('reads the lead from kills, and lets a scenario be forced', () => {
    const s = state(player(TANK), [player(AD)], { kills: -6 });
    expect(run(s).lead).toBe('behind');
    expect(run(s, { lead: 'ahead' }).lead).toBe('ahead');
  });
});

describe('recommendDraftItems — context', () => {
  const shopOf = (items: ItemShop['items']): ItemShop => ({ ...SHOP, items });
  const priced = (id: number, goldTotal: number, from: number[] = []): ItemsMap[string] => ({
    id,
    name: String(id),
    icon: 'x.png',
    goldTotal,
    purchasable: true,
    tags: [],
    from,
    into: [],
    stats: {},
  });

  it('prefers the earlier spike on a low-income role, and names the first component', () => {
    const shop = shopOf({
      1: entry({ armor: 60, hp: 300 }, { cost: 2200 }),
      2: entry({ armor: 80, hp: 420 }, { cost: 3200 }),
      3: entry({ armor: 30 }, { kind: 'component', cost: 800 }),
    });
    const items: ItemsMap = { 1: priced(1, 2200, [3]), 2: priced(2, 3200), 3: priced(3, 800) };
    const result = run(state(player(TANK), [player(AD)]), { shop, items, role: 'SUPPORT' });
    expect(result.picks[0]?.itemId).toBe(1);
    expect(result.picks[0]?.firstStep?.itemId).toBe(3);
  });

  it('counts owned components: less gold left, sooner finished', () => {
    const shop = shopOf({
      1: entry({ armor: 60 }, { cost: 2200 }),
      3: entry({ armor: 30 }, { kind: 'component', cost: 800 }),
    });
    const items: ItemsMap = { 1: priced(1, 2200, [3]), 3: priced(3, 800) };
    const at = (owned: number[]) =>
      run(state(player(TANK, { items: owned }), [player(AD)]), { shop, items, role: 'TOP' })
        .picks[0]?.seconds ?? 0;
    expect(at([3])).toBeLessThan(at([]));
  });

  it('weighs the lane opponent more for the first item', () => {
    const s = state(player(TANK), [player(AD), player(AP)]);
    const lane = (mine: 'AD' | 'AP') => ({
      role: 'TOP',
      lane: {
        allies: [],
        enemies: [
          { championId: AD, role: mine === 'AD' ? 'TOP' : 'MID' },
          { championId: AP, role: mine === 'AP' ? 'TOP' : 'MID' },
        ],
      },
    });
    expect(first(s, lane('AD'))).toBe(ARMOR);
    expect(first(s, lane('AP'))).toBe(MR);
  });

  const aura = shopOf({
    1: entry({ hp: 350, mr: 45 }, { effects: { enemyMagicTaken: 0.12 } }),
    2: entry({ hp: 350, mr: 55 }),
  });

  it('values a damage aura by what the whole team deals', () => {
    const casters = { allies: [player(AP), player(AP)] };
    const fighters = { allies: [player(AD), player(AD)] };
    const pick = (team: object) => first(state(player(TANK), [player(AP)], team), { shop: aura });
    expect(pick(casters)).toBe(1);
    expect(pick(fighters)).toBe(2);
  });

  it('does not value an aura an ally already brings', () => {
    const team = { allies: [player(AP, { items: [1] }), player(AP)] };
    expect(first(state(player(TANK), [player(AP)], team), { shop: aura })).toBe(2);
  });

  it('values an emergency heal that scales with owned resistances', () => {
    const shop = shopOf({
      1: entry(
        { hp: 600 },
        {
          effects: {
            lifeline: { health: 200, healMin: 200, healMax: 400, armorRatio: 1.75, mrRatio: 1.75 },
          },
        },
      ),
      5: entry({ armor: 150, mr: 100 }, { kind: 'component' }),
    });
    const gain = (owned: number[]) => {
      const reason = run(state(player(TANK, { items: owned }), [player(AD)]), {
        shop,
      }).picks[0]?.reasons.find((r) => r.kind === 'lifeline');
      return reason?.kind === 'lifeline' ? reason.health : 0;
    };
    expect(gain([5])).toBeGreaterThan(gain([]) + 300);
  });
});
