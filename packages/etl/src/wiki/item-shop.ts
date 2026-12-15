/**
 * Builds `item-shop.json` from the wiki's `Module:ItemData/data` (D-177).
 *
 * Availability comes from the wiki's per-item game-mode flag, not from
 * purchases, so an item nobody has bought yet is listed, and a removed one
 * leaves with the next import. Cost and purchasability come from Data Dragon.
 * Each effect slot becomes a structured record (see `item-effects.ts`).
 */

import {
  ITEM_SHOP_SCHEMA_VERSION,
  itemShopSchema,
  type ItemShop,
  type ItemShopEntry,
  type ItemsMap,
  type ItemStatKey,
} from '@draftorb/shared';

import {
  auditItemEffects,
  parseItemEffects,
  type AuditedEffect,
  type RawEffect,
} from './item-effects';
import { obtainedByQuest } from './item-requirements';
import { parseLuaModule, type LuaTable, type LuaValue } from './lua-table';
import { renderMarkup } from './wiki-markup';

export const WIKI_ITEM_MODULE_URL =
  'https://wiki.leagueoflegends.com/en-us/Module:ItemData/data?action=raw';
export const WIKI_LICENSE = 'CC BY-SA 3.0, League of Legends Wiki';

/** Below this many finished items the page is considered broken. */
export const MIN_SHOP_ITEMS = 80;

/**
 * Wiki stat keys. `hp5`/`mp5` are percents of base regeneration (the Data
 * Dragon tooltip of an `hp5 = 100` item reads "100% Base Health Regen");
 * `hp5flat` is flat health per 5 seconds. `gp10` (gold) and `spec` (free
 * text) have no model stat.
 */
const STAT_NAMES: Readonly<Record<string, ItemStatKey>> = {
  ad: 'ad',
  ap: 'ap',
  hp: 'hp',
  armor: 'armor',
  mr: 'mr',
  ah: 'abilityHaste',
  lethality: 'lethality',
  armpen: 'armorPenPct',
  mpenflat: 'magicPenFlat',
  mpen: 'magicPenPct',
  as: 'attackSpeed',
  crit: 'crit',
  critdamage: 'critDamage',
  mana: 'mana',
  msflat: 'moveSpeedFlat',
  ms: 'moveSpeedPct',
  hsp: 'healShieldPower',
  lifesteal: 'lifeSteal',
  omnivamp: 'omnivamp',
  tenacity: 'tenacity',
  hp5: 'hpRegenPct',
  mp5: 'manaRegenPct',
  hp5flat: 'hpRegenFlat',
};

function table(value: LuaValue | undefined): LuaTable | undefined {
  return typeof value === 'object' && value !== null ? value : undefined;
}

/** Follows `"=>Other item"` redirects along the same key path. */
function read(all: LuaTable, name: string, path: readonly string[], depth = 0): LuaValue {
  let value: LuaValue | undefined = all[name];
  for (const key of path) value = table(value)?.[key];
  if (typeof value === 'string' && value.startsWith('=>') && depth < 4) {
    return read(all, value.slice(2), path, depth + 1);
  }
  return value ?? null;
}

/** A stat value for both holder types; a string may carry `{{rd|melee|ranged}}`. */
function statValue(value: LuaValue): { melee: number; ranged: number } | undefined {
  if (typeof value === 'number') return { melee: value, ranged: value };
  if (typeof value !== 'string') return undefined;
  const number = (holder: 'melee' | 'ranged'): number | undefined => {
    const match = /^(-?\d+(?:\.\d+)?)%?$/.exec(renderMarkup(value, holder).text);
    return match === null ? undefined : Number(match[1]);
  };
  const melee = number('melee');
  const ranged = number('ranged');
  return melee === undefined || ranged === undefined ? undefined : { melee, ranged };
}

function readStats(all: LuaTable, name: string): Pick<ItemShopEntry, 'stats' | 'rangedStats'> {
  const stats: ItemShopEntry['stats'] = {};
  const rangedStats: ItemShopEntry['stats'] = {};
  for (const key of Object.keys(table(read(all, name, ['stats'])) ?? {})) {
    const stat = STAT_NAMES[key];
    const value = statValue(read(all, name, ['stats', key]));
    if (stat === undefined || value === undefined) continue;
    stats[stat] = value.melee;
    if (value.ranged !== value.melee) rangedStats[stat] = value.ranged;
  }
  return Object.keys(rangedStats).length > 0 ? { stats, rangedStats } : { stats };
}

