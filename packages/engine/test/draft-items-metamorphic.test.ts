/**
 * Metamorphic relations of `recommendDraftItems` on the real 16.24 shop
 * (D-177): change one thing about the game and check that the ranking moves
 * in the right direction. Relations are stated on item properties read from
 * the shop (stats, effect kinds, magnitudes, conditions, cost), never on
 * named items. Every relation runs without priors and with the role's
 * observed priors: the context must still move the ranking with priors on.
 *
 * Purchases are mostly habit, so context moves a ranking by small amounts:
 * relations are measured over the full ranking (every candidate), with the
 * mean rank of a property-defined group or the score gap between two
 * groups, never with a top-N composition that a correct small move leaves
 * unchanged.
 *
 * `ITEM_MODEL_METRICS=1` prints the measured numbers after the run (add
 * `--disableConsoleIntercept`: vitest hides `afterAll` output otherwise).
 */

import { afterAll, describe, expect, it } from 'vitest';

import type {
  ChampionId,
  ItemEffect,
  ItemId,
  ItemPriorsExport,
  ItemShop,
  ItemStatKey,
  Role,
} from '@draftorb/shared';

import {
  FIXTURE_ROLES,
  ITEMS,
  LEGENDARIES,
  MIXED_DAMAGE,
  PRIORS,
  PROFILES,
  SHOP,
  TAGS,
  allyTeam,
  baseLineup,
  costOf,
  countWhere,
  durabilityStats,
  effectLabel,
  enemyTeam,
  entryOf,
  followedItems,
  gameAt,
  hasEffect,
  hasKind,
  ids,
  inputOf,
  isPlain,
  meanRankWhere,
  meanScoreWhere,
  offenseStats,
  pickChampion,
  pickOf,
  plainMatching,
  profile,
  rank,
  rankGame,
  scoreGap,
  statOf,
  withAllies,
  withEnemies,
  withMe,
  stateOf,
  type FixtureRole,
  type Game,
  type GroupTest,
  type Lineup,
  type RankOptions,
  type Seat,
} from './item-model-fixture.js';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  modelValues,
  prepareDraft,
  type DraftItemResult,
} from '../src/index.js';

type Result = DraftItemResult;

type Mode = 'no priors' | 'priors';
const MODES: readonly Mode[] = ['no priors', 'priors'];

const withMode = (role: Role, mode: Mode, extra: RankOptions = {}): RankOptions => {
  const priors: ItemPriorsExport | undefined =
    mode === 'priors' && (FIXTURE_ROLES as readonly Role[]).includes(role)
      ? PRIORS[role as FixtureRole]
      : undefined;
  return { ...extra, ...(priors !== undefined ? { priors } : {}) };
};

const run = (game: Game, mode: Mode, extra: RankOptions = {}): Result =>
  rankGame(game, withMode(game.role, mode, extra));

// --- Measured numbers (printed on demand) -------------------------------------

const ROWS: string[] = [];
const fmt = (v: number | string): string => (typeof v === 'number' ? v.toFixed(3) : v);
function record(
  relation: string,
  role: string,
  mode: Mode,
  before: number | string,
  after: number | string,
): void {
  ROWS.push(`${relation} | ${role} | ${mode} | ${fmt(before)} -> ${fmt(after)}`);
}
afterAll(() => {
  if (process.env.ITEM_MODEL_METRICS === '1') console.log(ROWS.join('\n'));
});

/** One `it` per role and prior mode. */
function each(
  name: string,
  roles: readonly FixtureRole[],
  body: (role: FixtureRole, mode: Mode) => void,
): void {
  for (const role of roles) {
    for (const mode of MODES) {
      it(`${name} [${role}, ${mode}]`, () => body(role, mode));
    }
  }
}

// --- Item groups ------------------------------------------------------------------

const mrOverArmor: GroupTest = (id) => statOf(id, 'mr') > statOf(id, 'armor');
const armorOverMr: GroupTest = (id) => statOf(id, 'armor') > statOf(id, 'mr');
const offensive: GroupTest = (id) => offenseStats(id) > durabilityStats(id);
const durable: GroupTest = (id) => durabilityStats(id) > offenseStats(id);
const antiHeal: GroupTest = (id) => hasKind(id, ['antiHeal']);
const antiShield: GroupTest = (id) => hasKind(id, ['antiShield']);
const allyProtect: GroupTest = (id) => hasKind(id, ['allyProtect']);
const allyHelp: GroupTest = (id) => hasKind(id, ['allyProtect', 'allyBuff']);
const expensive: GroupTest = (id) => costOf(id) >= 3000;
const cheap: GroupTest = (id) => costOf(id) <= 2500;
const only =
  (item: ItemId): GroupTest =>
  (id) =>
    id === item;
const not =
  (test: GroupTest): GroupTest =>
  (id, pick) =>
    !test(id, pick);

// --- Lineups -------------------------------------------------------------------

const BASE: Readonly<Record<FixtureRole, Lineup>> = {
  SUPPORT: baseLineup('SUPPORT'),
  TOP: baseLineup('TOP'),
  JUNGLE: baseLineup('JUNGLE'),
};

const myItems = (role: FixtureRole, slot: number): ItemId[] =>
  followedItems(role, BASE[role], slot - 1);

const myTeamIds = (l: Lineup): Set<ChampionId> =>
  new Set([l.me, ...l.allies.map((a) => a.championId)]);

/** All-AD and all-AP enemy teams (same seats), disjoint from my team and each other. */
function damageTeams(role: FixtureRole): {
  ad: Lineup['enemies'];
  ap: Lineup['enemies'];
} {
  const used = myTeamIds(BASE[role]);
  const ad = enemyTeam(() => 'AD', used);
  const ap = enemyTeam(() => 'AP', new Set([...used, ...ad.map((e) => e.championId)]));
  return { ad, ap };
}

const gameWith = (role: FixtureRole, slot: number, enemies?: Lineup['enemies']): Game =>
  gameAt(
    role,
    enemies === undefined ? BASE[role] : { ...BASE[role], enemies },
    slot,
    myItems(role, slot),
  );

