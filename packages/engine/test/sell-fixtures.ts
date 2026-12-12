/**
 * Fixture game states for sell advice (BL-046, D-175). Item ids and classes
 * follow Data Dragon 16.22 (`data/item-classes.generated.json`); stats, tags
 * and counts are synthetic. Champion ids 101-105 have damage-type tags only.
 */

import type {
  ChampionTagsMap,
  GameState,
  Item,
  ItemBuildContext,
  ItemBuildExport,
  ItemClassName,
  ItemClassesExport,
  ItemsMap,
} from '@draftorb/shared';

export const ME = 40;

export const ID = {
  doransShield: 1054,
  ruby: 1028,
  atlas: 3865,
  bounty: 3867,
  reward: 3869,
  jungleSeed: 1101,
  boots: 1001,
  steelcaps: 3047,
  controlWard: 2055,
  trinket: 3340,
  locket: 3190,
  redemption: 3107,
  ardent: 3504,
  mrItem: 3222,
  armorItem: 3110,
} as const;

function item(
  id: number,
  stats: Record<string, number> = {},
  extra: Partial<Pick<Item, 'tags' | 'from'>> = {},
): Item {
  return {
    id,
    name: `Item ${id}`,
    icon: `${id}.png`,
    goldTotal: 1000,
    purchasable: true,
    tags: [],
    from: [],
    into: [],
    stats,
    ...extra,
  };
}

const CATALOG: readonly (readonly [ItemClassName, Item])[] = [
  ['starter', item(ID.doransShield)],
  ['component', item(ID.ruby)],
  ['quest_line', item(ID.atlas, {}, { tags: ['GoldPer'] })],
  ['quest_line', item(ID.bounty)],
  ['quest_reward', item(ID.reward, {}, { from: [ID.bounty] })],
  ['jungle_path', item(ID.jungleSeed)],
  ['boots', item(ID.boots)],
  ['boots', item(ID.steelcaps, { FlatArmorMod: 25 }, { from: [ID.boots] })],
  ['consumable', item(ID.controlWard)],
  ['consumable', item(ID.trinket)],
  ['completed', item(ID.locket, { FlatArmorMod: 25, FlatSpellBlockMod: 25 })],
  ['completed', item(ID.redemption, { FlatHPPoolMod: 200 })],
  ['completed', item(ID.ardent, { FlatMagicDamageMod: 45 })],
  ['completed', item(ID.mrItem, { FlatSpellBlockMod: 50 })],
  ['completed', item(ID.armorItem, { FlatArmorMod: 75 })],
];

export const ITEMS: ItemsMap = Object.fromEntries(CATALOG.map(([, i]) => [String(i.id), i]));

export const CLASSES: ItemClassesExport = {
  patch: '16.22',
  items: Object.fromEntries(CATALOG.map(([cls, i]) => [String(i.id), { cls }])),
};

function tag(championId: number, damageType: 'AD' | 'AP') {
  return {
    championId,
    damageType,
    archetype: 'fighter',
    hardEngage: false,
    peel: false,
    poke: false,
    waveclear: false,
    scaling: { early: false, mid: true, late: false },
    range: 'MELEE' as const,
    ccCount: 0,
  };
}

/** 101-104 deal AD, 105 deals AP. */
export const TAGS: ChampionTagsMap = {
  '101': tag(101, 'AD'),
  '102': tag(102, 'AD'),
  '103': tag(103, 'AD'),
  '104': tag(104, 'AD'),
  '105': tag(105, 'AP'),
};

function player(championId: number, items: number[] = [], kills = 0) {
  return { championId, kills, deaths: 0, assists: 0, items };
}

/** A 20:00 state holding `items`; `enemies` default to four AD champions. */
export function stateWith(items: readonly number[], enemies = [101, 102, 103, 104]): GameState {
  return {
    time: 1200,
    me: player(ME, [...items]),
    allies: [],
    enemies: enemies.map((id) => player(id)),
  };
}

export const STATES = {
  /** Room left: nothing to sell yet. */
  roomLeft: stateWith([ID.atlas, ID.doransShield, ID.locket]),
  /** Full SUPPORT inventory with quest items, boots, a starter and a component. */
  fullSupport: stateWith([
    ID.reward,
    ID.steelcaps,
    ID.doransShield,
    ID.ruby,
    ID.mrItem,
    ID.redemption,
    ID.trinket,
    ID.controlWard,
  ]),
  /** Five slots of completed items against a mostly AD team. */
  completedOnly: stateWith([ID.atlas, ID.locket, ID.redemption, ID.ardent, ID.mrItem]),
} as const;

/** `[itemId, wins, games]` rows of one slot-`slotIdx` context. */
export function context(
  slotIdx: number,
  profileKey: ItemBuildContext['profileKey'],
  rows: readonly (readonly [number, number, number])[],
): ItemBuildContext {
  const total = rows.reduce((sum, [, , games]) => sum + games, 0);
  return {
    slotIdx,
    timeBucket: '14-25',
    stateBucket: 'even',
    profileKey,
    items: rows.map(([itemId, winsW, gamesW]) => ({
      itemId,
      winsW,
      gamesW,
      gamesW2: gamesW,
      winrate: winsW / gamesW,
      pickShare: gamesW / total,
    })),
  };
}

export function buildOf(contexts: ItemBuildContext[]): ItemBuildExport {
  return { championId: ME, myRole: 'SUPPORT', contexts };
}
