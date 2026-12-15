/**
 * Unit tests of the draft item model (D-177) on small synthetic shops in the
 * v2 schema: one or more per context dimension, each built so the expected
 * order follows from the construction. The real-catalog relations live in
 * `draft-items-metamorphic.test.ts`.
 */

import { describe, expect, it } from 'vitest';

import {
  championProfilesSchema,
  itemPriorsExportSchema,
  itemShopSchema,
  type ChampionProfile,
  type ChampionProfiles,
  type ChampionTagsMap,
  type GameState,
  type ItemEffect,
  type ItemPriorsExport,
  type ItemShop,
  type ItemShopEntry,
  type ItemsMap,
  type PlayerState,
  type Role,
} from '@draftorb/shared';

import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  buildContext,
  combineScore,
  estimateGoldInHand,
  laneShare,
  planPurchase,
  priorShares,
  recommendDraftItems,
  standardise,
  type DraftItemInput,
  type DraftItemResult,
} from '../src/index.js';

// --- Synthetic data ----------------------------------------------------------------

const g = (base: number, perLevel: number): { base: number; perLevel: number } => ({
  base,
  perLevel,
});

const profile = (
  cls: ChampionProfile['class'],
  damage: ChampionProfile['damage'],
  extra: Partial<ChampionProfile> = {},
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
  ...extra,
});

const TANK = 1;
const MAGE = 2;
const AD = 3;
const AP = 4;
const ENCHANTER = 5;
const AD2 = 6;
const AP2 = 7;
const PROFILES: ChampionProfiles = championProfilesSchema.parse({
  [TANK]: profile('tank', 'MIXED'),
  [MAGE]: profile('mage', 'AP', { attackRange: 550 }),
  [AD]: profile('marksman', 'AD', { attackRange: 550 }),
  [AP]: profile('mage', 'AP', { attackRange: 550 }),
  [ENCHANTER]: profile('enchanter', 'AP', { attackRange: 550 }),
  [AD2]: profile('fighter', 'AD'),
  [AP2]: profile('mage', 'AP', { attackRange: 550 }),
});

const effect = (extra: Partial<ItemEffect>): ItemEffect => ({
  slot: 'pass',
  unique: true,
  active: false,
  kinds: [],
  magnitudes: {},
  conditions: {},
  valued: true,
  unread: [],
  ...extra,
});

const entry = (
  name: string,
  stats: ItemShopEntry['stats'],
  extra: Partial<ItemShopEntry> = {},
): ItemShopEntry => ({
  name,
  kind: 'legendary',
  cost: 3000,
  stats,
  groups: [],
  effects: [],
  ...extra,
});

const shopOf = (items: ItemShop['items']): ItemShop =>
  itemShopSchema.parse({
    schemaVersion: 3,
    patch: '16.24',
    source: { url: 'synthetic', license: 'test' },
    items,
  });

const priced = (id: number, goldTotal: number, from: number[] = []): ItemsMap[string] => ({
  id,
  name: String(id),
  icon: `${id}.png`,
  goldTotal,
  purchasable: true,
  tags: [],
  from,
  into: [],
  stats: {},
});

