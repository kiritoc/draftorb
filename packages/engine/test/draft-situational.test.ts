/**
 * Mechanism tests of the situational magnitudes of shop schema v3 (D-177
 * phase 2) on small synthetic shops: each item is built so its value follows
 * from one magnitude and one context signal. Neutral term weights, as in
 * `draft-items.test.ts`. The real-catalog relations live in
 * `draft-items-metamorphic.test.ts`.
 */

import { describe, expect, it } from 'vitest';

import {
  championProfilesSchema,
  itemShopSchema,
  type ChampionProfile,
  type ChampionProfiles,
  type EffectMagnitudes,
  type GameState,
  type ItemEffect,
  type ItemShop,
  type ItemShopEntry,
  type PlayerState,
} from '@draftorb/shared';

import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  recommendDraftItems,
  type DraftItemInput,
  type DraftItemResult,
  type DraftPick,
} from '../src/index.js';

const g = (base: number, perLevel: number) => ({ base, perLevel });
const profile = (
  cls: ChampionProfile['class'],
  damage: ChampionProfile['damage'],
): ChampionProfile => ({
  class: cls,
  damage,
  hp: g(620, 100),
  armor: g(32, 4.5),
  mr: g(31, 2),
  ad: g(60, 3),
  resource: 'mana',
  mana: g(300, 40),
  attackRange: 175,
  attackSpeed: 0.65,
});

const FIGHTER = 1;
const MARKSMAN = 2;
const AD_ASSASSIN = 3;
const MAGE = 4;
const AP_ENCHANTER = 5;
const AP_TANK = 6;
const PROFILES: ChampionProfiles = championProfilesSchema.parse({
  [FIGHTER]: profile('fighter', 'AD'),
  [MARKSMAN]: profile('marksman', 'AD'),
  [AD_ASSASSIN]: profile('assassin', 'AD'),
  [MAGE]: profile('mage', 'AP'),
  [AP_ENCHANTER]: profile('enchanter', 'AP'),
  [AP_TANK]: profile('tank', 'AP'),
});

const effect = (name: string, magnitudes: EffectMagnitudes, extra: Partial<ItemEffect> = {}) => ({
  slot: 'pass',
  name,
  unique: true,
  active: false,
  kinds: [],
  magnitudes,
  conditions: {},
  valued: true,
  unread: [],
  ...extra,
});
const entry = (
  name: string,
  effects: ItemEffect[] = [],
  stats: ItemShopEntry['stats'] = { hp: 200 },
): ItemShopEntry => ({
  name,
  kind: 'legendary',
  cost: 3000,
  stats,
  groups: [],
  effects,
});
const shopOf = (items: ItemShop['items']): ItemShop =>
  itemShopSchema.parse({
    schemaVersion: 3,
    patch: '16.24',
    source: { url: 'synthetic', license: 'test' },
    items,
  });

const player = (championId: number, extra: Partial<PlayerState> = {}): PlayerState => ({
  championId,
  items: [],
  kills: 0,
  deaths: 0,
  assists: 0,
  level: 9,
  ...extra,
});
const game = (enemies: number[], allies: number[] = []): GameState => ({
  time: 900,
  me: player(FIGHTER),
  allies: allies.map((id) => player(id)),
  enemies: enemies.map((id) => player(id)),
});

const NEUTRAL = { durability: 1, damage: 1, allyProtect: 1, teamAmp: 1, counter: 1, utility: 1 };
const perRole = <T>(v: T) => ({ TOP: v, JUNGLE: v, MID: v, ADC: v, SUPPORT: v });
const CONFIG = {
  ...DEFAULT_DRAFT_ITEM_CONFIG,
  termWeights: perRole(NEUTRAL),
  analyticWeight: perRole(1),
  contextWeight: perRole(1),
  topItems: 50,
};
const run = (shop: ItemShop, s: GameState, extra: Partial<DraftItemInput> = {}): DraftItemResult =>
  recommendDraftItems({
    state: s,
    shop,
    profiles: PROFILES,
    items: {},
    role: 'TOP',
    config: CONFIG,
    ...extra,
  });
