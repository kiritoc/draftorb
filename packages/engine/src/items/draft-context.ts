/**
 * @draftorb/engine — The game as the draft item model sees it (D-177).
 *
 * Turns a `GameState` into what the value model needs: who I am (profile,
 * level now and over the horizon, gold in hand, income), the next slot and
 * how lane-focused it is, the enemies weighted by threat and lane, my team,
 * my own lead and my team's lead (separately), and the scaling of both
 * compositions. Pure and deterministic.
 */

import type {
  ChampionClass,
  ChampionId,
  ChampionProfile,
  ChampionProfiles,
  ChampionTagsMap,
  GameState,
  ItemShop,
  ItemsMap,
  PlayerState,
  Role,
} from '@draftorb/shared';

import { computeThreatScores } from '../threat.js';
import { DEFAULT_ITEMS_CONFIG } from './config.js';
import type { ItemLaneContext } from './context.js';
import type { Curve, DraftItemConfig } from './draft-config.js';

export type Lead = 'ahead' | 'even' | 'behind';

const ARCHETYPE_CLASS: Readonly<Record<string, ChampionClass>> = {
  assassin: 'assassin',
  catcher: 'tank',
  diver: 'fighter',
  enchanter: 'enchanter',
  engage: 'tank',
  mage: 'mage',
  marksman: 'marksman',
  poke: 'mage',
  skirmisher: 'fighter',
  tank: 'tank',
  warden: 'tank',
};

/** Used for a champion missing from the profiles (a brand-new champion). */
export const FALLBACK_PROFILE: ChampionProfile = {
  class: 'fighter',
  damage: 'MIXED',
  hp: { base: 620, perLevel: 100 },
  armor: { base: 30, perLevel: 4.5 },
  mr: { base: 31, perLevel: 1.7 },
  ad: { base: 60, perLevel: 3 },
  resource: 'mana',
  mana: { base: 300, perLevel: 40 },
  attackRange: 175,
  attackSpeed: 0.65,
};

export function profileOf(
  profiles: ChampionProfiles,
  tags: ChampionTagsMap | undefined,
  championId: ChampionId,
): ChampionProfile {
  const base = profiles[String(championId)] ?? FALLBACK_PROFILE;
  const tag = tags?.[String(championId)];
  if (tag === undefined) return base;
  return {
    ...base,
    class: ARCHETYPE_CLASS[tag.archetype] ?? base.class,
    damage: tag.damageType === 'NONE' ? base.damage : tag.damageType,
    attackRange: tag.range === 'MELEE' ? Math.min(base.attackRange, 250) : base.attackRange,
  };
}

/** The game's level growth curve. */
export function atLevel(growth: { base: number; perLevel: number }, level: number): number {
  const n = level - 1;
  return growth.base + growth.perLevel * n * (0.7025 + 0.0175 * n);
}

/** Linear interpolation over `[minute, value]` anchors, last slope beyond. */
export function curveAt(curve: Curve, minutes: number): number {
  const first = curve[0];
  if (first === undefined) return 0;
  if (minutes <= first[0]) return first[1];
  for (let i = 1; i < curve.length; i += 1) {
    const [m1, v1] = curve[i] ?? first;
    const [m0, v0] = curve[i - 1] ?? first;
    if (minutes <= m1 || i === curve.length - 1) {
      return m1 === m0 ? v1 : v0 + ((v1 - v0) * (minutes - m0)) / (m1 - m0);
    }
  }
  return first[1];
}

export interface Fighter {
  readonly championId: ChampionId;
  readonly profile: ChampionProfile;
  readonly level: number;
  readonly items: readonly number[];
  /** Weight of this enemy in the fights the next item is for (sums to 1). */
  readonly weight: number;
}