/** Enemies the engine counts as my lane (lane opponents, plus the enemy jungler off-jungle). */
const LANE_VERSUS: Readonly<Record<FixtureRole, readonly Role[]>> = {
  SUPPORT: ['ADC', 'SUPPORT', 'JUNGLE'],
  TOP: ['TOP', 'JUNGLE'],
  JUNGLE: ['JUNGLE'],
};
/** Direct lane opponents. */
const LANE_OPPONENTS: Readonly<Record<FixtureRole, readonly Role[]>> = {
  SUPPORT: ['ADC', 'SUPPORT'],
  TOP: ['TOP'],
  JUNGLE: ['JUNGLE'],
};
const NON_LANE: Role = 'MID';

/** Every enemy's items replaced by items from `pool`, cost-matched to their current items. */
function armEnemies(game: Game, pool: (id: ItemId) => boolean): Game {
  return withEnemies(game, (seat) => ({
    ...seat,
    player: {
      ...seat.player,
      items: plainMatching(
        profile(seat.player.championId).damage,
        seat.player.items.map(costOf),
        pool,
      ),
    },
  }));
}

describe('item groups', () => {
  const GROUPS: Readonly<Record<string, GroupTest>> = {
    mrOverArmor,
    armorOverMr,
    offensive,
    durable,
    antiHeal,
    antiShield,
    allyProtect,
    allyHelp,
    expensive,
    cheap,
  };
  for (const role of FIXTURE_ROLES) {
    it(`every measured group has candidates and non-candidates in the base game [${role}]`, () => {
      const result = run(gameWith(role, 1), 'no priors');
      for (const [name, test] of Object.entries(GROUPS)) {
        const n = countWhere(result, test);
        expect(n, name).toBeGreaterThan(0);
        expect(n, name).toBeLessThan(result.picks.length);
      }
    });
  }
});

// --- Matchup damage type ---------------------------------------------------------

describe('matchup damage type', () => {
  for (const slot of [1, 3]) {
    each(
      `AD -> AP enemy team: items with more mr than armor rank better, slot ${slot}`,
      FIXTURE_ROLES,
      (role, mode) => {
        const { ad, ap } = damageTeams(role);
        const before = meanRankWhere(run(gameWith(role, slot, ad), mode), mrOverArmor);
        const after = meanRankWhere(run(gameWith(role, slot, ap), mode), mrOverArmor);
        record(`AD->AP mean rank mr>armor slot ${slot}`, role, mode, before, after);
        expect(after).toBeLessThan(before);
      },
    );
    each(
      `AP -> AD enemy team: items with more armor than mr rank better, slot ${slot}`,
      FIXTURE_ROLES,
      (role, mode) => {
        const { ad, ap } = damageTeams(role);
        const before = meanRankWhere(run(gameWith(role, slot, ap), mode), armorOverMr);
        const after = meanRankWhere(run(gameWith(role, slot, ad), mode), armorOverMr);
        record(`AP->AD mean rank armor>mr slot ${slot}`, role, mode, before, after);
        expect(after).toBeLessThan(before);
      },
    );
  }
});

// --- Lane focus --------------------------------------------------------------------

/**
 * Shift of a measure when only some seats of an all-AD team turn AP: the
 * lane opponents, or the enemy mid (not in my lane). Positive = moved
 * toward the AP answer.
 */
function laneShift(
  role: FixtureRole,
  mode: Mode,
  slot: number,
  of: (r: Result) => number,
): { lane: number; other: number } {
  const { ad, ap } = damageTeams(role);
  const turn = (seats: readonly Role[]): Lineup['enemies'] =>
    ad.map((s) => (seats.includes(s.role) ? (ap.find((a) => a.role === s.role) ?? s) : s));
  const measure = (enemies: Lineup['enemies']): number =>
    of(run(gameWith(role, slot, enemies), mode));
  const base = measure(ad);
  return {
    lane: measure(turn(LANE_OPPONENTS[role])) - base,
    other: measure(turn([NON_LANE])) - base,
  };
}

/** Rank gained by the (mr > armor) group: minus its mean rank. */
const mrGroupStanding = (r: Result): number => -meanRankWhere(r, mrOverArmor);

/** The engine's own reading of the enemy damage mix (physical share, lane weighted). */
const magicShare = (r: Result): number => 1 - r.physicalShare;

describe('lane focus', () => {
  each(
    'slot 1: lane opponents turning AP move the (mr > armor) group up more than the enemy mid',
    FIXTURE_ROLES,
    (role, mode) => {
      const s = laneShift(role, mode, 1, mrGroupStanding);
      record(
        'slot1 mr>armor rank gain lane vs mid',
        role,
        mode,
        `mid ${fmt(s.other)}`,
        `lane ${fmt(s.lane)}`,
      );
      expect(s.lane).toBeGreaterThan(s.other);
    },
  );
  each(
    'slot 4: the lane-over-mid gap of the (mr > armor) group is smaller than at slot 1',
    FIXTURE_ROLES,
    (role, mode) => {
      const s1 = laneShift(role, mode, 1, mrGroupStanding);
      const s4 = laneShift(role, mode, 4, mrGroupStanding);
      record(
        'mr>armor lane-mid gap slot1 -> slot4',
        role,
        mode,
        s1.lane - s1.other,
        s4.lane - s4.other,
      );
      expect(s4.lane - s4.other).toBeLessThan(s1.lane - s1.other);
    },
  );
  // The same two relations on the damage mix the engine reports: separates
  // "the engine does not see the lane" from "the ranking does not respond".
  each(
    'slot 1: lane opponents turning AP move the reported magic share more than the enemy mid',
    FIXTURE_ROLES,
    (role, mode) => {
      const s = laneShift(role, mode, 1, magicShare);
      record(
        'slot1 magic share lane vs mid',
        role,
        mode,
        `mid ${fmt(s.other)}`,
        `lane ${fmt(s.lane)}`,
      );
      expect(s.lane).toBeGreaterThan(s.other);
    },
  );
  each(
    'slot 4: the lane-over-mid gap of the reported magic share is smaller than at slot 1',
    FIXTURE_ROLES,
    (role, mode) => {
      const s1 = laneShift(role, mode, 1, magicShare);
      const s4 = laneShift(role, mode, 4, magicShare);
      record(
        'magic share lane-mid gap slot1 -> slot4',
        role,
        mode,
        s1.lane - s1.other,
        s4.lane - s4.other,
      );
      expect(s4.lane - s4.other).toBeLessThan(s1.lane - s1.other);
    },
  );
});

