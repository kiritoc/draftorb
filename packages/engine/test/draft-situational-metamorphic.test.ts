/**
 * Metamorphic relations of the situational signals (D-177 phase 2) on the
 * committed 16.24 catalog, items selected by parsed property, with and
 * without the role's priors:
 *
 * - more burst enemies: the gain of low-health heal and shield effects never
 *   falls, and rises for at least one item;
 * - more basic-attack enemies: the same for attack-speed slows and basic
 *   damage reduction;
 * - more healing and shielding on my side: the same for healing received;
 * - an item with none of these properties keeps the same gain when only
 *   these signals change.
 *
 * The gain of an effect is the item's durability gain minus the same item's
 * without those effects (same game, same inventory). Teams keep the damage
 * type of each seat, so only the class mix (and with it the signal) moves.
 * Ranks are recorded; the rank assertion is guarded where the role's weight
 * on the channel that carries the gain is near zero.
 */
import { afterAll, describe, expect, it } from 'vitest';

import type { ChampionProfile, ItemEffect, ItemId, ItemShop, Role } from '@draftorb/shared';

import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  buildContext,
  valuer,
  type Battlefield,
  type DraftItemConfig,
  type DraftItemResult,
} from '../src/index.js';
import {
  FIXTURE_ROLES,
  ITEMS,
  MIXED_DAMAGE,
  PRIORS,
  SHOP,
  allyTeam,
  baseLineup,
  enemyTeam,
  entryOf,
  followedItems,
  gameAt,
  inputOf,
  pickOf,
  profile,
  rankGame,
  type FixtureRole,
  type Game,
  type Lineup,
} from './item-model-fixture.js';

type Mode = 'no priors' | 'priors';
const MODES: readonly Mode[] = ['no priors', 'priors'];
const CONFIG = DEFAULT_DRAFT_ITEM_CONFIG;
/**
 * The support kit is a prior (D-177 answer e): every relation must hold with
 * it halved and doubled too.
 */
const KITS: readonly { readonly label: string; readonly config: DraftItemConfig }[] = [
  0.5, 1, 2,
].map((k) => ({
  label: `kit x${String(k)}`,
  config: {
    ...CONFIG,
    supportKit: {
      base: CONFIG.supportKit.base * k,
      perLevel: CONFIG.supportKit.perLevel * k,
    },
  },
}));
const SLOT = 2;

const ROWS: string[] = [];
afterAll(() => {
  if (process.env.ITEM_MODEL_METRICS === '1') console.log(ROWS.join('\n'));
});

const LEGENDARY: readonly ItemId[] = Object.entries(SHOP.items)
  .filter(([, e]) => e.kind === 'legendary')
  .map(([id]) => Number(id));

/** The item or one of its components (recipe tree) has an effect matching `test`. */
function holds(id: ItemId, test: (e: ItemEffect) => boolean, depth = 0): boolean {
  if (entryOf(id)?.effects.some(test) === true) return true;
  if (depth > 4) return false;
  return (ITEMS[String(id)]?.from ?? []).some((c) => holds(Number(c), test, depth + 1));
}

const lowHealth = (e: ItemEffect): boolean =>
  e.conditions.healthBelow !== undefined &&
  (e.magnitudes.selfHeal !== undefined || e.magnitudes.selfShield !== undefined);
const basicDefence = (e: ItemEffect): boolean =>
  e.magnitudes.attackSpeedSlow !== undefined || e.magnitudes.basicDamageReduction !== undefined;
const receives = (e: ItemEffect): boolean => e.magnitudes.received !== undefined;
/** Every effect a signal of this file can move. */
const situational = (e: ItemEffect): boolean =>
  lowHealth(e) ||
  basicDefence(e) ||
  receives(e) ||
  e.conditions.healthBelow !== undefined ||
  e.magnitudes.redirect?.healthAbove !== undefined ||
  e.magnitudes.critDamageReduction !== undefined ||
  e.kinds.includes('spellShield');

const select = (test: (e: ItemEffect) => boolean): ItemId[] =>
  LEGENDARY.filter((id) => entryOf(id)?.effects.some(test) === true);

function stripped(test: (e: ItemEffect) => boolean): ItemShop {
  const copy = structuredClone(SHOP);
  for (const entry of Object.values(copy.items)) {
    entry.effects = entry.effects.filter((e) => !test(e));
  }
  return copy;
}