const pick = (r: DraftItemResult, id: number): DraftPick => {
  const p = r.picks.find((x) => x.itemId === id);
  if (p === undefined) throw new Error(`item ${String(id)} not ranked`);
  return p;
};
/** Gain of `id` over `plain` (same stats, no effect) in one term. */
const over = (r: DraftItemResult, id: number, plain: number, term: keyof DraftPick['gains']) =>
  pick(r, id).gains[term] - pick(r, plain).gains[term];

const PLAIN = 100;
const flat = (v: number) => ({ min: v, max: v, by: 'none' as const });

describe('items not sold (B-195)', () => {
  const QUEST_BOOTS = 120;
  const BOOTS = 121;
  const QUEST_ITEM = 122;
  const boots = (name: string, armor: number, extra: Partial<ItemShopEntry> = {}) => ({
    ...entry(name, [], { armor, moveSpeedFlat: 45 }),
    kind: 'boots' as const,
    cost: 1100,
    ...extra,
  });
  const shop = shopOf({
    [PLAIN]: entry('Plain'),
    [QUEST_BOOTS]: boots('Quest boots', 80, { purchasable: false }),
    [BOOTS]: boots('Boots', 20),
    [QUEST_ITEM]: { ...entry('Quest item', [], { hp: 900 }), purchasable: false },
  });
  it('never proposes a quest reward, as a pick or as best boots', () => {
    const r = run(shop, game([MARKSMAN]));
    expect(r.picks.map((p) => p.itemId)).not.toContain(QUEST_ITEM);
    expect(r.boots?.itemId).toBe(BOOTS);
  });
  it('still counts a quest reward the player owns', () => {
    const owned = run(shop, { ...game([MARKSMAN]), me: player(FIGHTER, { items: [QUEST_ITEM] }) });
    const fresh = run(shop, game([MARKSMAN]));
    // The owned item's health is in the base: the same plain item gains less.
    expect(pick(owned, PLAIN).gains.durability).toBeLessThan(pick(fresh, PLAIN).gains.durability);
  });
});

describe('effect health (B-196)', () => {
  it('counts health an effect grants in durability, like item health', () => {
    const shop = shopOf({
      [PLAIN]: entry('Plain', [], { hp: 500 }),
      101: entry('Granted', [effect('Grant', { stats: { hp: 300 } })], { hp: 200 }),
    });
    const r = run(shop, game([MARKSMAN]));
    expect(pick(r, 101).gains.durability).toBeCloseTo(pick(r, PLAIN).gains.durability, 6);
  });
});

describe('buffs', () => {
  const self = { stats: { ap: flat(40) }, seconds: 6, to: 'self' as const };
  const allies = { stats: { ap: flat(40) }, seconds: 6, to: 'allies' as const };
  const shop = shopOf({
    [PLAIN]: entry('Plain'),
    101: entry('Self', [effect('Self', { buffs: [self] })]),
    102: entry('Self and ally', [effect('Both', { buffs: [self, allies] })]),
    103: entry('Speed', [effect('Speed', { moveSpeed: 0.3 })]),
    104: entry('Speed and ally speed', [
      effect('Speeds', {
        moveSpeed: 0.3,
        buffs: [{ stats: { moveSpeedPct: flat(30) }, seconds: 4, to: 'allies' }],
      }),
    ]),
  });
  const me = { ...game([MARKSMAN], [FIGHTER]), me: player(MAGE) };

  it('values a timed stat for the holder', () => {
    expect(over(run(shop, me), 101, PLAIN, 'damage')).toBeGreaterThan(0);
  });

  it('never counts a self buff and an ally buff of one effect both for the holder', () => {
    const r = run(shop, me);
    expect(pick(r, 102).gains).toEqual(pick(r, 101).gains);
    expect(pick(r, 104).gains.utility).toBeCloseTo(pick(r, 103).gains.utility, 9);
  });

  it('scales a timed stat by the share of the fight it is up', () => {
    const short = shopOf({
      [PLAIN]: entry('Plain'),
      101: entry('Long', [effect('Long', { buffs: [{ ...self, seconds: 6 }] })]),
      102: entry('Short', [effect('Short', { buffs: [{ ...self, seconds: 2 }] })]),
      103: entry('Rare', [effect('Rare', { buffs: [self] }, { cooldown: 90 })]),
    });
    const r = run(short, me);
    expect(over(r, 102, PLAIN, 'damage')).toBeLessThan(over(r, 101, PLAIN, 'damage'));
    expect(over(r, 103, PLAIN, 'damage')).toBeLessThan(over(r, 101, PLAIN, 'damage'));
    expect(over(r, 102, PLAIN, 'damage')).toBeGreaterThan(0);
  });
});