// --- Healing and shields --------------------------------------------------------------

const heals = (id: ItemId): boolean => statOf(id, 'lifeSteal') + statOf(id, 'omnivamp') > 0;
const shields = (id: ItemId): boolean =>
  hasEffect(
    id,
    (e) => e.magnitudes.selfShield !== undefined || e.magnitudes.allyShield !== undefined,
  );

describe('enemy healing and shields', () => {
  each(
    'enemies with life steal / omnivamp items move the anti-heal items up',
    FIXTURE_ROLES,
    (role, mode) => {
      const game = gameWith(role, 2);
      const before = meanRankWhere(run(game, mode), antiHeal);
      const after = meanRankWhere(
        run(
          armEnemies(game, (id) => LEGENDARIES.includes(id) && heals(id)),
          mode,
        ),
        antiHeal,
      );
      record('mean rank antiHeal, plain -> healing enemies', role, mode, before, after);
      expect(after).toBeLessThan(before);
    },
  );
  each('enemies with shield items move the anti-shield items up', FIXTURE_ROLES, (role, mode) => {
    const game = gameWith(role, 2);
    const plain = run(game, mode);
    const shielded = run(
      armEnemies(game, (id) => LEGENDARIES.includes(id) && shields(id)),
      mode,
    );
    const before = meanRankWhere(plain, antiShield);
    const after = meanRankWhere(shielded, antiShield);
    record('mean rank antiShield, plain -> shielding enemies', role, mode, before, after);
    // The mechanism: the counter value of every anti-shield item rises.
    const counter = (r: Result): number =>
      r.picks.filter((p) => antiShield(p.itemId, p)).reduce((a, p) => a + p.gains.counter, 0);
    expect(counter(shielded)).toBeGreaterThan(counter(plain));
    const weighted = DEFAULT_DRAFT_ITEM_CONFIG.termWeights[role].counter > 0.05;
    // Where the role's calibrated counter weight is not ~0, the score rises too.
    if (weighted) {
      expect(meanScoreWhere(shielded, antiShield)).toBeGreaterThan(
        meanScoreWhere(plain, antiShield),
      );
    }
    // The rank moves, except where the counter weight is ~0, and, with
    // priors, where no player of my champion or of its class bought an
    // anti-shield item at this slot: the back-off then gives it only the
    // role's share, and the observed order can hold its rank (D-177 phase 4:
    // SUPPORT, counter weight 0.26, the score rises 0.28 and the gap to the
    // item above falls from 0.36 to 0.05, rank 36 both). There the weaker
    // assertion holds: the counter gain and the score rise (above), and the
    // rank never gets worse; the role and mode are printed with the metrics.
    const slot = PRIORS[role].slots[String(plain.slot)];
    const me = BASE[role].me;
    const klass = profile(me).class;
    const boughtAbove = plain.picks
      .filter((p) => antiShield(p.itemId, p))
      .every(
        (p) =>
          (slot?.champions[String(me)]?.[String(p.itemId)] ?? 0) +
            (slot?.classes[klass]?.[String(p.itemId)] ?? 0) >
          0,
      );
    if (!weighted) {
      expect(after).toBeLessThanOrEqual(before);
    } else if (mode === 'no priors' || boughtAbove) {
      expect(after).toBeLessThan(before);
    } else {
      record(
        'antiShield weaker assertion (no purchase at the champion or class level): counter and score rise, rank not worse',
        role,
        mode,
        before,
        after,
      );
      expect(after).toBeLessThanOrEqual(before);
    }
  });
});

// --- Item conditions ------------------------------------------------------------------

type MinStat = NonNullable<ItemEffect['conditions']['minStat']>[number];

const contribution = (stat: MinStat['stat'], id: ItemId): number =>
  statOf(id, stat === 'bonusHealth' ? 'hp' : (stat as ItemStatKey));

const MIN_STAT_ITEMS: readonly ItemId[] = LEGENDARIES.filter((id) =>
  hasEffect(id, (e) => (e.conditions.minStat?.length ?? 0) > 0),
);

const minStatEffects = (id: ItemId): ItemEffect[] =>
  (entryOf(id)?.effects ?? []).filter((e) => (e.conditions.minStat?.length ?? 0) > 0);

/** A deep copy of the shop with some of `id`'s effects removed: the item without them. */
function withoutEffects(id: ItemId, drop: (e: ItemEffect) => boolean): ItemShop {
  const copy = structuredClone(SHOP);
  const entry = copy.items[String(id)];
  if (entry !== undefined) {
    copy.items[String(id)] = { ...entry, effects: entry.effects.filter((e) => !drop(e)) };
  }
  return copy;
}

const withoutMinStat = (id: ItemId): ItemShop =>
  withoutEffects(id, (e) => (e.conditions.minStat?.length ?? 0) > 0);

/** Same term gains: the effects that differ between the two shops added nothing. */
const sameGains = (
  a: ReturnType<typeof pickOf> | undefined,
  b: ReturnType<typeof pickOf> | undefined,
): boolean =>
  a !== undefined && b !== undefined && JSON.stringify(a.gains) === JSON.stringify(b.gains);

