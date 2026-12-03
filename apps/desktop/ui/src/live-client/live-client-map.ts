/**
 * Pure mapping from raw Live Client Data API payloads to `GameState`
 * (BL-042a / issue #99, SPECS §8.2/§9).
 *
 * The output deliberately reuses the shared `GameState`/`PlayerState`
 * contract (SPECS §8.2) so the item engine consumes it unchanged. No I/O,
 * no Tauri, no React — fully unit-testable with fixtures.
 *
 * Mapping contract (recorded in D-147):
 * - Only `/liveclientdata/gamestats` + `/liveclientdata/playerlist` are
 *   read. `/allgamedata` and `/activeplayer` are excluded by the owner
 *   ruling, so `goldDiff`, `towers` and `dragons` are NEVER populated —
 *   they stay absent (optional in the schema) rather than invented. The
 *   win/lose/even estimate therefore leans on the team kill diff only
 *   (D-105); per-player gold is not exposed for other players anyway.
 * - `championName` -> `championId` goes through a caller-supplied lookup
 *   (`championIdByKey`, normally built from the champion catalog). The
 *   LCD name is the localized display name, which can differ from the
 *   catalog name (apostrophes, spacing, client locale); matching is
 *   case-insensitive and ignores non-alphanumerics, and names that still
 *   do not resolve are reported in `unmappedChampionNames` and excluded
 *   from `GameState` — never guessed.
 * - The local player is identified by hint, not by a client flag (the
 *   narrow endpoints expose none): `localChampionId` (the picked
 *   champion) must match exactly one player; `localRole` breaks ties when
 *   several players share the champion (mirror match). Anything ambiguous
 *   yields `localPlayerIdentified: false`, `gameState: null` and the raw
 *   player list still populated for measurement.
 * - `items` keeps one entry per inventory slot (`itemID > 0`, slot order);
 *   stacked consumable `count`s are not expanded — the engine counts owned
 *   completed items, and a stack is one slot.
 * - `kills` on `GameState` is the team kill diff (my team minus the rest),
 *   computed over every parsed player with a known team — champion mapping
 *   does not affect it.
 */

import {
  type ChampionId,
  type GameState,
  type ItemId,
  type PlayerState,
  type Role,
} from '@draftorb/shared';

import {
  lcdGameStatsSchema,
  lcdPlayerListSchema,
  type LcdGameStats,
  type LcdPlayer,
} from './live-client-types';

/** LCD position strings -> shared roles (upper-case Live Client vocabulary;
 * the LCU mapper matches the same names case-insensitively, B-115). */
const POSITION_TO_ROLE: Readonly<Record<string, Role>> = {
  TOP: 'TOP',
  JUNGLE: 'JUNGLE',
  MIDDLE: 'MID',
  BOTTOM: 'ADC',
  UTILITY: 'SUPPORT',
};

/** Normalized lookup key: case-insensitive, alphanumerics only. */
export function lcdChampionKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** One playerlist entry after validation and champion-name resolution. */
export interface LcdMappedPlayer {
  /** Raw LCD champion name, or null when the entry omitted it. */
  championName: string | null;
  /** Resolved champion id, or null when the name is unknown/unmapped. */
  championId: ChampionId | null;
  /** Raw LCD team string (`ORDER`/`CHAOS`), or null when absent. */
  team: string | null;
  /** Role inferred from `position`, or null when absent/unknown. */
  role: Role | null;
  isBot: boolean | null;
  kills: number;
  deaths: number;
  assists: number;
  creepScore: number | null;
  level: number | null;
  /** Owned item ids, one per occupied slot, in slot order. */
  items: ItemId[];
}

export interface LcdGameSnapshot {
  /** Elapsed game time in seconds, or null when gamestats carried none. */
  gameTimeSeconds: number | null;
  /** Every parsed playerlist entry, in client order (mapped or not). */
  players: LcdMappedPlayer[];
  /** Distinct champion names that failed the id lookup (honest gap signal). */
  unmappedChampionNames: string[];
  /** Index into `players` of the local player, or null when unidentified. */
  localPlayerIndex: number | null;
  /** True when `localPlayerIndex` resolved to exactly one player. */
  localPlayerIdentified: boolean;
  /**
   * `GameState` for the item engine — populated only when the local
   * player is identified AND the game clock is known. `goldDiff`,
   * `towers` and `dragons` are always absent (not exposed by the narrow
   * endpoints; D-147).
   */
  gameState: GameState | null;
}

export interface LcdMapOptions {
  /**
   * Normalized champion name -> champion id (build with `lcdChampionKey`
   * over the catalog names). Absent/empty means every champion is
   * unmapped and `gameState` stays null.
   */
  championIdByKey?: ReadonlyMap<string, ChampionId>;
  /** Picked champion of the local player (draft handoff), when known. */
  localChampionId?: ChampionId;
  /** Drafted role of the local player, used to break champion ties. */
  localRole?: Role;
}

function playerRole(player: LcdPlayer): Role | null {
  const role = POSITION_TO_ROLE[player.position ?? ''];
  return role ?? null;
}

