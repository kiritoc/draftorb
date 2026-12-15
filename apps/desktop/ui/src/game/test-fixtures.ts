/**
 * Shared Live Client fixtures for the game-screen tests: a 2v2 slice of a
 * game in the raw `/liveclientdata/playerlist` shape (no identifiers), the
 * champion catalog the lookup is built from, a tiny item catalog with its
 * real ids and classes (B-185), and the draft item model files (D-177).
 * Written inline: tests never read the local data folder.
 */

import type {
  Champion,
  ChampionProfile,
  ChampionProfiles,
  ItemClassesExport,
  ItemPriorsExport,
  ItemShop,
  ItemsMap,
} from '@draftorb/shared';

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
    items: [{ itemID: 3865, slot: 0 }],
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

/** Ids, names, costs and classes as in the 16.24 catalog (B-185). */
export const ITEMS: ItemsMap = {
  '3865': item(3865, 'World Atlas', 400, {}),
  '3190': item(3190, 'Locket of the Iron Solari', 2200, {
    FlatHPPoolMod: 200,
    FlatArmorMod: 30,
    FlatSpellBlockMod: 30,
  }),
  '3107': item(3107, 'Redemption', 2300, { FlatMagicDamageMod: 30 }),
  '3504': item(3504, 'Ardent Censer', 2200, { FlatMagicDamageMod: 45 }),
  '6617': item(6617, 'Moonstone Renewer', 2200, { FlatHPPoolMod: 200, FlatMagicDamageMod: 25 }),
};

export const CLASSES: ItemClassesExport = {
  patch: '16.22',
  items: {
    '3865': { cls: 'quest_line', laneFamily: 'support' },
    '3190': { cls: 'completed' },
    '3107': { cls: 'completed' },
    '3504': { cls: 'completed' },
    '6617': { cls: 'completed' },
  },
};

const ally = { requiresAlly: true } as const;
const noDamage = { min: 0, max: 0, by: 'none' } as const;

/**
 * `item-shop.json` (schema v3) entries for the `ITEMS` ids plus one pair of
 * boots, copied from the 16.24 shop: Moonstone Renewer's passive has no
 * parsed magnitude (`valued: false`) and its numbers unread, like in the
 * real file.
 */