const withPriors = (role: FixtureRole, mode: Mode, config: DraftItemConfig = CONFIG) =>
  mode === 'priors' ? { priors: PRIORS[role], config } : { config };

type Classes = readonly ChampionProfile['class'][];
const inClasses = (classes: Classes) => (id: number) => classes.includes(profile(id).class);
const outClasses = (classes: Classes) => (id: number) => !classes.includes(profile(id).class);

function game(role: FixtureRole, lineup: Lineup): Game {
  return gameAt(role, lineup, SLOT, followedItems(role, baseLineup(role), SLOT - 1));
}
function enemiesWhere(role: FixtureRole, test: (id: number) => boolean): Game {
  const base = baseLineup(role);
  const used = new Set([base.me, ...base.allies.map((a) => a.championId)]);
  return game(role, { ...base, enemies: enemyTeam((r: Role) => MIXED_DAMAGE[r], used, test) });
}
function alliesWhere(role: FixtureRole, test: (id: number) => boolean): Game {
  const base = baseLineup(role);
  const used = new Set([base.me, ...base.enemies.map((e) => e.championId)]);
  return game(role, { ...base, allies: allyTeam(role, used, test) });
}

/** Durability gain the effects matching `test` add to each item. */
function effectGains(
  role: FixtureRole,
  mode: Mode,
  g: Game,
  items: readonly ItemId[],
  test: (e: ItemEffect) => boolean,
  config: DraftItemConfig,
): { gains: Map<ItemId, number>; result: DraftItemResult } {
  const result = rankGame(g, withPriors(role, mode, config));
  const without = rankGame(g, { ...withPriors(role, mode, config), shop: stripped(test) });
  const gains = new Map<ItemId, number>();
  for (const id of items) {
    const a = pickOf(result, id);
    const b = pickOf(without, id);
    if (a !== undefined && b !== undefined) gains.set(id, a.gains.durability - b.gains.durability);
  }
  return { gains, result };
}

const meanRank = (r: DraftItemResult, items: readonly ItemId[]): number => {
  const ranks = items.map((id) => r.picks.findIndex((p) => p.itemId === id)).filter((x) => x >= 0);
  return ranks.reduce((a, b) => a + b + 1, 0) / Math.max(ranks.length, 1);
};

interface Relation {
  readonly name: string;
  readonly property: (e: ItemEffect) => boolean;
  readonly strong: (role: FixtureRole) => Game;
  readonly weak: (role: FixtureRole) => Game;
}
const BURST: Classes = ['assassin', 'mage'];
const AUTOS: Classes = ['marksman', 'fighter'];
const CASTERS: Classes = ['mage', 'enchanter'];
const RELATIONS: readonly Relation[] = [
  {
    name: 'more burst enemies: low-health heals and shields',
    property: lowHealth,
    strong: (r) => enemiesWhere(r, inClasses(BURST)),
    weak: (r) => enemiesWhere(r, outClasses(BURST)),
  },
  {
    name: 'more basic-attack enemies: attack-speed slows and basic damage reduction',
    property: basicDefence,
    strong: (r) => enemiesWhere(r, inClasses(AUTOS)),
    weak: (r) => enemiesWhere(r, inClasses(CASTERS)),
  },
  {
    name: 'more healing and shielding on my side: healing received',
    property: receives,
    strong: (r) => alliesWhere(r, inClasses(['enchanter'])),
    weak: (r) => alliesWhere(r, outClasses(['enchanter'])),
  },
];

/**
 * Weight of the durability term on the score: the value channel
 * (analyticWeight) plus the game-over-neutral channel (contextWeight).
 */
const durabilityWeight = (role: FixtureRole): number =>
  CONFIG.termWeights[role].durability * (CONFIG.analyticWeight[role] + CONFIG.contextWeight[role]);