export interface GameContext {
  readonly role: Role | undefined;
  readonly me: ChampionProfile;
  readonly ranged: boolean;
  readonly level: number;
  /** Level expected halfway through the horizon. */
  readonly levelAhead: number;
  /** Next finished item: finished items owned + 1 (boots apart). */
  readonly slot: number;
  /** 0..1: how much the next item is for the lane rather than the whole team. */
  readonly laneFocus: number;
  readonly horizonSeconds: number;
  /** The slot's horizon before composition timing moved it. */
  readonly baseHorizonSeconds: number;
  readonly goldInHand: number;
  readonly goldPerSecond: number;
  readonly enemies: readonly Fighter[];
  readonly allies: readonly Fighter[];
  /** Allies the item's ally effects reach in a typical fight of this slot. */
  readonly alliesInFight: number;
  /** -1..1: my lead over my lane opponents (kills and visible item gold). */
  readonly myLead: number;
  /** -1..1: my team's lead (team kill difference, visible item gold). */
  readonly teamLead: number;
  /** -1..1: my team's scaling (late positive, early negative), from champion tags. */
  readonly timing: number;
  /** -1..1: the enemy team's scaling (late positive, early negative). */
  readonly enemyTiming: number;
  /** 0..1: how much my team lacks a frontline (no tank or fighter beside me). */
  readonly frontlineNeed: number;
  readonly fedEnemies: readonly ChampionId[];
  readonly fedAllies: readonly ChampionId[];
}