/** Owned legendaries that bring the item's thresholds within reach (greedy, groups distinct). */
function reachInventory(target: ItemId): ItemId[] | undefined {
  const conditions = minStatEffects(target).flatMap((e) => e.conditions.minStat ?? []);
  const groups = new Set(entryOf(target)?.groups ?? []);
  const out: ItemId[] = [];
  const total = (stat: MinStat['stat']): number =>
    [target, ...out].reduce((s, id) => s + contribution(stat, id), 0);
  for (;;) {
    const unmet = conditions.find((c) => total(c.stat) < c.value);
    if (unmet === undefined) return out;
    if (out.length >= 5) return undefined;
    const next = LEGENDARIES.filter(
      (id) =>
        id !== target &&
        !out.includes(id) &&
        minStatEffects(id).length === 0 &&
        !(entryOf(id)?.groups ?? []).some((g) => groups.has(g)),
    ).sort((a, b) => contribution(unmet.stat, b) - contribution(unmet.stat, a) || a - b)[0];
    if (next === undefined || contribution(unmet.stat, next) <= 0) return undefined;
    (entryOf(next)?.groups ?? []).forEach((g) => groups.add(g));
    out.push(next);
  }
}

describe('item conditions', () => {
  it('the shop has stat-gated effects to test', () => {
    expect(MIN_STAT_ITEMS.length).toBeGreaterThan(0);
  });

  // Same game, same inventory, two shops: the item as sold, and the item
  // without its stat-gated effects. Below the threshold the gated effects
  // must be inactive and change nothing; above it they must add score.
  each(
    'a stat-gated effect is inactive and adds nothing below its threshold, active and adds score above',
    FIXTURE_ROLES,
    (role, mode) => {
      const failures: string[] = [];
      for (const target of MIN_STAT_ITEMS) {
        const entry = entryOf(target);
        const reach = reachInventory(target);
        if (entry === undefined || reach === undefined || reach.length === 0) {
          failures.push(`${target}: no inventory below and above the threshold`);
          continue;
        }
        const stats = minStatEffects(target).flatMap((e) =>
          (e.conditions.minStat ?? []).map((c) => c.stat),
        );
        const below = plainMatching(
          profile(BASE[role].me).damage,
          reach.map(costOf),
          (id) =>
            isPlain(id) &&
            id !== target &&
            stats.every((s) => contribution(s, id) === 0) &&
            !(entryOf(id)?.groups ?? []).some((g) => entry.groups.includes(g)),
        );
        const gameBelow = gameAt(role, BASE[role], below.length + 1, below);
        const gameAbove = gameAt(role, BASE[role], reach.length + 1, reach);
        const stripped = withoutMinStat(target);
        const labels = minStatEffects(target).map((e) => effectLabel(entry, e));
        const valuedGated = minStatEffects(target).some((e) => modelValues(e.magnitudes));

        const low = pickOf(run(gameBelow, mode), target);
        const lowStripped = pickOf(run(gameBelow, mode, { shop: stripped }), target);
        const high = pickOf(run(gameAbove, mode), target);
        const highStripped = pickOf(run(gameAbove, mode, { shop: stripped }), target);
        if (
          low === undefined ||
          lowStripped === undefined ||
          high === undefined ||
          highStripped === undefined
        ) {
          failures.push(`${target}: not ranked`);
          continue;
        }
        const lowGain = low.score - lowStripped.score;
        const highGain = high.score - highStripped.score;
        record(
          `minStat ${target} score gain of gated effects below -> above`,
          role,
          mode,
          lowGain,
          highGain,
        );

        if (!labels.every((l) => low.inactive.includes(l))) {
          failures.push(`${target}: not inactive below`);
        }
        if (!sameGains(low, lowStripped) || Math.abs(lowGain) > 1e-9) {
          failures.push(`${target}: valued below its threshold (score gain ${lowGain})`);
        }
        if (labels.some((l) => high.inactive.includes(l))) {
          failures.push(`${target}: inactive above`);
        }
        // Above the threshold the effect counts in the finished inventory; it
        // moves the score only if the item is finished within the slot's
        // horizon (a value that arrives later is worth nothing now).
        const gainSum = (p: NonNullable<typeof high>): number =>
          Object.values(p.gains).reduce((a, b) => a + b, 0);
        if (valuedGated && !(gainSum(high) > gainSum(highStripped))) {
          failures.push(`${target}: no value above its threshold`);
        }
        const horizon = DEFAULT_DRAFT_ITEM_CONFIG.horizonSeconds[reach.length] ?? Infinity;
        if (valuedGated && high.seconds < horizon / 2 && !(highGain > 0)) {
          failures.push(`${target}: no score above its threshold (score gain ${highGain})`);
        }
      }
      expect(failures).toEqual([]);
    },
  );

  const ALLY_ITEMS: readonly ItemId[] = LEGENDARIES.filter((id) =>
    hasEffect(id, (e) => e.conditions.requiresAlly === true),
  );
  const allyEffects = (id: ItemId): ItemEffect[] =>
    (entryOf(id)?.effects ?? []).filter((e) => e.conditions.requiresAlly === true);
  const ALLY_VALUED: readonly ItemId[] = ALLY_ITEMS.filter((x) =>
    allyEffects(x).some((e) => modelValues(e.magnitudes)),
  );

  it('the shop has ally-gated effects to test', () => {
    expect(ALLY_ITEMS.length).toBeGreaterThan(0);
    expect(ALLY_VALUED.length).toBeGreaterThan(0);
  });

  const allyGame = (role: FixtureRole): { team: Game; alone: Game } => {
    const team = gameWith(role, 1);
    return { team, alone: { ...team, allies: [] } };
  };
  const withoutAllyEffects = (id: ItemId): ItemShop =>
    withoutEffects(id, (e) => e.conditions.requiresAlly === true);

  each(
    'an ally-gated effect is inactive and worthless without allies, active and valued with them',
    FIXTURE_ROLES,
    (role, mode) => {
      const { team, alone } = allyGame(role);
      const withTeam = run(team, mode);
      const solo = run(alone, mode);
      const failures: string[] = [];
      for (const id of ALLY_ITEMS) {
        const entry = entryOf(id);
        if (entry === undefined) continue;
        const labels = allyEffects(id).map((e) => effectLabel(entry, e));
        const soloPick = pickOf(solo, id);
        const teamPick = pickOf(withTeam, id);
        const stripped = withoutAllyEffects(id);
        if (!labels.every((l) => soloPick?.inactive.includes(l) === true)) {
          failures.push(`${id}: active alone`);
        }
        if (labels.some((l) => teamPick?.inactive.includes(l) === true)) {
          failures.push(`${id}: inactive with allies`);
        }
        if (!sameGains(soloPick, pickOf(run(alone, mode, { shop: stripped }), id))) {
          failures.push(`${id}: valued alone`);
        }
        const valued = allyEffects(id).some((e) => modelValues(e.magnitudes));
        if (valued && sameGains(teamPick, pickOf(run(team, mode, { shop: stripped }), id))) {
          failures.push(`${id}: no value with allies`);
        }
      }
      expect(failures).toEqual([]);
    },
  );

  each(
    'items with a valued ally-gated effect rank lower in a game without allies',
    FIXTURE_ROLES,
    (role, mode) => {
      const { team, alone } = allyGame(role);
      const group: GroupTest = (id) => ALLY_VALUED.includes(id);
      const before = meanRankWhere(run(team, mode), group);
      const after = meanRankWhere(run(alone, mode), group);
      record('mean rank ally-gated items, allies -> none', role, mode, before, after);
      expect(after).toBeGreaterThan(before);
    },
  );

  const GROUP_ITEMS: readonly ItemId[] = LEGENDARIES.filter(
    (id) => (entryOf(id)?.groups.length ?? 0) > 0,
  );

  each(
    'an item sharing a group with an owned item is never a candidate',
    FIXTURE_ROLES,
    (role, mode) => {
      const failures: string[] = [];
      for (const owned of GROUP_ITEMS) {
        const groups = entryOf(owned)?.groups ?? [];
        const result = run(gameAt(role, BASE[role], 2, [owned]), mode);
        const clash = ids(result).filter((id) =>
          (entryOf(id)?.groups ?? []).some((g) => groups.includes(g)),
        );
        if (clash.length > 0) failures.push(`${owned}: ${clash.join(',')}`);
      }
      expect(GROUP_ITEMS.length).toBeGreaterThan(0);
      expect(failures).toEqual([]);
    },
  );
});