describe('heals and shields', () => {
  it('weights a shield limited to one damage type by the enemy share of it', () => {
    const shop = shopOf({
      [PLAIN]: entry('Plain'),
      101: entry('Magic shield', [
        effect(
          'Magic',
          { selfShield: { ...flat(300), school: 'magic' } },
          { kinds: ['selfShield'] },
        ),
      ]),
    });
    expect(over(run(shop, game([MARKSMAN])), 101, PLAIN, 'durability')).toBeCloseTo(0, 9);
    expect(over(run(shop, game([MAGE])), 101, PLAIN, 'durability')).toBeGreaterThan(0);
  });

  it('adds the ratio terms of a heal at the holder stats', () => {
    const heal = (ratios: { bonusArmor?: number }) =>
      effect('Heal', { selfHeal: { ...flat(100), ratios } }, { kinds: ['selfHeal'] });
    const shop = shopOf({
      [PLAIN]: entry('Plain', [heal({})], { hp: 200, armor: 60 }),
      101: entry('Armor heal', [heal({ bonusArmor: 1.75 })], { hp: 200, armor: 60 }),
    });
    expect(over(run(shop, game([MARKSMAN])), 101, PLAIN, 'durability')).toBeGreaterThan(0);
  });

  it('gives a low-health heal more uptime against burst than against the same damage without burst', () => {
    const shop = shopOf({
      [PLAIN]: entry('Plain'),
      101: entry('Lifeline', [
        effect(
          'Lifeline',
          { selfHeal: flat(300) },
          { kinds: ['selfHeal'], conditions: { healthBelow: 0.3 } },
        ),
      ]),
    });
    // Mage (burst) against enchanter and tank: same damage type, no burst.
    const burst = over(run(shop, game([MAGE, MAGE])), 101, PLAIN, 'durability');
    const calm = over(run(shop, game([AP_ENCHANTER, AP_TANK])), 101, PLAIN, 'durability');
    expect(burst).toBeGreaterThan(calm);
  });
});

describe('basic attacks', () => {
  const shop = shopOf({
    [PLAIN]: entry('Plain'),
    101: entry('Plating', [effect('Plating', { basicDamageReduction: 0.1 })]),
    102: entry('Cripple', [effect('Cripple', { attackSpeedSlow: 0.2 })]),
    103: entry('Resilience', [effect('Resilience', { critDamageReduction: 0.3 })]),
  });
  it('values basic damage and attack-speed reduction by enemy basic-attack reliance', () => {
    // Marksman and assassin: same damage type, different reliance on basic attacks.
    const autos = run(shop, game([MARKSMAN]));
    const casters = run(shop, game([AD_ASSASSIN]));
    for (const id of [101, 102]) {
      expect(over(autos, id, PLAIN, 'durability')).toBeGreaterThan(
        over(casters, id, PLAIN, 'durability'),
      );
      expect(over(casters, id, PLAIN, 'durability')).toBeGreaterThan(0);
    }
  });
  it('values critical damage reduction only against critical strikes', () => {
    const CRIT = 110;
    const withCrit = shopOf({
      ...shop.items,
      [CRIT]: { ...entry('Crit'), stats: { crit: 60, attackSpeed: 40 } },
    });
    const none = run(withCrit, game([MARKSMAN]));
    const crits = run(withCrit, { ...game([]), enemies: [player(MARKSMAN, { items: [CRIT] })] });
    expect(over(none, 103, PLAIN, 'durability')).toBeCloseTo(0, 9);
    expect(over(crits, 103, PLAIN, 'durability')).toBeGreaterThan(0);
  });
  it('gives an attack-speed aura nothing when an ally already brings it', () => {
    const AURA = 102;
    const carried = run(shop, {
      ...game([MARKSMAN]),
      allies: [player(AP_TANK, { items: [AURA] })],
    });
    expect(over(carried, AURA, PLAIN, 'durability')).toBeCloseTo(0, 9);
  });
});

