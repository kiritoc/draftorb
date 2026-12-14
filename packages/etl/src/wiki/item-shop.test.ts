import { describe, expect, it } from 'vitest';
import type { ItemsMap } from '@draftorb/shared';

import { buildItemShop, parseEffects } from './item-shop';
import { parseLuaModule } from './lua-table';

/** Abridged entries in the module's real shape, redirects and quirks included. */
const LUA = `
-- If you are looking for removed items, go elsewhere
-- <pre>
return {
    ["Plated Steelcaps"] = {
        ["id"] = 3047, ["type"] = {"Boots"},
        ["modes"] = { ["classic sr 5v5"] = true },
        ["stats"] = { ["armor"] = 25, ["msflat"] = 45 },
        ["effects"] = { ["pass"] = { ["description"] = "Reduces damage from {{tip|basic attack}}s by 10%." } },
    },
    ["Brand New Item"] = {
    	["id"]                  = 9001,
        ["type"]                = {"Legendary"},
        ["itemlimit"]           = "Blight",
        ["modes"] = { ["classic sr 5v5"]  = true, ["aram"] = false },
        ["stats"] = { ["ap"] = 80, ["mpen"] = 30, ["ah"] = 15, ["omnivamp"] = 2.5 },
        ["effects"] = { ["pass"] = { ["description"] = "An effect nobody has described yet." } },
    },
    ["Copy Boots"] = {
        ["id"] = 3174, ["type"] = "=>Plated Steelcaps",
        ["modes"] = { ["classic sr 5v5"] = true },
        ["stats"] = { ["armor"] = "=>Plated Steelcaps" },
        ["effects"] = { ["pass"] = "=>Plated Steelcaps" },
    },
    ["Arena Only"] = {
        ["id"] = 223039, ["type"] = {"Legendary"},
        ["modes"] = { ["classic sr 5v5"] = false, ["ar"] = true },
    },
    ["Turret Armor"] = {
        ["id"] = 1506, ["type"] = {"Turret"},
        ["modes"] = { ["classic sr 5v5"] = true },
    },
}
`;

const item = (id: number, goldTotal = 3000): ItemsMap[string] => ({
  id,
  name: String(id),
  icon: 'x.png',
  goldTotal,
  purchasable: true,
  tags: [],
  from: [],
  into: [],
  stats: {},
});
const ITEMS: ItemsMap = Object.fromEntries(
  [3047, 9001, 3174, 223039, 1506].map((id) => [String(id), item(id)]),
);

describe('buildItemShop', () => {
  const shop = buildItemShop(LUA, ITEMS, '16.24', 1);

  it('lists ranked-shop items only, never-bought ones included', () => {
    expect(Object.keys(shop.items).sort()).toEqual(['3047', '3174', '9001']);
  });

  it('reads stats and groups, and flags an effect it cannot value', () => {
    expect(shop.items['9001']).toMatchObject({
      kind: 'legendary',
      stats: { ap: 80, magicPenPct: 30, abilityHaste: 15, omnivamp: 2.5 },
      groups: ['Blight'],
      unmodeled: true,
    });
  });

  it('follows redirects to the base item', () => {
    expect(shop.items['3174']).toMatchObject({
      kind: 'boots',
      stats: { armor: 25 },
      traits: ['damageReduction'],
    });
  });

  it('refuses a page that yields too few items', () => {
    expect(() => buildItemShop(LUA, ITEMS, '16.24')).toThrow(/only 3/);
  });
});

describe('parseLuaModule', () => {
  it('parses literals only, never code', () => {
    expect(() => parseLuaModule('return { ["a"] = os.exit() }')).toThrow();
    expect(() => parseLuaModule('<html></html>')).toThrow(/No `return/);
  });
});

describe('parseEffects', () => {
  it('reads an aura that makes enemies take more damage', () => {
    // Abyssal Mask's text once the wiki templates are removed.
    const text =
      'Enemy champions within 700 units of you become cursed, causing them to receive 12% increased magic damage magic damage post-mitigation from all sources.';
    expect(parseEffects([text])).toEqual({ enemyMagicTaken: 0.12 });
  });

  it('keeps the full stack value of a resistance reduction', () => {
    const text = 'Each stack inflicts 6% armor reduction, up to 30% armor at 5 stacks.';
    expect(parseEffects([text])).toEqual({ armorShred: 0.3 });
  });

  it('reads an emergency heal that grows with bonus resistances', () => {
    const text =
      'If you would take damage that would reduce you below 30% of your maximum health, gain 200 bonus health for 5 seconds, then heal 200 to 400 (+ 175% bonus armor) (+ 175% bonus magic resistance) over the duration.';
    expect(parseEffects([text])).toEqual({
      lifeline: { health: 200, healMin: 200, healMax: 400, armorRatio: 1.75, mrRatio: 1.75 },
    });
  });
});