// --- Slot and order -------------------------------------------------------------------

/**
 * How much better the candidates finishing sooner than the ranking's median
 * candidate rank than the slower ones, as a share of the list (mean rank of
 * the slow half minus mean rank of the fast half, over the list length), so
 * slots compare. In these games every candidate finishes within the slot's
 * horizon (`config.horizonSeconds`): a split at the horizon would leave one
 * group empty, so the split is at the median finishing time.
 */
/**
 * Order and affordability, controlled: gold already spent on one of an
 * item's components finishes that item sooner than the same gold spent on a
 * component it does not use. (Comparing fast and
 * slow items across the list confounds speed with item size.)
 */
describe('slot and order', () => {
  const treeOf = (id: ItemId, depth = 0): ItemId[] =>
    depth > 4
      ? []
      : (ITEMS[String(id)]?.from ?? []).flatMap((c) => [
          Number(c),
          ...treeOf(Number(c), depth + 1),
        ]);
  each(
    'slot 1: a component already owned finishes its item sooner than the same gold elsewhere',
    FIXTURE_ROLES,
    (role, mode) => {
      const game = gameWith(role, 1);
      const result = run(game, mode);
      for (const target of result.picks.slice(0, 10)) {
        const parts = treeOf(target.itemId);
        const part = parts.find((c) => SHOP.items[String(c)]?.kind === 'component');
        if (part === undefined) continue;
        const cost = ITEMS[String(part)]?.goldTotal ?? 0;
        // Same gold in a component outside the item's recipe.
        const control = Object.values(ITEMS)
          .filter(
            (i) =>
              SHOP.items[String(i.id)]?.kind === 'component' &&
              !parts.includes(i.id) &&
              Math.abs(i.goldTotal - cost) <= 0.1 * cost,
          )
          .sort(
            (x, y) => Math.abs(x.goldTotal - cost) - Math.abs(y.goldTotal - cost) || x.id - y.id,
          )[0];
        if (control === undefined) continue;
        const mine = stateOf(game).me.items;
        const pick = (extra: ItemId) =>
          run(withMe(game, { items: [...mine, extra] }), mode).picks.find(
            (p) => p.itemId === target.itemId,
          );
        const owning = pick(part);
        const elsewhere = pick(control.id);
        record(
          'seconds to finish, gold elsewhere -> in a component',
          role,
          mode,
          elsewhere?.seconds ?? NaN,
          owning?.seconds ?? NaN,
        );
        // Only the finishing time is compared: the two inventories differ in
        // stats, which moves every candidate's value (the score effect of
        // finishing sooner is a unit test in draft-items.test.ts).
        expect(owning?.seconds ?? Infinity).toBeLessThan(elsewhere?.seconds ?? -Infinity);
        return;
      }
      throw new Error('no top-10 item with a component and an equal-gold control');
    },
  );
});

// --- Role -------------------------------------------------------------------------------

describe('role', () => {
  const inPriors = (role: FixtureRole, id: ChampionId): boolean =>
    PRIORS[role].slots['1']?.champions[String(id)] !== undefined;
  const champion = pickChampion((id) => inPriors('SUPPORT', id) && inPriors('TOP', id));
  const support = baseLineup('SUPPORT', champion);
  // Same nine others: my TOP ally moves to the support seat.
  const top: Lineup = {
    ...support,
    allies: support.allies.map((a) => (a.role === 'TOP' ? { ...a, role: 'SUPPORT' } : a)),
  };
  const both = (mode: Mode): { asSupport: Result; asTop: Result } => ({
    asSupport: run(gameAt('SUPPORT', support, 1, []), mode),
    asTop: run(gameAt('TOP', top, 1, []), mode),
  });
  const who = `champion ${champion}`;
  for (const mode of MODES) {
    it(`as SUPPORT, ally-protect / ally-buff items rank better than as TOP [${mode}]`, () => {
      const { asSupport, asTop } = both(mode);
      const s = meanRankWhere(asSupport, allyHelp);
      const t = meanRankWhere(asTop, allyHelp);
      record('mean rank allyProtect/allyBuff TOP -> SUPPORT', who, mode, t, s);
      expect(s).toBeLessThan(t);
    });
    // Only with priors (the shipped configuration): the value model alone
    // weighs time less for supports (calibrated affordWeight SUPPORT 0.019
    // against TOP 0.154), so cheapness as a support lives in the observed order.
    (mode === 'priors' ? it : it.skip)(
      `as SUPPORT, cheap items (cost <= 2500) rank better than as TOP [${mode}]`,
      () => {
        const { asSupport, asTop } = both(mode);
        const s = meanRankWhere(asSupport, cheap);
        const t = meanRankWhere(asTop, cheap);
        record('mean rank cost<=2500 TOP -> SUPPORT', who, mode, t, s);
        expect(s).toBeLessThan(t);
      },
    );
  }
});