describe('healing received', () => {
  const shop = shopOf({
    [PLAIN]: entry('Plain'),
    101: entry('Vitality', [effect('Vitality', { received: { healing: 0.25, shielding: 0.25 } })]),
  });
  it('scales the heals and shields the holder gets from allies', () => {
    const supported = over(run(shop, game([MARKSMAN], [AP_ENCHANTER])), 101, PLAIN, 'durability');
    const alone = over(run(shop, game([MARKSMAN], [FIGHTER])), 101, PLAIN, 'durability');
    expect(supported).toBeGreaterThan(alone);
  });
  it('scales the holder own heals', () => {
    const HEAL = 110;
    const healer = shopOf({
      ...shop.items,
      [HEAL]: entry('Heal', [effect('Heal', { selfHeal: flat(400) }, { kinds: ['selfHeal'] })]),
    });
    const s = { ...game([MARKSMAN], [FIGHTER]), me: player(FIGHTER, { items: [HEAL] }) };
    expect(over(run(healer, s), 101, PLAIN, 'durability')).toBeGreaterThan(
      over(run(shop, game([MARKSMAN], [FIGHTER])), 101, PLAIN, 'durability'),
    );
  });
});

describe('redirect', () => {
  it('protects an ally and costs the holder durability', () => {
    const shop = shopOf({
      [PLAIN]: entry('Plain'),
      101: entry('Vow', [
        effect(
          'Vow',
          { redirect: { value: 0.14, healthAbove: 0.3 } },
          {
            kinds: ['allyProtect'],
            conditions: { requiresAlly: true },
          },
        ),
      ]),
    });
    const r = run(shop, game([MARKSMAN], [FIGHTER]));
    expect(over(r, 101, PLAIN, 'allyProtect')).toBeGreaterThan(0);
    expect(over(r, 101, PLAIN, 'durability')).toBeLessThan(0);
    const alone = run(shop, game([MARKSMAN]));
    expect(pick(alone, 101).inactive).toEqual(['Vow']);
  });
});

describe('extra damage terms', () => {
  it('values base AD and current-health damage', () => {
    const shop = shopOf({
      [PLAIN]: entry('Plain'),
      101: entry('Blade', [
        effect('Blade', {
          damage: {
            flat: flat(0),
            apRatio: 0,
            adRatio: 0,
            targetMaxHealthRatio: 0,
            healthRatio: 0,
            targetCurrentHealthRatio: 0.09,
          },
        }),
      ]),
      102: entry('Spellblade', [
        effect('Spellblade', {
          damage: {
            flat: flat(0),
            apRatio: 0,
            adRatio: 0,
            targetMaxHealthRatio: 0,
            healthRatio: 0,
            ratios: { baseAd: 2 },
          },
        }),
      ]),
    });
    const r = run(shop, game([MARKSMAN]));
    expect(over(r, 101, PLAIN, 'damage')).toBeGreaterThan(0);
    expect(over(r, 102, PLAIN, 'damage')).toBeGreaterThan(0);
  });
});

describe('partly valued effects', () => {
  const shop = shopOf({
    [PLAIN]: entry('Plain'),
    101: entry('Vow', [
      effect(
        'Sacrifice',
        {
          redirect: { value: 0.14 },
          selfHeal: { ...flat(0), ratios: { allyDamageDealt: 0.12 } },
        },
        { conditions: { requiresAlly: true } },
      ),
      effect(
        'Plain heal',
        { selfHeal: flat(100) },
        {
          unread: [{ token: '15%', family: 'N% increased size', kind: 'amount' }],
        },
      ),
      effect(
        'Stacks',
        { selfHeal: flat(100) },
        {
          slot: 'pass2',
          unread: [{ token: '5', family: 'count: N times', kind: 'count' }],
        },
      ),
      effect('Mystery', {}, { slot: 'pass3' }),
    ]),
  });
  it('lists an effect with an unread amount or a not-modelled part, apart from counts', () => {
    const p = pick(run(shop, game([MARKSMAN], [FIGHTER])), 101);
    expect(p.partlyValued).toEqual(['Sacrifice', 'Plain heal']);
    expect(p.unreadCounts).toEqual(['Stacks']);
    expect(p.unvalued).toEqual(['Mystery']);
    expect(p.inactive).toEqual([]);
  });
  it('puts an effect in one list only', () => {
    const p = pick(run(shop, game([MARKSMAN])), 101);
    expect(p.inactive).toEqual(['Sacrifice']);
    expect(p.partlyValued).toEqual(['Plain heal']);
  });
});