const ARMOR = 100;
const MR = 101;
const AP_ITEM = 102;
/** Three cheap owned legendaries that move the slot without moving the matchup. */
const FILLERS = [190, 191, 192];
const fillers = Object.fromEntries(
  FILLERS.map((id) => [id, entry(`Filler ${id}`, { mana: 1 }, { cost: 0 })]),
);
const BASIC = shopOf({
  [ARMOR]: entry('Armor', { hp: 300, armor: 70 }),
  [MR]: entry('Magic resist', { hp: 300, mr: 70 }),
  [AP_ITEM]: entry('Ability power', { ap: 120 }),
  ...fillers,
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

const state = (
  me: PlayerState,
  enemies: PlayerState[],
  extra: Partial<GameState> = {},
): GameState => ({ time: 900, me, allies: [], enemies, ...extra });

/**
 * Mechanism tests run on neutral weights: the calibrated ones (draft-config.ts)
 * are measured on real purchases and change with every calibration, while
 * these tests check that each mechanism moves the ranking the right way.
 */
const NEUTRAL_TERMS = {
  durability: 1,
  damage: 1,
  allyProtect: 1,
  teamAmp: 1,
  counter: 1,
  utility: 1,
};
const perRole = <T>(v: T) => ({ TOP: v, JUNGLE: v, MID: v, ADC: v, SUPPORT: v });
const CONFIG = {
  ...DEFAULT_DRAFT_ITEM_CONFIG,
  termWeights: perRole(NEUTRAL_TERMS),
  analyticWeight: perRole(1),
  contextWeight: perRole(1),
  affordWeight: perRole(0.1),
  topItems: 50,
};

const run = (s: GameState, extra: Partial<DraftItemInput> = {}): DraftItemResult =>
  recommendDraftItems({
    state: s,
    shop: BASIC,
    profiles: PROFILES,
    items: {},
    role: 'TOP',
    config: CONFIG,
    ...extra,
  });
const first = (s: GameState, extra: Partial<DraftItemInput> = {}): number | undefined =>
  run(s, extra).picks[0]?.itemId;
const rankOf = (r: DraftItemResult, id: number): number =>
  r.picks.findIndex((p) => p.itemId === id);

// --- Damage type and lane focus ------------------------------------------------------

describe('damage type', () => {
  it('answers the enemy damage type', () => {
    expect(first(state(player(TANK), [player(AD), player(AD2)]))).toBe(ARMOR);
    expect(first(state(player(TANK), [player(AP), player(AP2)]))).toBe(MR);
  });
  it('depends on who I am', () => {
    expect(first(state(player(MAGE), [player(AD)]))).toBe(AP_ITEM);
  });
  it('reports the physical share of the enemy damage', () => {
    expect(run(state(player(TANK), [player(AD)])).physicalShare).toBe(1);
    expect(run(state(player(TANK), [player(AP)])).physicalShare).toBe(0);
    expect(run(state(player(TANK), [])).physicalShare).toBe(0.5);
  });
});

describe('lane focus', () => {
  const enemies = [player(AD), player(AP)];
  const lane = (topLaner: number, other: number): DraftItemInput['lane'] => ({
    allies: [],
    enemies: [
      { championId: topLaner, role: 'TOP' },
      { championId: other, role: 'MID' },
    ],
  });
  it('weighs the lane opponent more for the first item', () => {
    expect(first(state(player(TANK), enemies), { lane: lane(AD, AP) })).toBe(ARMOR);
    expect(first(state(player(TANK), enemies), { lane: lane(AP, AD) })).toBe(MR);
  });
  it('no longer favours the lane opponent at slot 4', () => {
    const late = state(player(TANK, { items: FILLERS }), enemies, { time: 1600 });
    const result = run(late, { lane: lane(AD, AP) });
    expect(result.slot).toBe(4);
    // Lane focus 0 at slot 4: the mid laner's larger damage share wins.
    expect(result.picks[0]?.itemId).toBe(MR);
  });
});

// --- Counters ------------------------------------------------------------------------

describe('healing and shield counters', () => {
  const ANTI_HEAL = 110;
  const PLAIN = 111;
  const LIFE_STEAL = 112;
  const SHIELD_ITEM = 113;
  const ANTI_SHIELD = 114;
  const shop = shopOf({
    [ANTI_HEAL]: entry(
      'Anti-heal',
      { ap: 60 },
      { effects: [effect({ name: 'Wounds', kinds: ['antiHeal'], magnitudes: { antiHeal: 0.4 } })] },
    ),
    [PLAIN]: entry('Plain', { ap: 70 }),
    [ANTI_SHIELD]: entry(
      'Anti-shield',
      { ap: 60 },
      // The schema has no anti-shield magnitude: such an effect is always `valued: false`.
      { effects: [effect({ name: 'Reaver', kinds: ['antiShield'], valued: false })] },
    ),
    [LIFE_STEAL]: entry('Life steal', { ad: 50, lifeSteal: 15 }, { kind: 'component' }),
    [SHIELD_ITEM]: entry(
      'Shield',
      { ad: 50 },
      {
        kind: 'component',
        effects: [
          effect({
            kinds: ['selfShield'],
            magnitudes: { selfShield: { min: 200, max: 400, by: 'level' } },
          }),
        ],
      },
    ),
  });
  const ranking = (enemyItems: number[]): number[] =>
    run(state(player(MAGE), [player(AD, { items: enemyItems })]), { shop }).picks.map(
      (p) => p.itemId,
    );

  it('an anti-heal effect gains against healing enemies', () => {
    const plain = ranking([]);
    const healing = ranking([LIFE_STEAL]);
    expect(plain.indexOf(PLAIN)).toBeLessThan(plain.indexOf(ANTI_HEAL));
    expect(healing.indexOf(ANTI_HEAL)).toBeLessThan(healing.indexOf(PLAIN));
  });
  // Counters are valued from their kind (no parsed magnitude needed).
  it('an anti-shield effect gains against shielding enemies', () => {
    const plain = ranking([]);
    const shielded = ranking([SHIELD_ITEM]);
    expect(shielded.indexOf(ANTI_SHIELD)).toBeLessThan(plain.indexOf(ANTI_SHIELD));
  });
  it('reports an effect with no parsed magnitude as unvalued', () => {
    const unvalued = shopOf({
      [PLAIN]: entry(
        'Plain',
        { ap: 70 },
        { effects: [effect({ name: 'Mystery', kinds: ['allyBuff'], valued: false })] },
      ),
    });
    const pick = run(state(player(MAGE), [player(AD)]), { shop: unvalued }).picks[0];
    expect(pick?.unvalued).toEqual(['Mystery']);
    expect(pick?.inactive).toEqual([]);
  });
  // Shop schema v3 stores magnitudes the value model does not use yet (D-177):
  // an effect holding only those must still read "Not valued", never valued at 0.
  it('reports an effect whose parsed magnitudes the model does not use as unvalued', () => {
    const parsedOnly = shopOf({
      [PLAIN]: entry(
        'Plain',
        { ap: 70 },
        {
          effects: [
            // Only parts on the registry's not-modelled list (D-177 phase 2).
            effect({
              name: 'Ally speed',
              magnitudes: {
                buffs: [
                  {
                    stats: { moveSpeedPct: { min: 30, max: 30, by: 'none' } },
                    seconds: 4,
                    to: 'allies',
                  },
                ],
              },
            }),
            effect({
              name: 'Ally damage heal',
              kinds: ['selfHeal'],
              magnitudes: {
                selfHeal: { min: 0, max: 0, by: 'none', ratios: { allyDamageDealt: 0.12 } },
              },
            }),
            effect({
              name: 'Flat',
              kinds: ['selfShield'],
              magnitudes: { selfShield: { min: 150, max: 150, by: 'none' } },
            }),
          ],
        },
      ),
    });
    const pick = run(state(player(MAGE), [player(AD)]), { shop: parsedOnly }).picks[0];
    expect(pick?.unvalued).toEqual(['Ally speed', 'Ally damage heal']);
  });
});

// --- Conditions and groups -------------------------------------------------------------

describe('effect conditions', () => {
  const GATED = 120;
  const RIVAL = 121;
  const HEALTH = 122;
  const gated = (withEffect: boolean): ItemShop =>
    shopOf({
      [GATED]: entry(
        'Gated',
        { hp: 800 },
        {
          effects: withEffect
            ? [
                effect({
                  name: 'Heart',
                  kinds: ['selfHeal'],
                  magnitudes: { selfHeal: { min: 1200, max: 1200, by: 'none' } },
                  conditions: { minStat: [{ stat: 'bonusHealth', value: 1500 }] },
                }),
              ]
            : [],
        },
      ),
      [RIVAL]: entry('Rival', { hp: 300, armor: 45, mr: 45 }),
      [HEALTH]: entry('Health', { hp: 800 }, { kind: 'component', cost: 900 }),
    });
  const at = (owned: number[], withEffect = true): DraftItemResult =>
    run(state(player(TANK, { items: owned }), [player(AD), player(AP)]), {
      shop: gated(withEffect),
    });

  it('a stat-gated effect below its threshold is inactive and adds nothing', () => {
    const pick = at([]).picks.find((p) => p.itemId === GATED);
    expect(pick?.inactive).toEqual(['Heart']);
    expect(pick?.gains).toEqual(at([], false).picks.find((p) => p.itemId === GATED)?.gains);
  });
  it('owned item health unlocks it: active, valued, ranked higher', () => {
    const below = at([]);
    const above = at([HEALTH]);
    const pick = above.picks.find((p) => p.itemId === GATED);
    expect(pick?.inactive).toEqual([]);
    expect(pick?.gains.durability).toBeGreaterThan(
      at([HEALTH], false).picks.find((p) => p.itemId === GATED)?.gains.durability ?? Infinity,
    );
    expect(rankOf(below, GATED)).toBe(1);
    expect(rankOf(above, GATED)).toBe(0);
  });

  const LOCKET = 130;
  const SOLO = 131;
  const allyShop = shopOf({
    [LOCKET]: entry(
      'Ally shield',
      { hp: 200, armor: 25, mr: 25 },
      {
        effects: [
          effect({
            name: 'Devotion',
            active: true,
            kinds: ['allyProtect'],
            magnitudes: { allyShield: { min: 300, max: 400, by: 'level' } },
            conditions: { requiresAlly: true, area: true },
            cooldown: 90,
          }),
        ],
      },
    ),
    [SOLO]: entry('Solo', { hp: 250, armor: 30, mr: 30 }),
  });
  const support = (allies: PlayerState[]): DraftItemResult =>
    run(state(player(ENCHANTER), [player(AD), player(AP)], { allies }), {
      shop: allyShop,
      role: 'SUPPORT',
    });

  it('an ally-gated effect is active with allies and wins', () => {
    const result = support([player(AD2), player(AP2)]);
    expect(result.picks[0]?.itemId).toBe(LOCKET);
    expect(result.picks[0]?.inactive).toEqual([]);
  });
  it('without allies it is inactive and ranks lower', () => {
    const result = support([]);
    expect(result.picks.find((p) => p.itemId === LOCKET)?.inactive).toEqual(['Devotion']);
    expect(result.picks[0]?.itemId).toBe(SOLO);
  });
});

describe('uniqueness groups', () => {
  it('never proposes an item sharing a group with an owned item', () => {
    const shop = shopOf({
      [AP_ITEM]: entry('Ability power', { ap: 120 }),
      140: entry('Pen', { ap: 70, magicPenPct: 40 }, { groups: ['Blight'] }),
      141: entry('Blight part', { mr: 20 }, { kind: 'component', cost: 900, groups: ['Blight'] }),
    });
    const ids = (owned: number[]): number[] =>
      run(state(player(MAGE, { items: owned }), [player(AD)]), { shop }).picks.map((p) => p.itemId);
    expect(ids([])).toContain(140);
    expect(ids([141])).not.toContain(140);
  });
  it('still proposes the upgrade of an owned group member it is built from', () => {
    const shop = shopOf({
      [AP_ITEM]: entry('Ability power', { ap: 120 }),
      150: entry('Upgrade', { ap: 60, mana: 600 }, { groups: ['Manaflow'] }),
      151: entry('Tear', { mana: 240 }, { kind: 'component', cost: 400, groups: ['Manaflow'] }),
    });
    const items: ItemsMap = { 150: priced(150, 2400, [151]), 151: priced(151, 400) };
    const ids = (owned: number[]): number[] =>
      run(state(player(MAGE, { items: owned }), [player(AD)]), { shop, items }).picks.map(
        (p) => p.itemId,
      );
    expect(ids([151])).toContain(150);
  });
});

// --- Slot, role, leads, timing ----------------------------------------------------------

describe('slot horizon', () => {
  const QUICK = 150;
  const SLOW = 151;
  const shop = shopOf({
    [QUICK]: entry('Quick', { armor: 40, hp: 200 }, { cost: 2000 }),
    [SLOW]: entry('Slow', { armor: 60, hp: 380 }, { cost: 3400 }),
    ...fillers,
  });
  const at = (owned: number[], time: number): number | undefined =>
    first(state(player(TANK, { items: owned, cs: 0 }), [player(AD)], { time }), {
      shop,
      role: 'SUPPORT',
    });
  it('the first item favours what is finished sooner; a later slot takes the bigger item', () => {
    expect(at([], 420)).toBe(QUICK);
    expect(at(FILLERS, 1560)).toBe(SLOW);
  });
});

describe('role weights', () => {
  const ALLY = 160;
  const shop = shopOf({
    [ALLY]: entry(
      'Ally heal',
      { hp: 150, healShieldPower: 10 },
      {
        effects: [
          effect({
            name: 'Mend',
            kinds: ['allyProtect'],
            magnitudes: { allyHeal: { min: 150, max: 350, by: 'level' } },
            conditions: { area: true },
          }),
        ],
      },
    ),
    [ARMOR]: entry('Armor', { hp: 300, armor: 70 }),
  });
  // The role's job is a weight per role (calibrated in draft-config.ts).
  const as = (role: Role): number | undefined =>
    first(state(player(ENCHANTER), [player(AD)], { allies: [player(AD2), player(AP2)] }), {
      shop,
      role,
      config: { ...CONFIG, termWeights: DEFAULT_DRAFT_ITEM_CONFIG.termWeights },
    });
  it('the same champion takes the ally item as SUPPORT and the armor as TOP', () => {
    expect(as('SUPPORT')).toBe(ALLY);
    expect(as('TOP')).toBe(ARMOR);
  });
});

describe('leads', () => {
  const DAMAGE = 170;
  const GUARD = 171;
  const shop = shopOf({
    [DAMAGE]: entry('Damage', { ad: 55 }),
    [GUARD]: entry('Guard', { hp: 350, armor: 40 }),
  });
  const me = (extra: Partial<PlayerState> = {}): PlayerState => player(AD2, extra);
  const enemies = [player(AD)];
  const pick = (s: GameState, extra: Partial<DraftItemInput> = {}): number | undefined =>
    first(s, { shop, ...extra });

  it('a forced lead moves the pick: offense ahead, durability behind', () => {
    const s = state(me(), enemies);
    expect(pick(s, { lead: 'ahead' })).toBe(DAMAGE);
    expect(pick(s, { lead: 'behind' })).toBe(GUARD);
  });
  it('reads my lead and my team lead separately; they can disagree', () => {
    const s = state(me({ kills: 6 }), [player(AD, { deaths: 6 })], { kills: -10 });
    const r = run(s, { shop });
    expect(r.myLead).toBe('ahead');
    expect(r.teamLead).toBe('behind');
    const even = run(state(me(), enemies, { kills: 0 }), { shop });
    expect([even.myLead, even.teamLead]).toEqual(['even', 'even']);
  });
  it('a forced scenario reports both leads', () => {
    const r = run(state(me(), enemies), { shop, lead: 'behind' });
    expect([r.myLead, r.teamLead]).toEqual(['behind', 'behind']);
  });
  it('scenarios rank the same candidates as if ahead and as if behind', () => {
    const r = run(state(me(), enemies), { shop, scenarios: true });
    expect(r.scenarios?.ahead[0]).toBe(DAMAGE);
    expect(r.scenarios?.behind[0]).toBe(GUARD);
  });
});

describe('composition timing', () => {
  const tag = (championId: number, early: boolean, late: boolean): ChampionTagsMap[string] => ({
    championId,
    damageType: 'NONE',
    archetype: 'unknown',
    hardEngage: false,
    peel: false,
    poke: false,
    waveclear: false,
    scaling: { early, mid: true, late },
    range: 'MELEE',
    ccCount: 0,
  });
  const context = (tags: ChampionTagsMap) =>
    buildContext(
      {
        state: state(player(TANK), [player(AD), player(AP)]),
        shop: BASIC,
        profiles: PROFILES,
        items: {},
        championTags: tags,
        role: 'TOP',
      },
      CONFIG,
    );
  it('reads which team scales later from the champion tags', () => {
    const late = { [TANK]: tag(TANK, false, true) };
    const early = { [AD]: tag(AD, true, false), [AP]: tag(AP, true, false) };
    expect(context({ ...late, ...early }).timing).toBe(1);
    expect(
      context({
        [TANK]: tag(TANK, true, false),
        [AD]: tag(AD, false, true),
        [AP]: tag(AP, false, true),
      }).timing,
    ).toBe(-1);
    expect(context({}).timing).toBe(0);
  });
});

// --- Gold and purchase path ----------------------------------------------------------------

describe('gold in hand', () => {
  const at = (extra: Partial<PlayerState>): number =>
    estimateGoldInHand(player(TANK, { cs: 60, ...extra }), 600, 'TOP', {}, CONFIG);
  it('rises with minions, kills and assists, and drops with owned item gold', () => {
    expect(at({ cs: 80 })).toBeGreaterThan(at({}));
    expect(at({ kills: 2 })).toBeGreaterThan(at({}));
    expect(at({ assists: 2 })).toBeGreaterThan(at({}));
    const items: ItemsMap = { 9: priced(9, 1000) };
    expect(
      estimateGoldInHand(player(TANK, { cs: 60, items: [9] }), 600, 'TOP', items, CONFIG),
    ).toBe(at({}) - 1000);
  });
  it('never goes below zero', () => {
    expect(at({ cs: 0, items: [] })).toBeGreaterThanOrEqual(0);
    const items: ItemsMap = { 9: priced(9, 50_000) };
    expect(estimateGoldInHand(player(TANK, { items: [9] }), 60, 'TOP', items, CONFIG)).toBe(0);
  });
});

describe('build path', () => {
  const TARGET = 1;
  const PART = 3;
  const OTHER = 4;
  const items: ItemsMap = {
    [TARGET]: priced(TARGET, 3000, [PART, OTHER]),
    [PART]: priced(PART, 1000),
    [OTHER]: priced(OTHER, 800),
  };
  // One term: 1 per point of the part, 2 for the finished item.
  const value = (inventory: readonly number[]): number[] => [
    inventory.includes(TARGET)
      ? 2
      : (inventory.includes(PART) ? 0.6 : 0) + (inventory.includes(OTHER) ? 0.2 : 0),
  ];
  const plan = (owned: number[], goldInHand: number) =>
    planPurchase({
      target: TARGET,
      items,
      fallbackCost: 3000,
      owned,
      value,
      weights: [1],
      goldInHand,
      goldPerSecond: 2,
      horizonSeconds: 600,
    });

  it('buys the best gain per gold first and reports it as the first step', () => {
    const p = plan([], 0);
    expect(p.steps.map((s) => s.itemId)).toEqual([PART, OTHER, TARGET]);
    expect(p.steps[0]).toEqual({ itemId: PART, gold: 1000, seconds: 500 });
    expect(p.gold).toBe(3000);
    expect(p.seconds).toBe(1500);
  });
  it('counts owned components: less gold left, sooner finished', () => {
    const owned = plan([PART], 0);
    expect(owned.gold).toBe(2000);
    expect(owned.steps.map((s) => s.itemId)).toEqual([OTHER, TARGET]);
    expect(owned.seconds).toBeLessThan(plan([], 0).seconds);
  });
  it('gold in hand shortens the time to finish', () => {
    expect(plan([], 1000).seconds).toBe(1000);
    expect(plan([], 5000).seconds).toBe(0);
    expect(plan([], 1000).mean[0]).toBeGreaterThan(plan([], 0).mean[0] ?? Infinity);
  });
  it('shortens `seconds` of the same item in the ranking', () => {
    const shop = shopOf({ [TARGET]: entry('Target', { armor: 60 }) });
    const at = (cs: number): number =>
      run(state(player(TANK, { cs }), [player(AD)], { time: 300 }), { shop, items }).picks[0]
        ?.seconds ?? 0;
    expect(at(200)).toBeLessThan(at(50));
  });
});

// --- Focus and allies ---------------------------------------------------------------------

describe('focus', () => {
  it('follows the highlighted enemy', () => {
    const enemies = [player(AD), player(AP)];
    expect(first(state(player(TANK), enemies), { focus: [AP] })).toBe(MR);
    expect(first(state(player(TANK), enemies), { focus: [AD] })).toBe(ARMOR);
    expect(run(state(player(TANK), enemies), { focus: [AP] }).fedEnemies).toContain(AP);
  });
});

describe('allies already bring', () => {
  const AURA = 180;
  const PLAIN_MR = 181;
  const aura = shopOf({
    [AURA]: entry(
      'Aura',
      { hp: 350, mr: 50 },
      {
        effects: [
          effect({
            name: 'Unmake',
            kinds: ['damageAmp'],
            magnitudes: { damageTaken: { value: 0.12, school: 'magic', team: true } },
          }),
        ],
      },
    ),
    [PLAIN_MR]: entry('Plain MR', { hp: 350, mr: 55 }),
  });
  const pick = (allies: PlayerState[]): number | undefined =>
    first(state(player(TANK), [player(AP)], { allies }), { shop: aura });

  it('values a team damage amplifier by what the team deals', () => {
    expect(pick([player(AP), player(AP2)])).toBe(AURA);
    expect(pick([player(AD), player(AD2)])).toBe(PLAIN_MR);
  });
  it('does not value an amplifier an ally already brings', () => {
    expect(pick([player(AP, { items: [AURA] }), player(AP2)])).toBe(PLAIN_MR);
  });
});

// --- Priors ---------------------------------------------------------------------------------

describe('prior back-off', () => {
  const A = 1;
  const B = 2;
  const NEW = 3;
  const candidates = [A, B, NEW];
  const modelShare = new Map([
    [A, 0.2],
    [B, 0.2],
    [NEW, 0.6],
  ]);
  const priors = (slot: Partial<ItemPriorsExport['slots'][string]>): ItemPriorsExport =>
    itemPriorsExportSchema.parse({
      schemaVersion: 1,
      patch: '16.24',
      myRole: 'TOP',
      patches: ['16.24'],
      slots: {
        '1': {
          role: {},
          classes: {},
          champions: {},
          contexts: {},
          players: 0,
          classPlayers: {},
          championPlayers: {},
          ...slot,
        },
      },
    });
  const shares = (p: ItemPriorsExport | undefined) =>
    priorShares({
      priors: p,
      slotKey: '1',
      championId: TANK,
      championClass: 'tank',
      candidates,
      modelShare,
      config: CONFIG,
    });

  it('uses the champion level when the champion has observations', () => {
    const s = shares(
      priors({
        role: { [A]: 50 },
        classes: { tank: { [A]: 30 } },
        champions: { [TANK]: { [B]: 40 } },
      }),
    );
    expect(s.get(B)?.level).toBe('champion');
    expect(s.get(B)?.share).toBe(1);
    expect(s.get(B)?.p).toBeGreaterThan(s.get(A)?.p ?? Infinity);
  });
  it('backs off to the class, then the role, then the model', () => {
    expect(
      shares(priors({ role: { [A]: 50 }, classes: { tank: { [B]: 30 } } })).get(A)?.level,
    ).toBe('class');
    expect(shares(priors({ role: { [A]: 50 } })).get(A)?.level).toBe('role');
    const model = shares(undefined);
    expect(model.get(NEW)).toEqual({
      p: 0.6,
      level: 'model',
      share: 0,
      n: 0,
      players: 0,
      lift: { profile: 0, team: 0, me: 0 },
    });
  });
  it('probabilities sum to one and an unobserved item keeps a share from its value', () => {
    const s = shares(priors({ role: { [A]: 50, [B]: 50 } }));
    const total = [...s.values()].reduce((sum, x) => sum + x.p, 0);
    expect(total).toBeCloseTo(1, 12);
    expect(s.get(NEW)?.share).toBe(0);
    expect(s.get(NEW)?.p).toBeGreaterThan(0);
  });

  it('an item no one bought is still ranked, by its value', () => {
    const shop = shopOf({
      [A]: entry('Observed', { armor: 20 }),
      [B]: entry('Observed too', { armor: 25 }),
      [NEW]: entry('New this patch', { hp: 400, armor: 70 }),
      4: entry('New and weak', { armor: 5 }),
    });
    const p = priors({ role: { [A]: 30, [B]: 30 } });
    const r = run(state(player(TANK), [player(AD)]), { shop, priors: p });
    const ids = r.picks.map((x) => x.itemId);
    expect(ids).toContain(NEW);
    expect(ids.indexOf(NEW)).toBeLessThan(ids.indexOf(4));
    expect(r.picks.find((x) => x.itemId === NEW)?.prior?.p).toBeGreaterThan(0);
  });
  it('ignores priors exported for another role', () => {
    const r = run(state(player(TANK), [player(AD)]), {
      priors: priors({ role: { [ARMOR]: 99 } }),
      role: 'SUPPORT',
    });
    expect(r.picks.every((x) => x.prior === null)).toBe(true);
  });
});

// --- Degradation -----------------------------------------------------------------------------

describe('degradation', () => {
  it('handles an unknown champion, unknown items, no enemies and an empty shop', () => {
    expect(() => run(state(player(999), [player(AD, { items: [12345] })]))).not.toThrow();
    expect(run(state(player(TANK, { items: [12345] }), [])).picks.length).toBeGreaterThan(0);
    expect(run(state(player(TANK), [player(AD)]), { shop: shopOf({}) }).picks).toEqual([]);
    for (const p of run(state(player(999), [])).picks) expect(Number.isFinite(p.score)).toBe(true);
  });
  it('is deterministic', () => {
    const s = state(player(TANK), [player(AD), player(AP)]);
    expect(run(s)).toEqual(run(s));
  });
});

// --- Context lifts (observed context response) ---------------------------------------------
describe('context lifts', () => {
  const MR_ITEM = 1;
  const ARMOR_ITEM = 2;
  const RARE = 3;
  const candidates = [MR_ITEM, ARMOR_ITEM, RARE];
  const modelShare = new Map(candidates.map((id) => [id, 1 / 3]));
  // Players bought the MR item more often against AP teams, the armor item
  // against AD teams; the rare item was never bought at this slot.
  const priors = itemPriorsExportSchema.parse({
    schemaVersion: 1,
    patch: '16.24',
    myRole: 'TOP',
    patches: ['16.24'],
    slots: {
      '1': {
        role: { [MR_ITEM]: 50, [ARMOR_ITEM]: 50 },
        classes: {},
        champions: {},
        players: 40,
        classPlayers: {},
        championPlayers: {},
        contexts: {
          'profile:AP': { role: { [MR_ITEM]: 40, [ARMOR_ITEM]: 10 }, classes: {} },
          'profile:AD': { role: { [MR_ITEM]: 10, [ARMOR_ITEM]: 40 }, classes: {} },
        },
      },
    },
  });
  const lifts = (profile: string) =>
    priorShares({
      priors,
      slotKey: '1',
      championId: TANK,
      championClass: 'tank',
      candidates,
      modelShare,
      contextKeys: { profile, team: 'team:even', me: 'me:even' },
      config: CONFIG,
    });

  it('lifts what players buy more often in this context, against its siblings', () => {
    const ap = lifts('profile:AP');
    const ad = lifts('profile:AD');
    expect(ap.get(MR_ITEM)?.lift.profile).toBeGreaterThan(0);
    expect(ap.get(ARMOR_ITEM)?.lift.profile).toBeLessThan(0);
    expect(ad.get(ARMOR_ITEM)?.lift.profile).toBeGreaterThan(0);
    expect(ad.get(MR_ITEM)?.lift.profile).toBeLessThan(0);
  });
  it('gives no lift to an item never bought at this level, nor without context rows', () => {
    expect(lifts('profile:AP').get(RARE)?.lift.profile).toBe(0);
    expect(lifts('profile:mixed').get(MR_ITEM)?.lift.profile).toBe(0);
    expect(lifts('profile:AP').get(MR_ITEM)?.lift.team).toBe(0);
  });
  it('shrinks a thin context toward no lift', () => {
    const thin = itemPriorsExportSchema.parse({
      ...priors,
      slots: {
        '1': {
          ...priors.slots['1'],
          contexts: {
            'profile:AP': { role: { [MR_ITEM]: 4, [ARMOR_ITEM]: 1 }, classes: {} },
            'profile:AD': { role: { [MR_ITEM]: 1, [ARMOR_ITEM]: 4 }, classes: {} },
          },
        },
      },
    });
    const strong = lifts('profile:AP').get(MR_ITEM)?.lift.profile ?? 0;
    const weak =
      priorShares({
        priors: thin,
        slotKey: '1',
        championId: TANK,
        championClass: 'tank',
        candidates,
        modelShare,
        contextKeys: { profile: 'profile:AP', team: 'team:even', me: 'me:even' },
        config: CONFIG,
      }).get(MR_ITEM)?.lift.profile ?? 0;
    expect(weak).toBeGreaterThan(0);
    expect(weak).toBeLessThan(strong);
  });
});

// --- Score parts -----------------------------------------------------------------------------
describe('score parts', () => {
  it('laneShare: the share of the lane phase left when finished, times the lane focus', () => {
    // 840 s lane end (D-020): at 240 s, 600 s of lane left.
    expect(laneShare(240, 300, 1, 840)).toBeCloseTo(0.5);
    expect(laneShare(240, 300, 0.65, 840)).toBeCloseTo(0.325);
    expect(laneShare(240, 700, 1, 840)).toBe(0);
    expect(laneShare(900, 10, 1, 840)).toBe(0);
    expect(laneShare(240, 300, 0, 840)).toBe(0);
  });
  it('combineScore adds every part with its weight', () => {
    const config = {
      ...CONFIG,
      liftWeight: { profile: 1, team: 2, me: 3 },
      analyticWeight: perRole(0.5),
      contextWeight: perRole(0.25),
      affordWeight: perRole(0.1),
      laneValueWeight: perRole(2),
    };
    const lift = { profile: 0.1, team: 0.2, me: 0.3 };
    // -1 + (0.1 + 0.4 + 0.9) + 0.5*2 + 0.25*4 - 0.1*5 + 2*0.5
    expect(combineScore(-1, lift, 2, 4, 5, 0.5, 'TOP', config)).toBeCloseTo(2.9);
    expect(combineScore(-1, null, 0, 0, 0, 0, 'TOP', config)).toBe(-1);
  });
  it('standardise: z over the candidates, zc on the same scale from the matchup part', () => {
    const { z, zc, sd } = standardise([1, 2, 3], [1, 1, 1]);
    expect(sd).toBeCloseTo(Math.sqrt(2 / 3));
    expect(z.reduce((a, b) => a + b, 0)).toBeCloseTo(0);
    expect(zc[2]).toBeGreaterThan(zc[0] ?? 0);
    // No matchup part: zc is 0 everywhere.
    expect(standardise([1, 2, 3], [1, 2, 3]).zc).toEqual([0, 0, 0]);
    // Equal values do not divide by zero.
    expect(standardise([2, 2], [2, 2]).z).toEqual([0, 0]);
  });
});