function rawEffects(all: LuaTable, name: string): RawEffect[] {
  const effects = table(read(all, name, ['effects']));
  if (effects === undefined) return [];
  return Object.keys(effects).flatMap((slot): RawEffect[] => {
    const effect = read(all, name, ['effects', slot]);
    if (typeof effect === 'string') return [{ slot, unique: false, markup: effect }];
    // The slot itself may be a redirect, then each field may be one too.
    const field = (key: string): LuaValue => {
      const value = table(effect)?.[key];
      return typeof value === 'string' && value.startsWith('=>')
        ? read(all, value.slice(2), ['effects', slot, key])
        : (value ?? null);
    };
    const description = field('description');
    if (typeof description !== 'string') return [];
    const description2 = field('description2');
    const effectName = field('name');
    const cd = field('cd');
    return [
      {
        slot,
        ...(typeof effectName === 'string' ? { name: effectName } : {}),
        unique: field('unique') === true,
        markup: typeof description2 === 'string' ? `${description} ${description2}` : description,
        ...(typeof cd === 'string' || typeof cd === 'number' ? { cd } : {}),
      },
    ];
  });
}

function kindOf(type: LuaTable): ItemShopEntry['kind'] | undefined {
  const types = new Set(Object.values(type));
  if (
    ['Turret', 'Minion', 'Distributed', 'Trinket', 'Consumable', 'Potion'].some((t) => types.has(t))
  ) {
    return undefined;
  }
  if (types.has('Boots')) return 'boots';
  if (types.has('Starter')) return 'starter';
  if (types.has('Legendary')) return 'legendary';
  return 'component';
}

interface ShopCandidate {
  readonly id: number;
  readonly entry: Omit<ItemShopEntry, 'effects'>;
  readonly raw: RawEffect[];
}

/** The ranked Summoner's Rift shop items of the module, before effect parsing. */
function shopCandidates(all: LuaTable, items: ItemsMap): ShopCandidate[] {
  const out: ShopCandidate[] = [];
  for (const name of Object.keys(all)) {
    const raw = table(all[name]);
    if (raw === undefined) continue;
    if (table(raw['modes'])?.['classic sr 5v5'] !== true) continue;
    if (raw['champion'] !== undefined) continue;
    const id = raw['id'];
    const type = table(read(all, name, ['type']));
    if (typeof id !== 'number' || type === undefined) continue;
    const catalog = items[String(id)];
    const kind = kindOf(type);
    if (catalog === undefined || !catalog.purchasable || kind === undefined) continue;
    // Free upgrades of the support quest item are not a purchase choice.
    if (kind === 'legendary' && raw['itemlimit'] === 'Starter') continue;

    const groups = Object.entries(raw)
      .filter(([key, value]) => /^itemlimit\d*$/.test(key) && typeof value === 'string')
      .map(([, value]) => String(value));

    const req = read(all, name, ['req']);
    const quest = obtainedByQuest(typeof req === 'string' ? req : undefined);
    out.push({
      id,
      entry: {
        name,
        kind,
        cost: catalog.goldTotal,
        ...readStats(all, name),
        groups,
        ...(quest ? { purchasable: false as const } : {}),
      },
      raw: rawEffects(all, name),
    });
  }
  return out;
}

export function buildItemShop(
  luaSource: string,
  items: ItemsMap,
  patch: string,
  minItems = MIN_SHOP_ITEMS,
): ItemShop {
  const shop: Record<string, ItemShopEntry> = {};
  let finished = 0;
  for (const { id, entry, raw } of shopCandidates(parseLuaModule(luaSource), items)) {
    shop[String(id)] = { ...entry, effects: parseItemEffects(raw) };
    if (entry.kind !== 'component') finished += 1;
  }

  if (finished < minItems) {
    throw new Error(
      `Wiki item module yields only ${String(finished)} Summoner's Rift items (expected at least ${String(minItems)})`,
    );
  }
  return itemShopSchema.parse({
    schemaVersion: ITEM_SHOP_SCHEMA_VERSION,
    patch,
    source: { url: WIKI_ITEM_MODULE_URL, license: WIKI_LICENSE },
    items: shop,
  });
}

export interface AuditedShopItem {
  readonly id: number;
  readonly name: string;
  readonly kind: ItemShopEntry['kind'];
  readonly effects: readonly AuditedEffect[];
}

/** The shop's items with the ledger of every effect (measurement only, D-177). */
export function auditItemShop(luaSource: string, items: ItemsMap): AuditedShopItem[] {
  return shopCandidates(parseLuaModule(luaSource), items).map(({ id, entry, raw }) => ({
    id,
    name: entry.name,
    kind: entry.kind,
    effects: auditItemEffects(raw),
  }));
}

/** The raw Lua source of `Module:ItemData/data`. */
export async function fetchWikiItemModule(fetchFn: typeof fetch = fetch): Promise<string> {
  const res = await fetchFn(WIKI_ITEM_MODULE_URL, {
    headers: { 'User-Agent': 'DraftOrb/1.0 (https://github.com/kiritoc/draftorb)' },
  });
  if (!res.ok) throw new Error(`Failed to fetch the wiki item module: HTTP ${String(res.status)}`);
  return res.text();
}