// --- Leads ------------------------------------------------------------------------------

/** Kill swing of size 2 per lane opponent, in my favour (+1) or theirs (-1); team kills even. */
function laneSwing(role: FixtureRole, game: Game, sign: 1 | -1): Game {
  const versus = LANE_VERSUS[role];
  const n = game.enemies.filter((s) => versus.includes(s.role)).length;
  const me = sign > 0 ? { kills: 2 * n } : { deaths: 2 * n };
  const them = sign > 0 ? { deaths: 2 } : { kills: 2 };
  return withEnemies(withMe(game, me), (seat: Seat) =>
    versus.includes(seat.role) ? { ...seat, player: { ...seat.player, ...them } } : seat,
  );
}

describe('my lead and my team lead', () => {
  const even = (role: FixtureRole): Game => ({ ...gameWith(role, 2), kills: 0 });
  const teamBehind = (game: Game): Game => ({ ...game, kills: -8 });

  each('the base game reads even for me and my team', FIXTURE_ROLES, (role, mode) => {
    const r = run(even(role), mode);
    expect([r.myLead, r.teamLead]).toEqual(['even', 'even']);
  });
  each(
    'me ahead of my lane, team even: offensive items rank better',
    FIXTURE_ROLES,
    (role, mode) => {
      const base = run(even(role), mode);
      const ahead = run(laneSwing(role, even(role), 1), mode);
      const before = meanRankWhere(base, offensive);
      const after = meanRankWhere(ahead, offensive);
      record('mean rank offensive, even -> me ahead', role, mode, before, after);
      expect([ahead.myLead, ahead.teamLead]).toEqual(['ahead', 'even']);
      expect(after).toBeLessThan(before);
    },
  );
  each('me behind my lane, team even: durable items rank better', FIXTURE_ROLES, (role, mode) => {
    const base = run(even(role), mode);
    const behind = run(laneSwing(role, even(role), -1), mode);
    const before = meanRankWhere(base, durable);
    const after = meanRankWhere(behind, durable);
    record('mean rank durable, even -> me behind', role, mode, before, after);
    expect([behind.myLead, behind.teamLead]).toEqual(['behind', 'even']);
    expect(after).toBeLessThan(before);
  });
  each(
    'team behind, me even: durable and ally-protect items rank better',
    FIXTURE_ROLES,
    (role, mode) => {
      const base = run(even(role), mode);
      const behind = run(teamBehind(even(role)), mode);
      const durability = [meanRankWhere(base, durable), meanRankWhere(behind, durable)] as const;
      const protect = [
        meanRankWhere(base, allyProtect),
        meanRankWhere(behind, allyProtect),
      ] as const;
      record('mean rank durable, even -> team behind', role, mode, durability[0], durability[1]);
      record('mean rank allyProtect, even -> team behind', role, mode, protect[0], protect[1]);
      expect([behind.myLead, behind.teamLead]).toEqual(['even', 'behind']);
      expect(durability[1]).toBeLessThan(durability[0]);
      // The value model raises ally protection when the team is behind; the
      // observed order does the opposite (players behind buy fewer ally-protect
      // items at these slots: team:behind lift about -0.18 for SUPPORT and
      // -0.15 for JUNGLE, measured), so with priors only durability is asserted.
      // Durability and ally protection rise together and compete with each
      // other, so without priors the defensive group as a whole is asserted.
      if (mode === 'no priors') {
        const defensive: GroupTest = (id, p) => durable(id, p) || allyProtect(id, p);
        expect(meanRankWhere(behind, defensive)).toBeLessThan(meanRankWhere(base, defensive));
      }
    },
  );
  each(
    'me ahead while my team is behind: both reported, ranking unlike either pure case',
    FIXTURE_ROLES,
    (role, mode) => {
      const mixed = run(teamBehind(laneSwing(role, even(role), 1)), mode);
      const meAhead = run(laneSwing(role, even(role), 1), mode);
      const teamDown = run(teamBehind(even(role)), mode);
      expect([mixed.myLead, mixed.teamLead]).toEqual(['ahead', 'behind']);
      expect(ids(mixed)).not.toEqual(ids(meAhead));
      expect(ids(mixed)).not.toEqual(ids(teamDown));
    },
  );
});

// --- Composition timing ---------------------------------------------------------------

/**
 * Composition timing (draft-context.ts `buildContext`, D-177): my team
 * scaling late lengthens the horizon (slower items affordable), my team
 * early shortens it; an enemy team clearly early or clearly late shortens it
 * (power sooner).
 */
