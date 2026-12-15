/**
 * Real-data fixture of the draft item model (D-177) for metamorphic tests.
 *
 * Loads the committed patch 16.24 copy in `fixtures/item-model/` (shop with
 * structured effects, champion profiles, Data Dragon recipes, item classes,
 * observed priors for SUPPORT, TOP and JUNGLE) plus the committed
 * `data/manual/champion-tags.json`, each parsed with its shared schema.
 *
 * Helpers build full 10-player games, pick champions by profile or tag
 * predicates (lowest matching id, so the choice is deterministic and never
 * a memory of a named champion), rank the whole shop, and measure groups of
 * items over the full ranking (mean rank, mean score). No helper names an
 * item: items are found by their shop properties.
 */

// The loader reads committed JSON: Node APIs are fine in tests (CONVENTIONS).
// eslint-disable-next-line no-restricted-imports
import { readFileSync } from 'node:fs';
// eslint-disable-next-line no-restricted-imports
import { dirname, join } from 'node:path';
// eslint-disable-next-line no-restricted-imports
import { fileURLToPath } from 'node:url';

import {
  championProfilesSchema,
  championTagsMapSchema,
  itemClassesExportSchema,
  itemPriorsExportSchema,
  itemShopSchema,
  itemsMapSchema,
  type ChampionId,
  type ChampionProfile,
  type ChampionProfiles,
  type ChampionTags,
  type ChampionTagsMap,
  type GameState,
  type ItemClassesExport,
  type ItemEffect,
  type ItemEffectKind,
  type ItemId,
  type ItemPriorsExport,
  type ItemShop,
  type ItemShopEntry,
  type ItemStatKey,
  type ItemsMap,
  type PlayerState,
  type Role,
} from '@draftorb/shared';

import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  type DraftItemConfig,
  curveAt,
  profileOf,
  recommendDraftItems,
  type DraftItemInput,
  type DraftItemResult,
  type DraftPick,
  type ItemLaneContext,
} from '../src/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = join(HERE, 'fixtures', 'item-model');
const TAGS_PATH = join(HERE, '..', '..', '..', 'data', 'manual', 'champion-tags.json');

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf-8')) as unknown;
const fixture = (name: string): unknown => readJson(join(FIXTURE_DIR, name));

export type FixtureRole = 'SUPPORT' | 'TOP' | 'JUNGLE';
export const FIXTURE_ROLES: readonly FixtureRole[] = ['SUPPORT', 'TOP', 'JUNGLE'];
export const ALL_ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];

export const SHOP: ItemShop = itemShopSchema.parse(fixture('item-shop.json'));
export const PROFILES: ChampionProfiles = championProfilesSchema.parse(
  fixture('champion-profiles.json'),
);
export const ITEMS: ItemsMap = itemsMapSchema.parse(fixture('items.json'));
export const CLASSES: ItemClassesExport = itemClassesExportSchema.parse(
  fixture('item-classes.json'),
);
export const TAGS: ChampionTagsMap = championTagsMapSchema.parse(readJson(TAGS_PATH));
export const PRIORS: Readonly<Record<FixtureRole, ItemPriorsExport>> = {
  SUPPORT: itemPriorsExportSchema.parse(fixture('item-priors-SUPPORT.json')),
  TOP: itemPriorsExportSchema.parse(fixture('item-priors-TOP.json')),
  JUNGLE: itemPriorsExportSchema.parse(fixture('item-priors-JUNGLE.json')),
};

/** Quest-line items (item classes `quest_line`): never proposed as a next item. */
export const QUEST_LINE: readonly ItemId[] = Object.entries(CLASSES.items)
  .filter(([, c]) => c.cls === 'quest_line')
  .map(([id]) => Number(id))
  .sort((a, b) => a - b);

// --- Shop properties -------------------------------------------------------

export const entryOf = (id: ItemId, shop: ItemShop = SHOP): ItemShopEntry | undefined =>
  shop.items[String(id)];

export const statOf = (id: ItemId, key: ItemStatKey, shop: ItemShop = SHOP): number =>
  entryOf(id, shop)?.stats[key] ?? 0;

export const hasKind = (id: ItemId, kinds: readonly ItemEffectKind[]): boolean =>
  (entryOf(id)?.effects ?? []).some((e) => e.kinds.some((k) => kinds.includes(k)));

export const hasEffect = (id: ItemId, test: (e: ItemEffect) => boolean): boolean =>
  (entryOf(id)?.effects ?? []).some(test);