describe('situational signals', () => {
  for (const relation of RELATIONS) {
    const items = select(relation.property);
    it(`${relation.name}: the catalog has items to test`, () => {
      expect(items.length).toBeGreaterThan(0);
    });
    for (const { label, config } of KITS) {
      for (const role of FIXTURE_ROLES) {
        for (const mode of MODES) {
          it(`${relation.name} [${role}, ${mode}, ${label}]`, () => {
            const weak = effectGains(
              role,
              mode,
              relation.weak(role),
              items,
              relation.property,
              config,
            );
            const strong = effectGains(
              role,
              mode,
              relation.strong(role),
              items,
              relation.property,
              config,
            );
            const falls: string[] = [];
            let rises = 0;
            for (const id of items) {
              const before = weak.gains.get(id) ?? 0;
              const after = strong.gains.get(id) ?? 0;
              ROWS.push(
                `${relation.name} | ${role} | ${mode} | ${label} | ${entryOf(id)?.name ?? String(id)} | effect gain ${before.toFixed(4)} -> ${after.toFixed(4)}`,
              );
              if (after < before - 1e-9) falls.push(`${String(id)}: ${before} -> ${after}`);
              if (after > before + 1e-9) rises += 1;
            }
            expect(falls).toEqual([]);
            expect(rises).toBeGreaterThan(0);
            const rankWeak = meanRank(weak.result, items);
            const rankStrong = meanRank(strong.result, items);
            ROWS.push(
              `${relation.name} | ${role} | ${mode} | ${label} | mean rank | ${rankWeak.toFixed(2)} -> ${rankStrong.toFixed(2)}`,
            );
            // Other candidates move with the team change too; the rank is
            // asserted only where the durability channel carries real weight.
            if (durabilityWeight(role) > 0.05) expect(rankStrong).toBeLessThanOrEqual(rankWeak + 1);
          });
        }
      }
    }
  }

  // Boots are ranked apart (only the best is returned): their effect gain is
  // read from the value function on the same games.
  const BOOTS: readonly ItemId[] = Object.entries(SHOP.items)
    .filter(([, e]) => e.kind === 'boots' && e.effects.some(basicDefence))
    .map(([id]) => Number(id));
  for (const role of FIXTURE_ROLES) {
    it(`more basic-attack enemies: boots with basic damage reduction [${role}]`, () => {
      expect(BOOTS.length).toBeGreaterThan(0);
      const gainIn = (g: Game, id: ItemId): number => {
        const ctx = buildContext(inputOf(g), CONFIG);
        const owned = g.me.items;
        const full = valuer(ctx, SHOP, owned, CONFIG).terms([...owned, id]).durability;
        const bare = valuer(ctx, stripped(basicDefence), owned, CONFIG).terms([...owned, id]);
        return full - bare.durability;
      };
      const strong = enemiesWhere(role, inClasses(AUTOS));
      const weak = enemiesWhere(role, inClasses(CASTERS));
      for (const id of BOOTS) {
        const before = gainIn(weak, id);
        const after = gainIn(strong, id);
        ROWS.push(
          `boots basic damage reduction | ${role} | - | ${entryOf(id)?.name ?? String(id)} | effect gain ${before.toFixed(4)} -> ${after.toFixed(4)}`,
        );
        expect(after).toBeGreaterThan(before);
      }
    });
  }

  // Only the signals move (the rest of the game is identical): an item no
  // signal of this file can reach keeps exactly its gains.
  const SIGNALS: readonly Partial<Battlefield>[] = [
    { burst: 0, autoReliance: 0, critShare: 0, allyHealing: 0, allyShielding: 0 },
    { burst: 1, autoReliance: 1, critShare: 0.4, allyHealing: 1, allyShielding: 1 },
  ];
  for (const { label, config } of KITS) {
    for (const role of FIXTURE_ROLES) {
      it(`an item with none of these properties keeps its gains when only the signals change [${role}, ${label}]`, () => {
        const ctx = buildContext(inputOf(game(role, baseLineup(role))), config);
        const [low, high] = SIGNALS.map((s) => valuer(ctx, SHOP, [], config, false, s));
        const plain = LEGENDARY.filter((id) => !holds(id, situational));
        const moved = plain.filter(
          (id) => JSON.stringify(low?.terms([id])) !== JSON.stringify(high?.terms([id])),
        );
        expect(plain.length).toBeGreaterThan(50);
        expect(moved.map((id) => entryOf(id)?.name)).toEqual([]);
        // And the property items do move.
        const touched = LEGENDARY.filter((id) => holds(id, situational)).filter(
          (id) => JSON.stringify(low?.terms([id])) !== JSON.stringify(high?.terms([id])),
        );
        expect(touched.length).toBeGreaterThan(0);
      });
    }
  }
});