describe('composition timing', () => {
  const lateOnly = (_: ChampionId, t: (typeof TAGS)[string] | undefined): boolean =>
    t !== undefined && t.scaling.late && !t.scaling.early;
  const earlyOnly = (_: ChampionId, t: (typeof TAGS)[string] | undefined): boolean =>
    t !== undefined && t.scaling.early && !t.scaling.late;
  const neutral = (_: ChampionId, t: (typeof TAGS)[string] | undefined): boolean =>
    t !== undefined && t.scaling.early === t.scaling.late;

  /** The same game with my four allies all late-scaling, or all early-scaling. */
  const myTeamGames = (role: FixtureRole): { late: Game; early: Game } => {
    const base = BASE[role];
    const used = new Set([base.me, ...base.enemies.map((e) => e.championId)]);
    const at = (allies: Lineup['allies']): Game =>
      gameAt(role, { ...base, allies }, 1, myItems(role, 1));
    return {
      late: at(allyTeam(role, used, lateOnly)),
      early: at(allyTeam(role, used, earlyOnly)),
    };
  };
  /** The same game against an all early-scaling, or a neutral-scaling, enemy team. */
  const enemyGames = (role: FixtureRole): { early: Game; neutral: Game } => {
    const used = myTeamIds(BASE[role]);
    return {
      early: gameWith(
        role,
        1,
        enemyTeam((r) => MIXED_DAMAGE[r], used, earlyOnly),
      ),
      neutral: gameWith(
        role,
        1,
        enemyTeam((r) => MIXED_DAMAGE[r], used, neutral),
      ),
    };
  };
  // The horizon moves every candidate's averaged value a little (the value
  // is averaged over it, build-path.ts): the expensive items' score gap over
  // the rest sees that move, their mean rank often does not.
  const horizonOf = (game: Game, mode: Mode): number =>
    prepareDraft(inputOf(game, withMode(game.role, mode))).ctx.horizonSeconds;

  // The engine's own reading of the timing, then the ranking.
  each(
    'the horizon is longer with my late-scaling team than with my early-scaling team',
    FIXTURE_ROLES,
    (role, mode) => {
      const { late, early } = myTeamGames(role);
      record(
        'horizon my early -> late team',
        role,
        mode,
        horizonOf(early, mode),
        horizonOf(late, mode),
      );
      expect(horizonOf(late, mode)).toBeGreaterThan(horizonOf(early, mode));
    },
  );
  each(
    'expensive items (cost >= 3000) gain score over the rest with my late-scaling team, against my early one',
    FIXTURE_ROLES,
    (role, mode) => {
      const { late, early } = myTeamGames(role);
      const vsEarly = run(early, mode);
      const vsLate = run(late, mode);
      record(
        'mean rank cost>=3000, my early -> late team',
        role,
        mode,
        meanRankWhere(vsEarly, expensive),
        meanRankWhere(vsLate, expensive),
      );
      const before = scoreGap(vsEarly, expensive, not(expensive));
      const after = scoreGap(vsLate, expensive, not(expensive));
      record('score gap cost>=3000 - rest, my early -> late team', role, mode, before, after);
      expect(after).toBeGreaterThan(before);
    },
  );
  each(
    'the horizon is shorter against an early-scaling enemy team than a neutral one',
    FIXTURE_ROLES,
    (role, mode) => {
      const g = enemyGames(role);
      record(
        'horizon neutral -> early enemies',
        role,
        mode,
        horizonOf(g.neutral, mode),
        horizonOf(g.early, mode),
      );
      expect(horizonOf(g.early, mode)).toBeLessThan(horizonOf(g.neutral, mode));
    },
  );
  each(
    'expensive items (cost >= 3000) lose score to the rest against an early-scaling enemy team, against a neutral one',
    FIXTURE_ROLES,
    (role, mode) => {
      const g = enemyGames(role);
      const vsNeutral = run(g.neutral, mode);
      const vsEarly = run(g.early, mode);
      record(
        'mean rank cost>=3000, neutral -> early enemies',
        role,
        mode,
        meanRankWhere(vsNeutral, expensive),
        meanRankWhere(vsEarly, expensive),
      );
      const before = scoreGap(vsNeutral, expensive, not(expensive));
      const after = scoreGap(vsEarly, expensive, not(expensive));
      record('score gap cost>=3000 - rest, neutral -> early enemies', role, mode, before, after);
      expect(after).toBeLessThan(before);
    },
  );
});

// --- Gold -------------------------------------------------------------------------------

describe('gold', () => {
  each('gold in hand rises with minions and kills', FIXTURE_ROLES, (role, mode) => {
    const game = gameWith(role, 2);
    const base = run(game, mode).goldInHand;
    const cs = run(withMe(game, { cs: (game.me.cs ?? 0) + 20 }), mode).goldInHand;
    const kills = run(withMe(game, { kills: game.me.kills + 2 }), mode).goldInHand;
    record('goldInHand base -> +20 cs / +2 kills', role, mode, base, `${fmt(cs)} / ${fmt(kills)}`);
    expect(cs).toBeGreaterThan(base);
    expect(kills).toBeGreaterThan(base);
  });
  each('more gold in hand never delays an item and speeds up some', FIXTURE_ROLES, (role, mode) => {
    const game = gameWith(role, 2);
    const poor = run(game, mode);
    const rich = run(withMe(game, { cs: (game.me.cs ?? 0) + 40 }), mode);
    const later = poor.picks.filter(
      (p) => (pickOf(rich, p.itemId)?.seconds ?? Infinity) > p.seconds + 1e-9,
    );
    const sooner = poor.picks.filter(
      (p) => (pickOf(rich, p.itemId)?.seconds ?? Infinity) < p.seconds - 1e-9,
    );
    record('items later / sooner with +40 cs', role, mode, later.length, sooner.length);
    expect(later.map((p) => p.itemId)).toEqual([]);
    expect(sooner.length).toBeGreaterThan(0);
  });
});

// --- Focus ------------------------------------------------------------------------------

describe('focus', () => {
  each('focusing an AP enemy moves the (mr > armor) items up', FIXTURE_ROLES, (role, mode) => {
    const game = gameWith(role, 2);
    const target = game.enemies.find((s) => profile(s.player.championId).damage === 'AP');
    expect(target).toBeDefined();
    const id = target?.player.championId ?? 0;
    const before = meanRankWhere(run(game, mode), mrOverArmor);
    const focused = run(game, mode, { focus: [id] });
    const after = meanRankWhere(focused, mrOverArmor);
    record(`focus AP enemy ${id} mean rank mr>armor`, role, mode, before, after);
    expect(focused.fedEnemies).toContain(id);
    expect(after).toBeLessThan(before);
  });
});

// --- Allies already bring ---------------------------------------------------------------