/** Shop ids of one kind, ascending. */
export function shopIds(kind: ItemShopEntry['kind']): ItemId[] {
  return Object.entries(SHOP.items)
    .filter(([, e]) => e.kind === kind)
    .map(([id]) => Number(id))
    .sort((a, b) => a - b);
}

export const LEGENDARIES: readonly ItemId[] = shopIds('legendary');

/** The label the engine reports for an effect in `pick.inactive` / `pick.unvalued`. */
export const effectLabel = (entry: ItemShopEntry, effect: ItemEffect): string =>
  effect.name ?? `${entry.name} (${effect.active ? 'active' : 'passive'})`;

/** Item health, armor and magic resistance on one scale (10 health ~ 1 resistance). */
export const durabilityStats = (id: ItemId): number =>
  statOf(id, 'hp') / 10 + statOf(id, 'armor') + statOf(id, 'mr');

/** Offensive stats summed: attack damage, ability power, attack speed, crit, penetration. */
export const offenseStats = (id: ItemId): number =>
  statOf(id, 'ad') +
  statOf(id, 'ap') +
  statOf(id, 'attackSpeed') +
  statOf(id, 'crit') +
  statOf(id, 'lethality') +
  statOf(id, 'armorPenPct') +
  statOf(id, 'magicPenPct') +
  statOf(id, 'magicPenFlat');

export const costOf = (id: ItemId): number => entryOf(id)?.cost ?? 0;

/** Effects that make an enemy heal or shield (what anti-heal / anti-shield answer). */
const SUSTAIN_KINDS: readonly ItemEffectKind[] = [
  'selfHeal',
  'selfShield',
  'allyProtect',
  'antiHeal',
  'antiShield',
];

/**
 * A "plain" legendary: no heal, shield or anti-heal effect, no life steal or
 * omnivamp, no team damage amplifier and no condition on stats or allies.
 * Other players own these in the base games so their items do not trigger
 * the dimensions under test.
 */
export function isPlain(id: ItemId): boolean {
  const e = entryOf(id);
  if (e === undefined || e.kind !== 'legendary') return false;
  if ((e.stats.lifeSteal ?? 0) > 0 || (e.stats.omnivamp ?? 0) > 0) return false;
  return !e.effects.some(
    (f) =>
      f.kinds.some((k) => SUSTAIN_KINDS.includes(k)) ||
      f.magnitudes.selfHeal !== undefined ||
      f.magnitudes.selfShield !== undefined ||
      f.magnitudes.allyShield !== undefined ||
      f.magnitudes.allyHeal !== undefined ||
      f.magnitudes.damageTaken?.team === true ||
      f.conditions.minStat !== undefined ||
      f.conditions.requiresAlly === true,
  );
}

/** The stat a damage type is built on (both for mixed damage). */
export function primaryStat(damage: ChampionProfile['damage'], id: ItemId): number {
  if (damage === 'AD') return statOf(id, 'ad');
  if (damage === 'AP') return statOf(id, 'ap');
  return statOf(id, 'ad') + statOf(id, 'ap');
}

/**
 * Plain legendaries of a damage type, one per target cost: the closest cost,
 * then the higher primary stat, then the lower id; distinct, groups distinct.
 * Used so a player's item gold matches mine and the leads stay even.
 */
export function plainMatching(
  damage: ChampionProfile['damage'],
  costs: readonly number[],
  test: (id: ItemId) => boolean = isPlain,
): ItemId[] {
  const candidates = LEGENDARIES.filter(test);
  const typed = candidates.filter((id) => primaryStat(damage, id) > 0);
  const pool = typed.length > 0 ? typed : candidates;
  const out: ItemId[] = [];
  const groups = new Set<string>();
  for (const cost of costs) {
    const best = pool
      .filter((id) => !out.includes(id) && !(entryOf(id)?.groups ?? []).some((g) => groups.has(g)))
      .sort(
        (a, b) =>
          Math.abs(costOf(a) - cost) - Math.abs(costOf(b) - cost) ||
          primaryStat(damage, b) - primaryStat(damage, a) ||
          a - b,
      )[0];
    if (best === undefined) break;
    (entryOf(best)?.groups ?? []).forEach((g) => groups.add(g));
    out.push(best);
  }
  return out;
}

// --- Champions -------------------------------------------------------------

/** The profile the engine uses (profile overridden by the champion's tags). */
export const profile = (id: ChampionId): ChampionProfile => profileOf(PROFILES, TAGS, id);

