/**
 * Builds `item-shop.json` from the wiki's `Module:ItemData/data` (D-177).
 *
 * Availability comes from the wiki's per-item game-mode flag, not from
 * purchases, so an item nobody has bought yet is listed, and a removed one
 * leaves with the next import. Cost and purchasability come from Data Dragon.
 */

import {
  itemShopSchema,
  type ItemShop,
  type ItemShopEntry,
  type ItemsMap,
  type ItemStatKey,
  type ItemTrait,
} from '@draftorb/shared';

import { parseLuaModule, type LuaTable, type LuaValue } from './lua-table';

export const WIKI_ITEM_MODULE_URL =
  'https://wiki.leagueoflegends.com/en-us/Module:ItemData/data?action=raw';
export const WIKI_LICENSE = 'CC BY-SA 3.0, League of Legends Wiki';

/** Below this many finished items the page is considered broken. */
export const MIN_SHOP_ITEMS = 80;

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
  mana: 'mana',
  msflat: 'moveSpeedFlat',
  ms: 'moveSpeedPct',
  hsp: 'healShieldPower',
  lifesteal: 'lifeSteal',
  omnivamp: 'omnivamp',
  tenacity: 'tenacity',
};

const TRAIT_PATTERNS: readonly (readonly [ItemTrait, RegExp])[] = [
  ['antiHeal', /grievous wounds/i],
  ['antiShield', /(reduc\w+|less) [^.]{0,40}shield/i],
  ['armorShred', /armor reduction/i],
  ['magicShred', /magic resistance reduction|increased magic damage[^.]{0,40}post-mitigation/i],
  ['damageAmp', /increased [^.]{0,30}damage/i],
  ['allySupport', /\b(ally|allies|allied)\b/i],
  ['damageReduction', /reduc\w+ [^.]{0,60}damage|damage reduction/i],
  ['spellShield', /spell shield/i],
  ['selfShield', /(grants?|gain) [^.]{0,30}shield/i],
];

/** Reads the few magnitudes the model can compute with; absent when not found. */
export function parseEffects(texts: readonly string[]): ItemShopEntry['effects'] {
  const text = texts.join(' ').replace(/\s+/g, ' ');
  const effects: NonNullable<ItemShopEntry['effects']> = {};
  const fraction = (m: RegExpExecArray | null): number | undefined =>
    m?.[1] === undefined ? undefined : Number(m[1]) / 100;
  const taken = (school: string) =>
    fraction(
      new RegExp(
        `(?:receive|take)[^.]{0,30}?(\\d+(?:\\.\\d+)?)% increased ${school} damage`,
        'i',
      ).exec(text),
    );
  const shred = (stat: string) => {
    if (!new RegExp(`${stat} reduction`, 'i').test(text)) return undefined;
    return (
      fraction(new RegExp(`${stat} reduction[^.]{0,20}?up to (\\d+)%`, 'i').exec(text)) ??
      fraction(new RegExp(`(\\d+(?:\\.\\d+)?)% ${stat} reduction`, 'i').exec(text))
    );
  };
  const magic = taken('magic');
  const physical = taken('physical');
  const armor = shred('armor');
  const mr = shred('magic resistance');
  if (magic !== undefined) effects.enemyMagicTaken = magic;
  if (physical !== undefined) effects.enemyPhysicalTaken = physical;
  if (armor !== undefined) effects.armorShred = armor;
  if (mr !== undefined) effects.magicShred = mr;
  const life =
    /below \d+%[^.]*?gain (\d+)[^.]*?bonus health[^.]*?heal\D{0,10}?(\d+) (?:to|–|-) (\d+)/i.exec(
      text,
    );
  if (life !== null) {
    const ratio = (stat: string) =>
      fraction(new RegExp(`(\\d+(?:\\.\\d+)?)% bonus ${stat}`, 'i').exec(text)) ?? 0;
    effects.lifeline = {
      health: Number(life[1]),
      healMin: Number(life[2]),
      healMax: Number(life[3]),
      armorRatio: ratio('armor'),
      mrRatio: ratio('magic resistance'),
    };
  }
  return Object.keys(effects).length === 0 ? undefined : effects;
}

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

/** Wiki markup to words: `{{tip|Heal|Healing}}` reads "Healing". */
function plainText(markup: string): string {
  let text = markup;
  for (let pass = 0; pass < 6; pass += 1) {
    text = text.replace(/\{\{([^{}]*)\}\}/g, (_, inner: string) => {
      const parts = inner.split('|');
      return ` ${parts.slice(1).join(' ') || (parts[0] ?? '')} `;
    });
  }
  return text.replace(/\[\[([^\]|]*\|)?/g, '').replace(/\]\]|'{2,}/g, '');
}

function effectTexts(all: LuaTable, name: string): string[] {
  const effects = table(read(all, name, ['effects']));
  if (effects === undefined) return [];
  return Object.keys(effects).flatMap((slot) => {
    const effect = read(all, name, ['effects', slot]);
    if (typeof effect === 'string') return [plainText(effect)];
    const description = table(effect)?.['description'];
    return typeof description === 'string' ? [plainText(description)] : [];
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

export function buildItemShop(
  luaSource: string,
  items: ItemsMap,
  patch: string,
  minItems = MIN_SHOP_ITEMS,
): ItemShop {
  const all = parseLuaModule(luaSource);
  const shop: Record<string, ItemShopEntry> = {};
  let finished = 0;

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

    const stats: Partial<Record<ItemStatKey, number>> = {};
    for (const key of Object.keys(table(raw['stats']) ?? {})) {
      const stat = STAT_NAMES[key];
      const value = read(all, name, ['stats', key]);
      if (stat !== undefined && typeof value === 'number') stats[stat] = value;
    }
    const texts = effectTexts(all, name);
    const traits = TRAIT_PATTERNS.filter(([, re]) => texts.some((t) => re.test(t))).map(
      ([trait]) => trait,
    );
    const effects = parseEffects(texts);
    const groups = Object.entries(raw)
      .filter(([key, value]) => /^itemlimit\d*$/.test(key) && typeof value === 'string')
      .map(([, value]) => String(value));

    shop[String(id)] = {
      name,
      kind,
      cost: catalog.goldTotal,
      stats,
      groups,
      traits,
      ...(effects !== undefined ? { effects } : {}),
      unmodeled: texts.length > 0 && traits.length === 0 && effects === undefined,
    };
    if (kind !== 'component') finished += 1;
  }

  if (finished < minItems) {
    throw new Error(
      `Wiki item module yields only ${String(finished)} Summoner's Rift items (expected at least ${String(minItems)})`,
    );
  }
  return itemShopSchema.parse({
    patch,
    source: { url: WIKI_ITEM_MODULE_URL, license: WIKI_LICENSE },
    items: shop,
  });
}

export async function fetchItemShop(
  items: ItemsMap,
  patch: string,
  fetchFn: typeof fetch = fetch,
): Promise<ItemShop> {
  const res = await fetchFn(WIKI_ITEM_MODULE_URL, {
    headers: { 'User-Agent': 'DraftOrb/1.0 (https://github.com/kiritoc/draftorb)' },
  });
  if (!res.ok) throw new Error(`Failed to fetch the wiki item module: HTTP ${String(res.status)}`);
  return buildItemShop(await res.text(), items, patch);
}