describe('allies already bring', () => {
  const TEAM_AMP: readonly ItemId[] = LEGENDARIES.filter((id) =>
    hasEffect(id, (e) => e.magnitudes.damageTaken?.team === true),
  );
  it('the shop has team damage amplifiers to test', () => {
    expect(TEAM_AMP.length).toBeGreaterThan(0);
  });
  /**
   * A copy of the shop and of the Data Dragon items with a twin of `amp`
   * (same gold, stats and effects) whose team damage amplification is
   * removed: an ally owning the twin differs from an ally owning `amp` only
   * by what the team already brings (same item gold, so the same leads and
   * threat). The twin is never a candidate.
   */
  const twinOf = (amp: ItemId): { id: ItemId; options: RankOptions } => {
    const id = 990_000 + amp;
    const shop = structuredClone(SHOP);
    const entry = shop.items[String(amp)];
    const gold = ITEMS[String(amp)];
    if (entry === undefined || gold === undefined) throw new Error(`No item ${amp}`);
    if (shop.items[String(id)] !== undefined || ITEMS[String(id)] !== undefined) {
      throw new Error(`Twin id ${id} is taken`);
    }
    shop.items[String(id)] = {
      ...entry,
      effects: entry.effects.map((e) => {
        if (e.magnitudes.damageTaken?.team !== true) return e;
        const magnitudes = { ...e.magnitudes };
        delete magnitudes.damageTaken;
        return { ...e, magnitudes };
      }),
    };
    return {
      id,
      options: { shop, items: { ...ITEMS, [String(id)]: gold }, exclude: [id] },
    };
  };
  // My copy's score lead over the other candidates: an ally owning the
  // amplifier's twin without its team effect, versus the amplifier itself.
  each(
    'an ally owning a team damage amplifier makes mine rank lower',
    FIXTURE_ROLES,
    (role, mode) => {
      const game = gameWith(role, 2);
      const failures: string[] = [];
      for (const amp of TEAM_AMP) {
        const holder = game.allies[0];
        if (holder === undefined) break;
        const twin = twinOf(amp);
        const give = (items: readonly ItemId[]): Game =>
          withAllies(game, (s) =>
            s === holder ? { ...s, player: { ...s.player, items: [...items] } } : s,
          );
        const lead = (r: Result): number => scoreGap(r, only(amp), not(only(amp)));
        const before = lead(run(give([twin.id]), mode, twin.options));
        const after = lead(run(give([amp]), mode, twin.options));
        record(
          `team amp ${amp} score lead, ally owns its twin -> the amplifier`,
          role,
          mode,
          before,
          `${fmt(after)} (change ${(after - before).toExponential(2)})`,
        );
        if (!(after < before)) failures.push(`${amp}: score lead ${before} -> ${after}`);
      }
      expect(failures).toEqual([]);
    },
  );
});

// --- Stability and determinism ------------------------------------------------------------

describe('stability', () => {
  for (const slot of [1, 2]) {
    each(
      `five seconds later and two more minions keep the top pick, slot ${slot}`,
      FIXTURE_ROLES,
      (role, mode) => {
        const game = gameWith(role, slot);
        const first = ids(run(game, mode))[0];
        expect(first).toBeDefined();
        expect(ids(run({ ...game, time: game.time + 5 }, mode))[0]).toBe(first);
        expect(ids(run(withMe(game, { cs: (game.me.cs ?? 0) + 2 }), mode))[0]).toBe(first);
      },
    );
  }
  each('the same input twice gives the same output', FIXTURE_ROLES, (role, mode) => {
    const input = inputOf(gameWith(role, 2), withMode(role, mode));
    expect(rank(input)).toEqual(rank(input));
  });
});

// --- Degradation ------------------------------------------------------------------------

function wellFormed(result: Result): void {
  expect(Array.isArray(result.picks)).toBe(true);
  expect(Number.isFinite(result.goldInHand)).toBe(true);
  for (const pick of result.picks) {
    expect(Number.isFinite(pick.score)).toBe(true);
    expect(Number.isFinite(pick.seconds)).toBe(true);
    for (const v of Object.values(pick.gains)) expect(Number.isFinite(v)).toBe(true);
  }
}

describe('degradation', () => {
  const UNKNOWN_CHAMPION = 999_999;
  const UNKNOWN_ITEM = 999_998;
  each(
    'unknown champions, unknown items, missing teams, lane, shop or role priors never throw',
    FIXTURE_ROLES,
    (role, mode) => {
      expect(PROFILES[String(UNKNOWN_CHAMPION)]).toBeUndefined();
      expect(TAGS[String(UNKNOWN_CHAMPION)]).toBeUndefined();
      expect(ITEMS[String(UNKNOWN_ITEM)]).toBeUndefined();
      const game = gameWith(role, 2);
      const other = FIXTURE_ROLES.find((r) => r !== role) ?? 'TOP';
      const cases: [string, () => Result][] = [
        ['unknown me', () => run(withMe(game, { championId: UNKNOWN_CHAMPION }), mode)],
        [
          'unknown enemy',
          () =>
            run(
              withEnemies(game, (s) =>
                s.role === 'MID'
                  ? { ...s, player: { ...s.player, championId: UNKNOWN_CHAMPION } }
                  : s,
              ),
              mode,
            ),
        ],
        [
          'unknown item',
          () => run(withMe(game, { items: [...game.me.items, UNKNOWN_ITEM] }), mode),
        ],
        [
          'unknown enemy item',
          () =>
            run(
              withEnemies(game, (s) => ({ ...s, player: { ...s.player, items: [UNKNOWN_ITEM] } })),
              mode,
            ),
        ],
        ['no enemies', () => run({ ...game, enemies: [] }, mode)],
        ['no allies', () => run({ ...game, allies: [] }, mode)],
        ['nobody else', () => run({ ...game, allies: [], enemies: [] }, mode)],
        ['no lane context', () => run(game, mode, { lane: false })],
        ['empty shop', () => run(game, mode, { shop: { ...SHOP, items: {} } })],
        ['priors of another role', () => rankGame(game, { priors: PRIORS[other] })],
      ];
      for (const [name, call] of cases) {
        let result: Result | undefined;
        expect(() => {
          result = call();
        }, name).not.toThrow();
        if (result !== undefined) wellFormed(result);
      }
    },
  );
});