const PROFILE_IDS: readonly ChampionId[] = Object.keys(PROFILES)
  .map(Number)
  .sort((a, b) => a - b);

/** Lowest champion id (with a profile) matching the predicate and not excluded. */
export function pickChampion(
  test: (id: ChampionId, p: ChampionProfile, tags: ChampionTags | undefined) => boolean,
  exclude: ReadonlySet<ChampionId> = new Set(),
): ChampionId {
  const id = PROFILE_IDS.find((c) => !exclude.has(c) && test(c, profile(c), TAGS[String(c)]));
  if (id === undefined) throw new Error('No champion in the fixture matches the predicate');
  return id;
}

/** Classes tried in order for a seat, so AD and AP teams keep the same classes where possible. */
export const SEAT_CLASSES: Readonly<Record<Role, readonly ChampionProfile['class'][]>> = {
  TOP: ['fighter', 'tank'],
  JUNGLE: ['fighter', 'tank', 'assassin'],
  MID: ['mage', 'assassin'],
  ADC: ['marksman', 'mage'],
  SUPPORT: ['enchanter', 'tank', 'mage'],
};

/** A champion for a seat with a given damage type (classes tried in seat order). */
export function seatChampion(
  role: Role,
  damage: ChampionProfile['damage'],
  exclude: ReadonlySet<ChampionId>,
  extra: (id: ChampionId, tags: ChampionTags | undefined) => boolean = () => true,
): ChampionId {
  for (const klass of SEAT_CLASSES[role]) {
    try {
      return pickChampion(
        (id, p, t) => p.class === klass && p.damage === damage && extra(id, t),
        exclude,
      );
    } catch {
      // Next class.
    }
  }
  try {
    return pickChampion((id, p, t) => p.damage === damage && extra(id, t), exclude);
  } catch {
    // Any damage type: only the extra predicate is mandatory.
    return pickChampion((id, _p, t) => extra(id, t), exclude);
  }
}

// --- Games -----------------------------------------------------------------

export interface Seat {
  readonly role: Role;
  readonly player: PlayerState;
}

export interface Game {
  readonly role: Role;
  readonly time: number;
  readonly me: PlayerState;
  readonly allies: readonly Seat[];
  readonly enemies: readonly Seat[];
  /** Team kill difference, when the game reports it. */
  readonly kills?: number;
}

/** Game time per slot: the next finished item at that slot is usually bought around then. */
export const SLOT_TIME: readonly number[] = [420, 900, 1260, 1560, 1860];

export const expectedLevel = (role: Role, time: number): number =>
  Math.round(curveAt(DEFAULT_DRAFT_ITEM_CONFIG.levelCurve[role], time / 60));

export const expectedCs = (role: Role, time: number): number =>
  Math.round(DEFAULT_DRAFT_ITEM_CONFIG.expectedPerMinute[role].cs * (time / 60));

/** A player at the expected level and minions for the role, no kills, deaths or assists. */
export function playerState(
  championId: ChampionId,
  role: Role,
  time: number,
  extra: Partial<PlayerState> = {},
): PlayerState {
  return {
    championId,
    kills: 0,
    deaths: 0,
    assists: 0,
    cs: expectedCs(role, time),
    level: expectedLevel(role, time),
    items: [],
    ...extra,
  };
}

export const playerIn = (seat: Seat): PlayerState => seat.player;

export function laneOf(game: Game): ItemLaneContext {
  return {
    allies: game.allies.map((s) => ({ role: s.role, championId: s.player.championId })),
    enemies: game.enemies.map((s) => ({ role: s.role, championId: s.player.championId })),
  };
}

export function stateOf(game: Game): GameState {
  return {
    time: game.time,
    me: game.me,
    allies: game.allies.map(playerIn),
    enemies: game.enemies.map(playerIn),
    ...(game.kills !== undefined ? { kills: game.kills } : {}),
  };
}

export interface RankOptions {
  readonly priors?: ItemPriorsExport;
  readonly focus?: readonly ChampionId[];
  /** Default true: the roles of the other nine players are known. */
  readonly lane?: boolean;
  readonly shop?: ItemShop;
  readonly profiles?: ChampionProfiles;
  readonly role?: Role;
  /** Data Dragon items (gold values); default the fixture's. */
  readonly items?: ItemsMap;
  /** Ids never proposed, on top of the quest line. */
  readonly exclude?: readonly ItemId[];
  /** Model parameters; default the shipped ones (always the full ranking). */
  readonly config?: DraftItemConfig;
}

