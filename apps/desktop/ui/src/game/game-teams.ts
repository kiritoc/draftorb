/**
 * Game-screen read model (v3, GOALS "Game screen", D-147).
 *
 * Pure helpers between the mapped Live Client snapshot and the view:
 * the champion-name lookup the mapper needs, the local-player hint (draft
 * handoff or the player's own choice), the "which champion are you?"
 * options, the team split and the game clock. Nothing here guesses: an
 * unidentified local player stays unidentified until the player chooses.
 */

import type { Champion, ChampionId, ItemId, Role } from '@draftorb/shared';

import {
  lcdChampionKey,
  type LcdGameSnapshot,
  type LcdMapOptions,
  type LcdMappedPlayer,
} from '../live-client/live-client-map';
import { strings } from '../strings';

/** Live Client team names: ORDER plays on the blue side, CHAOS on the red side. */
const BLUE_TEAM = 'ORDER';
const RED_TEAM = 'CHAOS';

/**
 * Normalized champion name -> id for `LcdMapOptions.championIdByKey`.
 * Display names come first; the Data Dragon icon base name (`MonkeyKing`
 * for Wukong) is a secondary key that never overrides a display name.
 */
export function championLookup(champions: readonly Champion[]): ReadonlyMap<string, ChampionId> {
  const byKey = new Map<string, ChampionId>();
  for (const champion of champions) byKey.set(lcdChampionKey(champion.name), champion.id);
  for (const champion of champions) {
    const iconKey = lcdChampionKey(champion.icon.replace(/\.png$/i, ''));
    if (iconKey !== '' && !byKey.has(iconKey)) byKey.set(iconKey, champion.id);
  }
  return byKey;
}

/** The player's own answer to "which champion are you?". */
export interface LocalChoice {
  readonly championId: ChampionId;
  readonly role: Role | null;
}

/**
 * Local-player hint for the mapper: the player's own choice wins over the
 * champion handed off by the pick screen; the role only breaks ties
 * between mirror picks (D-147 item 6).
 */
export function localHint(
  choice: LocalChoice | null,
  handoffChampionId: ChampionId | null,
  handoffRole: Role | null,
): Pick<LcdMapOptions, 'localChampionId' | 'localRole'> {
  if (choice !== null) {
    return choice.role === null
      ? { localChampionId: choice.championId }
      : { localChampionId: choice.championId, localRole: choice.role };
  }
  if (handoffChampionId === null) return {};
  return handoffRole === null
    ? { localChampionId: handoffChampionId }
    : { localChampionId: handoffChampionId, localRole: handoffRole };
}

function teamLabel(team: string | null): string {
  if (team === BLUE_TEAM) return strings.gameBlueTeam;
  if (team === RED_TEAM) return strings.gameRedTeam;
  return strings.gameOtherTeam;
}

export interface LocalChoiceOption {
  /** Index into `snapshot.players`; stable for the whole game. */
  readonly index: number;
  readonly championId: ChampionId;
  readonly role: Role | null;
  readonly label: string;
}

/** Every mapped player, as options for "which champion are you?". */
export function localChoiceOptions(snapshot: LcdGameSnapshot): LocalChoiceOption[] {
  const options: LocalChoiceOption[] = [];
  snapshot.players.forEach((player, index) => {
    if (player.championId === null || player.championName === null) return;
    const role = player.role === null ? '' : ` · ${strings.roleNames[player.role]}`;
    options.push({
      index,
      championId: player.championId,
      role: player.role,
      label: `${player.championName} · ${teamLabel(player.team)}${role}`,
    });
  });
  return options;
}

export interface GamePlayerRow {
  /** Index into `snapshot.players`. */
  readonly index: number;
  readonly championId: ChampionId | null;
  readonly championName: string;
  readonly role: Role | null;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly creepScore: number | null;
  readonly level: number | null;
  readonly items: readonly ItemId[];
  readonly isMe: boolean;
}

export interface GameTeamView {
  readonly label: string;
  readonly rows: readonly GamePlayerRow[];
}

function toRow(player: LcdMappedPlayer, index: number, meIndex: number | null): GamePlayerRow {
  return {
    index,
    championId: player.championId,
    championName: player.championName ?? '?',
    role: player.role,
    kills: player.kills,
    deaths: player.deaths,
    assists: player.assists,
    creepScore: player.creepScore,
    level: player.level,
    items: player.items,
    isMe: index === meIndex,
  };
}

/**
 * Splits the players into teams. With the local player identified: your
 * team first, then the enemy team; otherwise blue then red. Players with
 * no team come last; empty groups are dropped.
 */
export function gameTeams(snapshot: LcdGameSnapshot): GameTeamView[] {
  const meIndex = snapshot.localPlayerIndex;
  const rows = snapshot.players.map((player, index) => ({
    team: player.team,
    row: toRow(player, index, meIndex),
  }));
  const myTeam = meIndex === null ? null : (snapshot.players[meIndex]?.team ?? null);
  const groups: { label: string; match: (team: string | null) => boolean }[] =
    myTeam === null
      ? [
          { label: strings.gameBlueTeam, match: (team) => team === BLUE_TEAM },
          { label: strings.gameRedTeam, match: (team) => team === RED_TEAM },
          {
            label: strings.gameOtherTeam,
            match: (team) => team !== BLUE_TEAM && team !== RED_TEAM,
          },
        ]
      : [
          { label: strings.gameYourTeam, match: (team) => team === myTeam },
          { label: strings.gameEnemyTeam, match: (team) => team !== null && team !== myTeam },
          { label: strings.gameOtherTeam, match: (team) => team === null },
        ];
  return groups
    .map((group) => ({
      label: group.label,
      rows: rows.filter(({ team }) => group.match(team)).map(({ row }) => row),
    }))
    .filter((group) => group.rows.length > 0);
}

/** `m:ss` (or `h:mm:ss` past an hour) from elapsed seconds. */
export function formatGameClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