function toMappedPlayer(
  player: LcdPlayer,
  championIdByKey?: ReadonlyMap<string, ChampionId>,
): {
  mapped: LcdMappedPlayer;
  resolved: boolean;
} {
  const championName = player.championName ?? null;
  const championId =
    championName === null ? null : (championIdByKey?.get(lcdChampionKey(championName)) ?? null);
  const items: ItemId[] = [];
  for (const item of player.items ?? []) {
    if (item.itemID > 0) items.push(item.itemID);
  }
  return {
    resolved: championId !== null,
    mapped: {
      championName,
      championId,
      team: player.team ?? null,
      role: playerRole(player),
      isBot: player.isBot ?? null,
      kills: player.scores?.kills ?? 0,
      deaths: player.scores?.deaths ?? 0,
      assists: player.scores?.assists ?? 0,
      creepScore: player.scores?.creepScore ?? null,
      level: player.level ?? null,
      items,
    },
  };
}

/** Elapsed seconds from gamestats: `gameTime` first, `gameLength` fallback. */
export function lcdGameTimeSeconds(stats: LcdGameStats): number | null {
  if (stats.gameTime !== undefined) return stats.gameTime;
  const length = stats.gameLength;
  if (length === undefined) return null;
  const total = (length.hours ?? 0) * 3600 + (length.minutes ?? 0) * 60 + (length.seconds ?? 0);
  return total > 0 ? total : null;
}

/**
 * Index of the local player, or -1. Strategy (D-147): the picked champion
 * must match exactly one playerlist entry; `localRole` then filters
 * candidates by `position`-derived role. No hint, no match or several
 * survivors all mean "unidentified" — the caller gets the raw player list
 * instead of a guessed `me`.
 */
function localPlayerIndex(players: readonly LcdMappedPlayer[], opts: LcdMapOptions): number {
  if (opts.localChampionId === undefined) return -1;
  let candidates = players
    .map((player, index) => ({ player, index }))
    .filter(({ player }) => player.championId === opts.localChampionId);
  if (candidates.length !== 1 && opts.localRole !== undefined) {
    const byRole = candidates.filter(({ player }) => player.role === opts.localRole);
    if (byRole.length > 0) candidates = byRole;
  }
  if (candidates.length !== 1) return -1;
  const only = candidates[0];
  return only === undefined ? -1 : only.index;
}

function toPlayerState(player: LcdMappedPlayer): PlayerState {
  const state: PlayerState = {
    championId: player.championId as ChampionId,
    kills: player.kills,
    deaths: player.deaths,
    assists: player.assists,
    items: player.items,
  };
  if (player.creepScore !== null) state.cs = player.creepScore;
  if (player.level !== null) state.level = player.level;
  return state;
}

/**
 * Validates and maps the raw `gameStats`/`players` payloads. Returns `null`
 * when either payload does not match its lenient schema at all (missing
 * fields inside entries are fine — they degrade to nulls/zeros).
 */
export function mapLcdGame(
  gameStatsRaw: unknown,
  playersRaw: unknown,
  opts: LcdMapOptions = {},
): LcdGameSnapshot | null {
  const statsParsed = lcdGameStatsSchema.safeParse(gameStatsRaw ?? {});
  const playersParsed = lcdPlayerListSchema.safeParse(playersRaw);
  if (!statsParsed.success || !playersParsed.success) return null;

  const mapped: LcdMappedPlayer[] = [];
  const unmapped = new Set<string>();
  for (const player of playersParsed.data) {
    const { mapped: entry, resolved } = toMappedPlayer(player, opts.championIdByKey);
    mapped.push(entry);
    if (!resolved && entry.championName !== null) unmapped.add(entry.championName);
  }

  const gameTimeSeconds = lcdGameTimeSeconds(statsParsed.data);
  const meIndex = localPlayerIndex(mapped, opts);
  const me = meIndex >= 0 ? mapped[meIndex] : undefined;
  const myTeam = me?.team ?? null;

  let gameState: GameState | null = null;
  if (me !== undefined && myTeam !== null && gameTimeSeconds !== null) {
    const roster = mapped.filter((player) => player.championId !== null);
    const allies = roster.filter((p) => p.team === myTeam && p !== me).slice(0, 4);
    const enemies = roster.filter((p) => p.team !== null && p.team !== myTeam).slice(0, 5);
    // Team kill diff over every parsed player with a known team: champion
    // mapping is irrelevant for the score, so unmapped players still count.
    let myKills = 0;
    let theirKills = 0;
    for (const player of mapped) {
      if (player.team === myTeam) myKills += player.kills;
      else if (player.team !== null) theirKills += player.kills;
    }
    gameState = {
      time: gameTimeSeconds,
      me: toPlayerState(me),
      allies: allies.map(toPlayerState),
      enemies: enemies.map(toPlayerState),
      kills: myKills - theirKills,
    };
  }

  return {
    gameTimeSeconds,
    players: mapped,
    unmappedChampionNames: [...unmapped],
    localPlayerIndex: meIndex >= 0 ? meIndex : null,
    localPlayerIdentified: me !== undefined,
    gameState,
  };
}