export function inputOf(game: Game, options: RankOptions = {}): DraftItemInput {
  return {
    state: stateOf(game),
    shop: options.shop ?? SHOP,
    profiles: options.profiles ?? PROFILES,
    items: options.items ?? ITEMS,
    championTags: TAGS,
    role: options.role ?? game.role,
    ...(options.lane === false ? {} : { lane: laneOf(game) }),
    ...(options.focus !== undefined ? { focus: options.focus } : {}),
    ...(options.priors !== undefined ? { priors: options.priors } : {}),
    exclude: [...QUEST_LINE, ...(options.exclude ?? [])],
    config: { ...(options.config ?? DEFAULT_DRAFT_ITEM_CONFIG), topItems: 1000 },
  };
}

/** The full ranking of the shop's finished items. */
export const rank = (input: DraftItemInput): DraftItemResult => recommendDraftItems(input);

export const rankGame = (game: Game, options: RankOptions = {}): DraftItemResult =>
  rank(inputOf(game, options));

// --- Base games --------------------------------------------------------------

/** My champion per role: a champion with observed priors in that role, of the role's usual class. */
const ME_CLASS: Readonly<Record<FixtureRole, ChampionProfile['class']>> = {
  SUPPORT: 'enchanter',
  TOP: 'fighter',
  JUNGLE: 'fighter',
};

const inPriors = (role: FixtureRole, id: ChampionId): boolean =>
  PRIORS[role].slots['1']?.champions[String(id)] !== undefined;

export function myChampion(role: FixtureRole): ChampionId {
  return pickChampion((id, p) => p.class === ME_CLASS[role] && inPriors(role, id));
}

/** Damage types of the base (mixed) enemy and ally teams, by seat. */
export const MIXED_DAMAGE: Readonly<Record<Role, ChampionProfile['damage']>> = {
  TOP: 'AD',
  JUNGLE: 'AP',
  MID: 'AP',
  ADC: 'AD',
  SUPPORT: 'AP',
};

const ALLY_DAMAGE: Readonly<Record<Role, ChampionProfile['damage']>> = {
  TOP: 'AD',
  JUNGLE: 'AD',
  MID: 'AP',
  ADC: 'AD',
  SUPPORT: 'AP',
};

export interface Lineup {
  readonly me: ChampionId;
  readonly allies: readonly { role: Role; championId: ChampionId }[];
  readonly enemies: readonly { role: Role; championId: ChampionId }[];
}

/** Enemies with one damage type per seat; my champion and `used` excluded. */
export function enemyTeam(
  damage: (role: Role) => ChampionProfile['damage'],
  used: ReadonlySet<ChampionId>,
  extra?: (id: ChampionId, tags: ChampionTags | undefined) => boolean,
): { role: Role; championId: ChampionId }[] {
  const taken = new Set(used);
  return ALL_ROLES.map((role) => {
    const championId = seatChampion(role, damage(role), taken, extra);
    taken.add(championId);
    return { role, championId };
  });
}

/** My four allies (every seat but `role`), base damage types; `used` excluded. */
export function allyTeam(
  role: Role,
  used: ReadonlySet<ChampionId>,
  extra?: (id: ChampionId, tags: ChampionTags | undefined) => boolean,
): { role: Role; championId: ChampionId }[] {
  const taken = new Set(used);
  return ALL_ROLES.filter((r) => r !== role).map((r) => {
    const championId = seatChampion(r, ALLY_DAMAGE[r], taken, extra);
    taken.add(championId);
    return { role: r, championId };
  });
}

export function baseLineup(role: FixtureRole, me: ChampionId = myChampion(role)): Lineup {
  const allies = allyTeam(role, new Set([me]));
  const used = new Set<ChampionId>([me, ...allies.map((a) => a.championId)]);
  return { me, allies, enemies: enemyTeam((r) => MIXED_DAMAGE[r], used) };
}

/** Ids used by a lineup (to keep variant teams disjoint from it). */
export const lineupIds = (l: Lineup): Set<ChampionId> =>
  new Set([l.me, ...l.allies.map((a) => a.championId), ...l.enemies.map((e) => e.championId)]);

/**
 * A game at `slot`'s time: every player at the expected level and minions
 * for the time, no kills; I own `myItems`; each of the other nine owns plain
 * items of its damage type matching the cost of each of mine, so item gold
 * is about even and both leads read "even".
 */
