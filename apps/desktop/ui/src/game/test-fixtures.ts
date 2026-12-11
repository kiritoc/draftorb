/**
 * Shared Live Client fixtures for the game-screen tests: a 2v2 slice of a
 * game in the raw `/liveclientdata/playerlist` shape (no identifiers), the
 * champion catalog the lookup is built from, and a tiny item catalog.
 */

import type { Champion, ItemClassesExport, ItemsMap } from '@draftorb/shared';

import {
  mapLcdGame,
  type LcdGameSnapshot,
  type LcdMapOptions,
} from '../live-client/live-client-map';
import { championLookup } from './game-teams';

export const CHAMPIONS: Champion[] = [
  { id: 40, name: 'Janna', icon: 'Janna.png', roles: ['SUPPORT'] },
  { id: 222, name: 'Jinx', icon: 'Jinx.png', roles: ['ADC'] },
  { id: 412, name: 'Thresh', icon: 'Thresh.png', roles: ['SUPPORT'] },
  { id: 51, name: 'Caitlyn', icon: 'Caitlyn.png', roles: ['ADC'] },
  { id: 62, name: 'Wukong', icon: 'MonkeyKing.png', roles: ['TOP', 'JUNGLE'] },
];

export const PLAYERS = [
  {
    championName: 'Janna',
    team: 'ORDER',
    position: 'UTILITY',
    level: 9,
    scores: { kills: 0, deaths: 1, assists: 6, creepScore: 20 },
    items: [{ itemID: 3850, slot: 0 }],
  },
  {
    championName: 'Jinx',
    team: 'ORDER',
    position: 'BOTTOM',
    level: 10,
    scores: { kills: 4, deaths: 1, assists: 2, creepScore: 120 },
    items: [],
  },
  {
    championName: 'Thresh',
    team: 'CHAOS',
    position: 'UTILITY',
    level: 9,
    scores: { kills: 1, deaths: 2, assists: 3, creepScore: 15 },
    items: [],
  },
  {
    championName: 'Caitlyn',
    team: 'CHAOS',
    position: 'BOTTOM',
    level: 9,
    scores: { kills: 1, deaths: 2, assists: 0, creepScore: 110 },
    items: [],
  },
];

export const LOOKUP = championLookup(CHAMPIONS);

/** Maps `PLAYERS` (or `players`) at 10:00 with the champion lookup and `hint`. */
export function snapshotOf(
  hint: Omit<LcdMapOptions, 'championIdByKey'> = {},
  players: unknown = PLAYERS,
): LcdGameSnapshot {
  const snapshot = mapLcdGame({ gameTime: 600 }, players, { championIdByKey: LOOKUP, ...hint });
  if (snapshot === null) throw new Error('fixture payload did not map');
  return snapshot;
}

function item(id: number, name: string, goldTotal: number, stats: Record<string, number>) {
  return {
    id,
    name,
    icon: `${id}.png`,
    goldTotal,
    purchasable: true,
    tags: [],
    from: [],
    into: [],
    stats,
  };
}

export const ITEMS: ItemsMap = {
  '3850': item(3850, 'World Atlas', 400, { FlatHPPoolMod: 30 }),
  '3190': item(3190, 'Locket of the Iron Solari', 2200, { FlatHPPoolMod: 200 }),
  '3107': item(3107, 'Redemption', 2300, { FlatHPPoolMod: 200 }),
  '3504': item(3504, 'Ardent Censer', 2300, { FlatMagicDamageMod: 45 }),
  '6617': item(6617, 'Moonstone Renewer', 2200, { FlatMagicDamageMod: 25 }),
};

export const CLASSES: ItemClassesExport = {
  patch: '16.22',
  items: {
    '3850': { cls: 'starter' },
    '3190': { cls: 'completed' },
    '3107': { cls: 'completed' },
    '3504': { cls: 'completed' },
    '6617': { cls: 'completed' },
  },
};