export const SHOP: ItemShop = {
  schemaVersion: 3,
  patch: '16.22',
  source: { url: 'https://wiki.leagueoflegends.com', license: 'CC BY-SA 3.0' },
  items: {
    '3865': {
      name: 'World Atlas',
      kind: 'starter',
      cost: 400,
      stats: { hpRegenPct: 50, manaRegenPct: 25 },
      groups: ['Starter'],
      effects: [
        {
          slot: 'pass',
          name: 'Support Quest',
          unique: true,
          active: false,
          kinds: [],
          magnitudes: {},
          conditions: {},
          valued: false,
          unread: [{ token: '3', family: 'N wards', kind: 'amount' }],
        },
      ],
    },
    '3190': {
      name: 'Locket of the Iron Solari',
      kind: 'legendary',
      cost: 2200,
      stats: { abilityHaste: 10, armor: 30, hp: 200, mr: 30 },
      groups: [],
      effects: [
        {
          slot: 'act',
          name: 'Devotion',
          unique: true,
          active: true,
          kinds: ['allyProtect', 'selfShield'],
          magnitudes: {
            allyShield: { min: 290, max: 360, by: 'targetLevel' },
            selfShield: { min: 290, max: 360, by: 'level' },
          },
          conditions: { ...ally, area: true },
          cooldown: 90,
          valued: true,
          unread: [],
        },
      ],
    },
    '3107': {
      name: 'Redemption',
      kind: 'legendary',
      cost: 2300,
      stats: { ap: 30, abilityHaste: 15, healShieldPower: 10, manaRegenPct: 100 },
      groups: [],
      effects: [
        {
          slot: 'act',
          name: 'Intervention',
          unique: true,
          active: true,
          kinds: ['allyProtect', 'bonusDamage'],
          magnitudes: {
            allyHeal: { min: 150, max: 350, by: 'targetLevel' },
            damage: {
              flat: noDamage,
              apRatio: 0,
              adRatio: 0,
              targetMaxHealthRatio: 0.1,
              healthRatio: 0,
            },
          },
          conditions: { ...ally, area: true },
          cooldown: 90,
          valued: true,
          unread: [],
        },
      ],
    },
    '3504': {
      name: 'Ardent Censer',
      kind: 'legendary',
      cost: 2200,
      stats: { ap: 45, healShieldPower: 10, manaRegenPct: 125, moveSpeedPct: 4 },
      groups: [],
      effects: [
        {
          slot: 'pass',
          name: 'Sanctify',
          unique: true,
          active: false,
          kinds: ['allyBuff', 'bonusDamage', 'stats'],
          magnitudes: {
            damage: {
              flat: { min: 20, max: 20, by: 'none' },
              apRatio: 0,
              adRatio: 0,
              targetMaxHealthRatio: 0,
              healthRatio: 0,
            },
            buffs: [
              {
                stats: { attackSpeed: { min: 25, max: 25, by: 'none' } },
                seconds: 6,
                to: 'selfAndAllies',
              },
            ],
          },
          conditions: ally,
          valued: true,
          unread: [],
        },
      ],
    },
    '6617': {
      name: 'Moonstone Renewer',
      kind: 'legendary',
      cost: 2200,
      stats: { abilityHaste: 20, ap: 25, hp: 200, manaRegenPct: 125 },
      groups: [],
      effects: [
        {
          slot: 'pass',
          name: 'Starlit Grace',
          unique: true,
          active: false,
          kinds: ['allyProtect'],
          magnitudes: {},
          conditions: ally,
          valued: false,
          unread: [
            { token: '30%', family: 'N% of the heal', kind: 'amount' },
            { token: '35%', family: "N% of the shield's initial strength", kind: 'amount' },
            { token: '30%', family: 'N% of the heal', kind: 'amount' },
            { token: '35%', family: 'N% of the shield', kind: 'amount' },
          ],
        },
      ],
    },
    '3158': {
      name: 'Ionian Boots of Lucidity',
      kind: 'boots',
      cost: 900,
      stats: { abilityHaste: 10, moveSpeedFlat: 45 },
      groups: [],
      effects: [],
    },
  },
};

/** A small valid `roles/SUPPORT/item-priors.json`: purchase counts, not win rates. */
export const PRIORS: ItemPriorsExport = {
  schemaVersion: 1,
  patch: '16.22',
  myRole: 'SUPPORT',
  patches: ['16.22'],
  slots: {
    '1': {
      role: { '3190': 40, '3107': 30, '6617': 20, '3504': 10 },
      classes: { enchanter: { '6617': 30, '3107': 20, '3504': 10 } },
      champions: { '40': { '6617': 12, '3107': 6, '3504': 2 } },
      contexts: { 'profile:AD': { role: { '3190': 30, '3107': 10 }, classes: {} } },
      players: 60,
      classPlayers: { enchanter: 25 },
      championPlayers: { '40': 8 },
    },
  },
};

function profile(
  cls: ChampionProfile['class'],
  damage: ChampionProfile['damage'],
  attackRange: number,
): ChampionProfile {
  return {
    class: cls,
    damage,
    hp: { base: 600, perLevel: 100 },
    armor: { base: 28, perLevel: 4.5 },
    mr: { base: 30, perLevel: 1.3 },
    ad: { base: 55, perLevel: 0 },
    resource: 'mana',
    mana: { base: 300, perLevel: 45 },
    attackRange,
    attackSpeed: 0.625,
  };
}

/** `champion-profiles.json` for the `CHAMPIONS` (classes and damage as in 16.24). */
export const PROFILES: ChampionProfiles = {
  '40': profile('enchanter', 'AP', 550),
  '222': profile('marksman', 'AD', 525),
  '412': profile('tank', 'MIXED', 450),
  '51': profile('marksman', 'AD', 650),
  '62': profile('fighter', 'AD', 175),
};