export function gameAt(role: Role, lineup: Lineup, slot: number, myItems: readonly ItemId[]): Game {
  const time = SLOT_TIME[Math.min(slot, SLOT_TIME.length) - 1] ?? 900;
  const costs = myItems.map(costOf);
  const seat = (s: { role: Role; championId: ChampionId }): Seat => ({
    role: s.role,
    player: playerState(s.championId, s.role, time, {
      items: plainMatching(profile(s.championId).damage, costs),
    }),
  });
  return {
    role,
    time,
    me: playerState(lineup.me, role, time, { items: [...myItems] }),
    allies: lineup.allies.map(seat),
    enemies: lineup.enemies.map(seat),
  };
}

const greedyCache = new Map<string, ItemId[]>();

/**
 * My first `count` finished items: the engine's own top pick (no priors) at
 * each slot of the base game, as a player following the advice would own.
 */
export function followedItems(role: FixtureRole, lineup: Lineup, count: number): ItemId[] {
  const key = `${role}|${lineup.me}|${count}`;
  const hit = greedyCache.get(key);
  if (hit !== undefined) return hit;
  const owned: ItemId[] = [];
  for (let slot = 1; slot <= count; slot += 1) {
    const top = rankGame(gameAt(role, lineup, slot, owned)).picks[0];
    if (top === undefined) break;
    owned.push(top.itemId);
  }
  greedyCache.set(key, owned);
  return owned;
}

/** The base game of a role at a slot (my items: the followed advice). */
export function baseGame(role: FixtureRole, slot = 1, lineup = baseLineup(role)): Game {
  return gameAt(role, lineup, slot, followedItems(role, lineup, slot - 1));
}

// --- Game edits ----------------------------------------------------------------

export const withEnemies = (game: Game, edit: (seat: Seat) => Seat): Game => ({
  ...game,
  enemies: game.enemies.map(edit),
});

export const withAllies = (game: Game, edit: (seat: Seat) => Seat): Game => ({
  ...game,
  allies: game.allies.map(edit),
});

export const withMe = (game: Game, edit: Partial<PlayerState>): Game => ({
  ...game,
  me: { ...game.me, ...edit },
});

/** Replaces the champion in one seat (same role, level, items). */
export const swapSeat =
  (role: Role, championId: ChampionId) =>
  (seat: Seat): Seat =>
    seat.role === role ? { ...seat, player: { ...seat.player, championId } } : seat;

// --- Ranking properties -------------------------------------------------------

export const ids = (r: DraftItemResult): ItemId[] => r.picks.map((p) => p.itemId);

/** A property-defined group of candidates (read from the shop or from the pick). */
export type GroupTest = (id: ItemId, pick: DraftPick) => boolean;

/** Number of candidates of a ranking in a group. */
export const countWhere = (r: DraftItemResult, test: GroupTest): number =>
  r.picks.filter((p) => test(p.itemId, p)).length;

/**
 * Mean 0-based rank, over the full ranking, of the candidates in a group;
 * NaN when the group is empty (so any comparison with it fails). Lower is
 * better: "context X favours group G" = this decreases under X.
 */
export function meanRankWhere(r: DraftItemResult, test: GroupTest): number {
  let sum = 0;
  let n = 0;
  r.picks.forEach((p, i) => {
    if (test(p.itemId, p)) {
      sum += i;
      n += 1;
    }
  });
  return n === 0 ? Number.NaN : sum / n;
}

/** Mean `pick.score` of the candidates in a group; NaN when the group is empty. */
export function meanScoreWhere(r: DraftItemResult, test: GroupTest): number {
  const picks = r.picks.filter((p) => test(p.itemId, p));
  return picks.length === 0 ? Number.NaN : picks.reduce((s, p) => s + p.score, 0) / picks.length;
}

/** Mean score of group `a` minus mean score of group `b` (NaN when either is empty). */
export const scoreGap = (r: DraftItemResult, a: GroupTest, b: GroupTest): number =>
  meanScoreWhere(r, a) - meanScoreWhere(r, b);

export function medianSeconds(r: DraftItemResult): number {
  const s = r.picks.map((p) => p.seconds).sort((a, b) => a - b);
  if (s.length === 0) return 0;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

export const pickOf = (r: DraftItemResult, id: ItemId): DraftPick | undefined =>
  r.picks.find((p) => p.itemId === id);