export interface ContextInput {
  readonly state: GameState;
  readonly shop: ItemShop;
  readonly profiles: ChampionProfiles;
  readonly items: ItemsMap;
  readonly championTags?: ChampionTagsMap;
  readonly focus?: readonly ChampionId[];
  readonly lead?: Lead;
  readonly role?: Role;
  readonly lane?: ItemLaneContext;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function itemGold(items: ItemsMap, ids: readonly number[]): number {
  return ids.reduce((s, id) => s + (items[String(id)]?.goldTotal ?? 0), 0);
}

/** Level now (reported, else from the role's level curve) and later. */
function levels(
  player: PlayerState,
  time: number,
  role: Role | undefined,
  config: DraftItemConfig,
  laterSeconds: number,
): { now: number; later: number } {
  const curve = config.levelCurve[role ?? 'TOP'];
  const expected = curveAt(curve, time / 60);
  const now = player.level ?? Math.round(expected);
  const later = curveAt(curve, (time + laterSeconds) / 60) + (now - expected);
  return { now: clamp(now, 1, 18), later: clamp(later, 1, 18) };
}

/** Gold in hand: gold earned (curve adjusted for my kills, assists, minions) minus my items. */
export function estimateGoldInHand(
  player: PlayerState,
  time: number,
  role: Role | undefined,
  items: ItemsMap,
  config: DraftItemConfig,
): number {
  const r = role ?? 'TOP';
  const minutes = time / 60;
  const expected = config.expectedPerMinute[r];
  const earned =
    curveAt(config.goldCurve[r], minutes) +
    config.goldPer.kill * (player.kills - expected.kills * minutes) +
    config.goldPer.assist * (player.assists - expected.assists * minutes) +
    (player.cs === undefined ? 0 : config.goldPer.minion * (player.cs - expected.cs * minutes));
  return Math.max(0, earned - itemGold(items, player.items));
}

function scaling(tags: ChampionTagsMap | undefined, ids: readonly ChampionId[]): number {
  const known = ids.flatMap((id) => {
    const s = tags?.[String(id)]?.scaling;
    return s === undefined ? [] : [(s.late ? 1 : 0) - (s.early ? 1 : 0)];
  });
  return known.length === 0 ? 0 : known.reduce((a, b) => a + b, 0) / known.length;
}

function kdaOf(players: readonly PlayerState[]): number {
  return players.reduce((s, p) => s + p.kills + 0.5 * p.assists - p.deaths, 0);
}

export function buildContext(input: ContextInput, config: DraftItemConfig): GameContext {
  const { state, shop, role, items } = input;
  const tags = input.championTags;
  const me = profileOf(input.profiles, tags, state.me.championId);
  const finished = state.me.items.filter((id) => shop.items[String(id)]?.kind === 'legendary');
  const slot = finished.length + 1;
  const at = (table: readonly number[]): number =>
    table[clamp(slot, 1, table.length) - 1] ?? table[table.length - 1] ?? 0;

  const allyIds = state.allies.map((p) => p.championId);
  const enemyIds = state.enemies.map((p) => p.championId);
  // Composition timing (D-177): a scaling team can afford slower items, an
  // early team wants its spike now; an enemy team strong now (early) or later
  // (scaling) both call for power sooner: survive their window, or close the
  // game before it.
  const timing = clamp(scaling(tags, [state.me.championId, ...allyIds]), -1, 1);
  const enemyTiming = clamp(scaling(tags, enemyIds), -1, 1);
  const horizonSeconds =
    at(config.horizonSeconds) *
    (1 + config.timingHorizonScale * (timing - Math.abs(enemyTiming) / 2));
  const lvl = levels(state.me, state.time, role, config, horizonSeconds / 2);
  const income = config.goldCurve[role ?? 'TOP'];
  const minutes = state.time / 60;
  const goldPerSecond =
    ((curveAt(income, minutes + 1) - curveAt(income, minutes)) / 60) *
    at(config.incomeShare[role ?? 'TOP']);

  // Roles from the game client: lane opponents and junglers.
  const roleOf = new Map<ChampionId, Role>();
  for (const p of [...(input.lane?.allies ?? []), ...(input.lane?.enemies ?? [])]) {
    roleOf.set(p.championId, p.role);
  }
  const opponents: readonly Role[] =
    role === undefined ? [] : role === 'ADC' || role === 'SUPPORT' ? ['ADC', 'SUPPORT'] : [role];
  const laneFocus = role === undefined || input.lane === undefined ? 0 : at(config.laneFocus);
  const inLane = (id: ChampionId): boolean => {
    const r = roleOf.get(id);
    return r !== undefined && (opponents.includes(r) || (r === 'JUNGLE' && role !== 'JUNGLE'));
  };
  const lanePlayers = state.enemies.filter((p) => inLane(p.championId)).length;
  const focus = new Set(input.focus ?? []);
  const roleDamage = (id: ChampionId): number => {
    const r = roleOf.get(id);
    return r === undefined ? 1 : config.roleDamage[r];
  };

  const weigh = (team: readonly PlayerState[], laneOf: (id: ChampionId) => boolean) => {
    if (team.length === 0) return { weights: [] as number[], fed: [] as ChampionId[] };
    const base = computeThreatScores(team, state.time, items, tags).shares;
    const equal = 1 / team.length;
    const raw = team.map(
      (p, i) =>
        (base[i] || equal) *
        roleDamage(p.championId) *
        (focus.has(p.championId) ? config.focusWeight : 1),
    );
    const total = raw.reduce((s, v) => s + v, 0) || 1;
    const lanes = team.filter((p) => laneOf(p.championId)).length;
    const weights = team.map((p, i) => {
      const teamShare = (raw[i] ?? 0) / total;
      if (lanes === 0) return teamShare;
      const laneShare = laneOf(p.championId) ? (raw[i] ?? 0) : 0;
      const laneTotal = team.reduce((s, q, j) => s + (laneOf(q.championId) ? (raw[j] ?? 0) : 0), 0);
      return (1 - laneFocus) * teamShare + laneFocus * (laneShare / (laneTotal || 1));
    });
    const fedShare = Math.max(
      DEFAULT_ITEMS_CONFIG.fedMinShare,
      equal * DEFAULT_ITEMS_CONFIG.fedEqualShareMult,
    );
    const fed = team
      .filter((p, i) => focus.has(p.championId) || (base[i] ?? 0) >= fedShare)
      .map((p) => p.championId);
    return { weights, fed };
  };

  const fighter = (p: PlayerState, weight: number): Fighter => ({
    championId: p.championId,
    profile: profileOf(input.profiles, tags, p.championId),
    level: levels(p, state.time, roleOf.get(p.championId), config, horizonSeconds / 2).later,
    items: p.items,
    weight,
  });
  const enemyWeights = weigh(state.enemies, inLane);
  const partner = (id: ChampionId): boolean => {
    const r = roleOf.get(id);
    return (role === 'SUPPORT' && r === 'ADC') || (role === 'ADC' && r === 'SUPPORT');
  };
  const allyWeights = weigh(state.allies, partner);
  const allies = state.allies.map((p, i) => fighter(p, allyWeights.weights[i] ?? 0));
  const partners = state.allies.filter((p) => partner(p.championId)).length;
  const alliesInFight =
    state.allies.length === 0
      ? 0
      : laneFocus * Math.min(partners, 1) + (1 - laneFocus) * Math.min(state.allies.length, 4);

  // Leads. Mine: against my lane opponents (or the whole team without roles).
  const laneEnemies = lanePlayers > 0 ? state.enemies.filter((p) => inLane(p.championId)) : [];
  const versus = laneEnemies.length > 0 ? laneEnemies : state.enemies;
  const forced =
    input.lead === undefined
      ? undefined
      : input.lead === 'ahead'
        ? 1
        : input.lead === 'behind'
          ? -1
          : 0;
  let myLead = 0;
  let teamLead = 0;
  if (forced !== undefined) {
    myLead = forced * config.lead.scenario;
    teamLead = forced * config.lead.scenario;
  } else if (versus.length > 0) {
    const perPlayer = (players: readonly PlayerState[]): number =>
      itemGold(
        items,
        players.flatMap((p) => p.items),
      ) / Math.max(players.length, 1);
    const myGold = itemGold(items, state.me.items) - perPlayer(versus);
    const myKda =
      state.me.kills + 0.5 * state.me.assists - state.me.deaths - kdaOf(versus) / versus.length;
    myLead = Math.tanh(0.5 * (myGold / config.lead.goldScale + myKda / config.lead.kdaScale));
    const mine = [state.me, ...state.allies];
    const teamGold = perPlayer(mine) - perPlayer(state.enemies);
    const kills = state.kills ?? (kdaOf(mine) - kdaOf(state.enemies)) / 2;
    teamLead = Math.tanh(
      0.5 * (teamGold / config.lead.goldScale + kills / (config.lead.kdaScale * 2)),
    );
  }

  const front = (p: ChampionProfile): boolean => p.class === 'tank' || p.class === 'fighter';
  const frontliners = allies.filter((a) => front(a.profile)).length + (front(me) ? 1 : 0);
  const frontlineNeed = state.allies.length === 0 ? 0 : clamp(1 - frontliners / 2, 0, 1);

  return {
    role,
    me,
    ranged: me.attackRange > 350,
    level: lvl.now,
    levelAhead: lvl.later,
    slot,
    laneFocus,
    horizonSeconds,
    baseHorizonSeconds: at(config.horizonSeconds),
    goldInHand: estimateGoldInHand(state.me, state.time, role, items, config),
    goldPerSecond,
    enemies: state.enemies.map((p, i) => fighter(p, enemyWeights.weights[i] ?? 0)),
    allies,
    alliesInFight,
    myLead,
    teamLead,
    timing,
    enemyTiming,
    frontlineNeed,
    fedEnemies: enemyWeights.fed,
    fedAllies: allyWeights.fed,
  };
}

/** Lead label for the UI. */
export function leadLabel(lead: number, config: DraftItemConfig): Lead {
  if (lead >= config.lead.labelThreshold) return 'ahead';
  if (lead <= -config.lead.labelThreshold) return 'behind';
  return 'even';
}
