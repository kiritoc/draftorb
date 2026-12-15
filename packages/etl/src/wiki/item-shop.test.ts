import { describe, expect, it } from 'vitest';
import { itemShopSchema, type ItemsMap } from '@draftorb/shared';

import { auditItemShop, buildItemShop } from './item-shop';
import { parseLevelTable } from './level-table';
import { parseLuaModule } from './lua-table';
import { renderMarkup } from './wiki-markup';

/**
 * Entries copied verbatim from the League of Legends Wiki `Module:ItemData/data`
 * (patch 16.24, CC BY-SA 3.0), followed by small synthetic entries for the
 * filters, redirects and a melee/ranged stat.
 */
const REAL = String.raw`
    ["Abyssal Mask"] = {
        ["id"]                  = 8020,
        ["tier"]                = 3,
        ["type"]                = {"Legendary"},
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = true,
            ["nb"]              = true,
            ["ar"]              = true,
        },
        ["menu"] = {
            ["tank"]            = true,
            ["support"]         = true,
        },
        ["stats"] = {
            ["ah"]              = 15,
            ["hp"]              = 350,
            ["mr"]              = 45,
        },
        ["effects"] = {
            ["pass"] = {
                ["name"]        = "Unmake",
                ["unique"]      = true,
                ["description"] = "Enemy champions within {{tt|700 units|center to edge}} of you become cursed, causing them to receive {{as|12% increased magic damage|magic damage}} post-mitigation from all sources.",
            },
        },
        ["recipe"]              = {"Kindlegem", "Negatron Cloak"},
        ["buy"]                 = 2650,
    },
    ["Banshee's Veil"] = {
        ["id"]                  = 3102,
        ["nickname"]            = {"bv", "spellshield", "spell shield"},
        ["tier"]                = 3,
        ["type"]                = {"Legendary"},
        ["itemlimit"]           = "Annul",
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = true,
            ["nb"]              = true,
            ["ar"]              = true,
        },
        ["menu"] = {
            ["mage"]            = true,
        },
        ["stats"] = {
            ["ap"]              = 105,
            ["mr"]              = 40,
        },
        ["effects"] = {
            ["pass"] = {
                ["name"]        = "Annul",
                ["unique"]      = true,
                ["description"] = "Grants a {{tip|spell shield}} that blocks the next hostile ability (40 second cooldown, timer restarts upon taking damage from champions).",
            },
        },
        ["recipe"]              = {"Needlessly Large Rod", "Verdant Barrier"},
        ["buy"]                 = 3000,
    },
    ["Hullbreaker"] = {
        ["id"]                  = 3181,
        ["nickname"]            = {"ahoy", "hull", "pirate", "yarrr"},
        ["tags"]                = {"HasOnHit", "OnHitAppliesLifeSteal"},
        ["tier"]                = 3,
        ["type"]                = {"Legendary"},
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = true,
            ["nb"]              = true,
            ["ar"]              = true,
        },
        ["menu"] = {
            ["fighter"]         = true,
        },
        ["stats"] = {
            ["ad"]              = 40,
            ["hp"]              = 500,
            ["ms"]              = 4,
        },
		["effects"] = {
            ["pass"] = {   
                ["name"]        = "Skipper",
                ["unique"]      = true,
                ["description"] = "Basic attacks [[on-hit]] against any enemy grant a stack for 10 seconds, stacking up to 5 times. At '''maximum''' stacks, or 4 stacks, your next basic attack [[on-hit]] against a champion, epic monster, or structure consumes all stacks to deal {{as|{{rd|120%|{{ap|120*0.7}}%}} '''base''' AD|ad}} {{as|(+ {{rd|5%|{{ap|5*0.7}}%}} '''maximum''' health)}} {{as|'''bonus''' physical damage}}, increased to {{as|{{rd|300%|{{ap|300*0.7}}%}} '''base''' AD|ad}} {{as|(+ {{rd|10%|{{ap|10*0.7}}%}} '''maximum''' health)}} against structures."			
            },
            ["pass2"] = {   
                ["name"]        = "Boarding Party",
                ["unique"]      = true,
                ["description"] = "Allied {{ui|Blue Siege Minion|link=Siege minion|siege minions}} and {{ui|Blue Super Minion|link=Super minion|super minions}} within {{tip|er|icononly=true}} {{tt|1050|Estimated}} units gain {{rd|70 to 130 for 11|70*0.5 to 130*0.5 for 11|levels=1;9 to 18|pp=true}} {{as|'''bonus''' armor}} and {{as|'''bonus''' magic resistance}}, as well as 10% increased size."
            }
		},
        ["recipe"]              = {"Tunneler", "Winged Moonplate", "Pickaxe"},
        ["buy"]                 = 3000,
    },
    ["Immortal Shieldbow"] = {
        ["id"]                  = 6673,
        ["tier"]                = 3,
        ["type"]                = {"Legendary"},
        ["itemlimit"]           = "Lifeline",
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = true,
            ["nb"]              = true,
            ["ar"]              = true,
        },
        ["menu"] = {
            ["marksman"]        = true,
            ["health and reg"]  = true,
        },
        ["stats"] = {
            ["ad"]              = 55,
            ["crit"]            = 25,
        },
        ["effects"] = {
            ["pass"] = {
                ["name"]        = "Lifeline",
                ["unique"]      = true,
                ["description"] = "If you would take damage that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain a {{tip|shield}} that absorbs {{rd|400 to 700 for 11|400*0.8 to 700*0.8 for 11|levels=1;9 to 18|pp=true}} damage for 3 seconds.",
                ["cd"]          = "90",
            },
        },
        ["recipe"]              = {"Pickaxe", "Noonquiver"},
        ["buy"]                 = 3000,
    },
    ["Knight's Vow"] = {
        ["id"]                  = 3109,
        ["nickname"]            = {"kv"},
        ["tier"]                = 3,
        ["type"]                = {"Legendary"},
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = true,
            ["nb"]              = true,
            ["ar"]              = true,
        },
        ["menu"] = {
            ["tank"]            = true,
            ["support"]         = true,
        },
        ["stats"] = {
            ["ah"]              = 10,
            ["armor"]           = 40,
            ["hp"]              = 200,
            ["hp5"]             = 100,
        },
        ["effects"] = {
            ["act"] = {
                ["name"]        = "Pledge",
                ["unique"]      = true,
                ["description"] = "Designate the target allied champion as being ''Worthy'', forming a {{tip|tether}} between you and them. Champions can only be designated as ''Worthy'' by one '''Knight's Vow''' at a time. You cannot be designated as ''Worthy'' by an ally's '''Knight's Vow''' once you've formed a tether.",
                ["range"]       = "{{tip|cr|icononly=true}} 1250",
                ["cd"]          = "60",
            },
            ["pass"] = {
                ["name"]        = "Sacrifice",
                ["unique"]      = true,
                ["description"] = "While your ''Worthy'' ally is {{tt|tethered to you|1250 units, center to edge}} and you are above {{as|30% of your '''maximum''' health}}, redirect 14% of the {{tt|pre-mitigation|Damage calculated before the Worthy ally's modifiers}} {{as|physical|physical damage}} and {{as|magic|magic damage}} damage they take to you as the respective damage type. Additionally, you {{tip|heal}} for 12% of the {{tt|post-mitigation damage|Damage calculated after modifiers}} dealt by your ''Worthy'' ally to champions.",
            },
        },
        ["recipe"]              = {"Kindlegem", "Chain Vest", "Rejuvenation Bead"},
        ["buy"]                 = 2300,
    },
    ["Locket of the Iron Solari"] = {
        ["id"]                  = 3190,
        ["tier"]                = 3,
        ["type"]                = {"Legendary"},
        ["limit"]               = "''Devotion's'' shield strength is reduced by 75% if the target was affected by another ''Devotion'' in the last 20 seconds.",
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = true,
            ["nb"]              = true,
            ["ar"]              = true,
        },
        ["menu"] = {
        	["tank"]			= true,
            ["support"]         = true,
        },
        ["stats"] = {
            ["ah"]              = 10,
            ["armor"]           = 30,
            ["hp"]              = 200,
            ["mr"]              = 30,
        },
        ["effects"] = {
            ["act"] = {
                ["name"]        = "Devotion",
                ["unique"]      = true,
                ["description"] = "Grants you and allied champions within {{tip|cr|icononly=true}} 850 units a {{tip|shield}} for {{pp|290 to 360 for 11|1;9 to 18|type=target's level}} that decays over {{fd|2.5}} seconds.",
                ["cd"]          = "90",
            },
        },
        ["recipe"]              = {"Kindlegem", "Cloth Armor", "Null-Magic Mantle"},
        ["buy"]                 = 2200,
    },
    ["Morellonomicon"] = {
        ["id"]                  = 3165,
        ["nickname"]            = {"forbidden book", "grievous", "grievous wounds", "last shadow", "nmst"},
        ["tier"]                = 3,
        ["type"]                = {"Legendary"},
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = true,
            ["nb"]              = true,
            ["ar"]              = true,
        },
        ["menu"] = {
            ["mage"]            = true,
            ["support"]         = true,
        },
        ["stats"] = {
            ["ap"]              = 75,
            ["ah"]              = 15,
            ["hp"]              = 350,
        },
        ["effects"] = {
            ["pass"] = {
                ["name"]        = "Grievous Wounds",
                ["unique"]      = true,
                ["description"] = "Dealing {{as|magic damage}} to enemy champions inflicts them with {{tip|Grievous Wounds}} for 3 seconds.",
            },
        },
        ["recipe"]              = {"Oblivion Orb", "Blasting Wand", "Kindlegem"},
        ["buy"]                 = 2850,
    },
    ["Riftmaker"] = {
        ["id"]                  = 4633,
        ["nickname"]            = {"velkoz"},
        ["tier"]                = 3,
        ["type"]                = {"Legendary"},
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = true,
            ["nb"]              = true,
            ["ar"]              = true,
        },
        ["menu"] = {
            ["mage"]            = true,
            ["lifesteal vamp"]  = true,
        },
        ["stats"] = {
            ["ah"]              = 15,
            ["ap"]              = 70,
            ["hp"]              = 350,
        },
        ["effects"] = {
            ["pass"] = {   
                ["name"]        = "Void Corruption",
                ["unique"]      = true,
                ["description"] = "For each second [[combat status|in combat]] with champions, deal 2% increased damage, stacking up to 4 times for a total of 8% increased damage. At maximum stacks, gain {{as|{{rd|10%|6%}} omnivamp}}.",
            },
            ["pass2"] = {   
                ["name"]        = "Void Infusion",
                ["unique"]      = true,
                ["description"] = "Gain {{as|ability power}} equal to {{as|2% '''bonus''' health}}.",
            },
        },
        ["recipe"]              = {"Haunting Guise", "Fiendish Codex"},
        ["buy"]                 = 3100,
    },
    ["Warmog's Armor"] = {
        ["id"]                  = 3083,
        ["tier"]                = 3,
        ["type"]                = {"Legendary"},
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = true,
            ["nb"]              = true,
            ["ar"]              = false,
        },
        ["menu"] = {
            ["tank"]            = true,
        },
        ["stats"] = {
            ["hp"]              = 1000,
            ["hp5"]             = 100,
        },
        ["effects"] = {
            ["pass"] = {
                ["unique"]      = true,
                ["description"] = "Grants ''Warmog's Heart'' if you have at least {{as|2000 '''bonus''' health}}.",
            },
            ["pass2"] = {
                ["name"]        = "Warmog's Heart",
                ["unique"]      = true,
                ["description"] = "{{stil|Health regeneration|Regenerate}}{{ft|{{as|{{fd|1.5}}% '''maximum''' health}} every {{fd|0.5}} seconds|{{as|15% '''maximum''' health}} every 5 seconds}}if [[damage]] has not been taken in the last 8 seconds (3 seconds for damage from non-champions).",
            },
            ["pass3"] = {
                ["name"]        = "Warmog's Vitality",
                ["unique"]      = true,
                ["description"] = "Gain {{as|'''bonus''' health}} equal to {{as|12% '''bonus''' health '''from items'''}}.",
            },
        },
        ["recipe"]              = {"Giant's Belt", "Giant's Belt", "Crystalline Bracer"},
        ["buy"]                 = 3100,
    },
    ["Crimson Lucidity"] = {
        ["id"]                  = 3171,
        ["nickname"]            = {"boots"},
        ["tier"]                = 3,
        ["type"]                = {"Boots"},
        ["req"]                 = "Requires completion of the {{tip|Midlane Quest}} to obtain. Once the quest is completed, {{ii|Ionian Boots of Lucidity}} is upgraded into this item for free. If {{ii|Ionian Boots of Lucidity}} is in the inventory at the time of quest completion, it is automatically upgraded into these boots.",
        ["caption"]             = "\"A little hemomancy always clears the mind… —Ophelia\"",
        ["modes"] = {
            ["classic sr 5v5"]  = true,
            ["aram"]            = false,
            ["nb"]              = false,
            ["ar"]              = false,
        },
        ["stats"] = {
            ["ah"]              = 20,
            ["msflat"]          = 45,
        },
        ["effects"] = {
        	["pass"] = {
        		["name"]        = "Ionian Lucidity",
        		["unique"]      = true,
        		["description"] = "Gain 20 [[Haste#Summoner spell haste|summoner spell haste]].",
        	},
            ["pass2"] = {
                ["name"]        = "Noxian Haste",
                ["unique"]      = true,
                ["description"] = "{{tip|heal|Healing}}, {{tip|shield|shielding}} or buffing an ally, damaging abilities against champions, and using [[summoner spell]]s grants you {{as|{{rd|10%|8%}} '''bonus''' movement speed}} for 4 seconds. This can be triggered from the same {{tip|cast instance}} only once every 4 seconds.",
            },
        },
        ["recipe"]              = {"Ionian Boots of Lucidity"},
        ["buy"]                 = "=>Ionian Boots of Lucidity",
    },
`;

const SYNTHETIC = String.raw`
    ["Plated Steelcaps"] = {
        ["id"] = 3047, ["type"] = {"Boots"},
        ["modes"] = { ["classic sr 5v5"] = true },
        ["stats"] = { ["armor"] = 25, ["msflat"] = 45 },
        ["effects"] = { ["pass"] = { ["name"] = "Plating", ["unique"] = true, ["description"] = "Reduces all incoming {{tip|basic damage}} by 10%." } },
    },
    ["Copy Boots"] = {
        ["id"] = 3174, ["type"] = "=>Plated Steelcaps",
        ["modes"] = { ["classic sr 5v5"] = true },
        ["stats"] = { ["armor"] = "=>Plated Steelcaps" },
        ["effects"] = { ["pass"] = "=>Plated Steelcaps" },
    },
    ["Brand New Item"] = {
        ["id"] = 9001, ["type"] = {"Legendary"}, ["itemlimit"] = "Blight",
        ["modes"] = { ["classic sr 5v5"] = true, ["aram"] = false },
        ["stats"] = { ["ap"] = 80, ["mpen"] = 30, ["ah"] = 15, ["omnivamp"] = 2.5, ["gp10"] = 3 },
        ["effects"] = { ["pass"] = { ["description"] = "An effect nobody has described yet." } },
    },
    ["Ranged Stat Item"] = {
        ["id"] = 9002, ["type"] = {"Legendary"},
        ["modes"] = { ["classic sr 5v5"] = true },
        ["stats"] = { ["as"] = "{{rd|30|20}}", ["critdamage"] = 30, ["hp5flat"] = 4, ["mp5"] = 125 },
    },
    ["Quest Upgrade"] = {
        ["id"] = 9003, ["type"] = {"Legendary"}, ["itemlimit"] = "Starter",
        ["modes"] = { ["classic sr 5v5"] = true },
    },
    ["Arena Only"] = {
        ["id"] = 223039, ["type"] = {"Legendary"},
        ["modes"] = { ["classic sr 5v5"] = false, ["ar"] = true },
    },
    ["Turret Armor"] = {
        ["id"] = 1506, ["type"] = {"Turret"},
        ["modes"] = { ["classic sr 5v5"] = true },
    },
`;

const LUA = `-- <pre>\nreturn {\n${REAL}\n${SYNTHETIC}\n}\n`;

const IDS = [
  8020, 3102, 3181, 6673, 3109, 3190, 3165, 4633, 3083, 3171, 3047, 3174, 9001, 9002, 9003, 223039,
  1506,
];
const ITEMS: ItemsMap = Object.fromEntries(
  IDS.map((id) => [
    String(id),
    {
      id,
      name: String(id),
      icon: 'x.png',
      goldTotal: 3000,
      purchasable: true,
      tags: [],
      from: [],
      into: [],
      stats: {},
    },
  ]),
);

const shop = buildItemShop(LUA, ITEMS, '16.24', 1);
const effect = (id: number, slot: string) => {
  const found = shop.items[String(id)]?.effects.find((e) => e.slot === slot);
  if (found === undefined) throw new Error(`No effect ${slot} on ${String(id)}`);
  return found;
};

describe('buildItemShop', () => {
  it('lists ranked-shop items only and parses as schema version 3', () => {
    expect(Object.keys(shop.items).sort()).toEqual(
      [
        '3047',
        '3083',
        '3102',
        '3109',
        '3165',
        '3171',
        '3174',
        '3181',
        '3190',
        '4633',
        '6673',
        '8020',
        '9001',
        '9002',
      ].sort(),
    );
    expect(itemShopSchema.parse(shop).schemaVersion).toBe(3);
  });

  it('reads stats, groups, and leaves an effect without magnitude unvalued', () => {
    expect(shop.items['9001']).toMatchObject({
      kind: 'legendary',
      stats: { ap: 80, magicPenPct: 30, abilityHaste: 15, omnivamp: 2.5 },
      groups: ['Blight'],
      effects: [
        { slot: 'pass', unique: false, active: false, kinds: [], magnitudes: {}, valued: false },
      ],
    });
  });

  it('maps regeneration and critical damage keys, and a ranged stat value', () => {
    expect(shop.items['9002']).toMatchObject({
      stats: { attackSpeed: 30, critDamage: 30, hpRegenFlat: 4, manaRegenPct: 125 },
      rangedStats: { attackSpeed: 20 },
    });
  });

  // Crimson Lucidity's verbatim `req`: "Requires completion of the {{tip|Midlane
  // Quest}} to obtain." It stays in the shop (owned, it still counts), marked
  // as not purchasable (B-195).
  it('keeps a quest reward in the shop, marked as not purchasable', () => {
    expect(shop.items['3171']).toMatchObject({ kind: 'boots', purchasable: false });
    expect(shop.items['3171']?.effects.length).toBeGreaterThan(0);
    expect(shop.items['3047']?.purchasable).toBeUndefined();
  });

  it('follows redirects to the base item', () => {
    expect(shop.items['3174']).toMatchObject({ kind: 'boots', stats: { armor: 25 } });
    expect(effect(3174, 'pass').kinds).toEqual(['damageReduction']);
  });

  it('refuses a page that yields too few items', () => {
    expect(() => buildItemShop(LUA, ITEMS, '16.24')).toThrow(/only 14/);
  });

  it('audits the same items and effects, each effect with the ledger of its numbers', () => {
    const audit = auditItemShop(LUA, ITEMS);
    expect(audit.map((item) => String(item.id)).sort()).toEqual(Object.keys(shop.items).sort());
    for (const item of audit) {
      expect(item.effects.map((entry) => entry.effect)).toEqual(
        shop.items[String(item.id)]?.effects,
      );
      expect(item.kind).toBe(shop.items[String(item.id)]?.kind);
    }
    const lifeline = audit
      .find((item) => item.id === 3109)
      ?.effects.find((entry) => entry.effect.slot === 'pass');
    expect(lifeline?.ledger.tokens.length).toBeGreaterThan(0);
  });
});

describe("Warmog's Armor", () => {
  // pass:  "Grants ''Warmog's Heart'' if you have at least {{as|2000 '''bonus''' health}}."
  // pass2: "Regenerate ... {{as|15% '''maximum''' health}} every 5 seconds}}if [[damage]] has
  //         not been taken in the last 8 seconds"
  // pass3: "Gain bonus health equal to {{as|12% '''bonus''' health '''from items'''}}."
  it('keeps its base regeneration stat', () => {
    expect(shop.items['3083']?.stats).toEqual({ hp: 1000, hpRegenPct: 100 });
  });

  it("gates Warmog's Heart on 2000 bonus health and no recent damage", () => {
    expect(effect(3083, 'pass2')).toMatchObject({
      name: "Warmog's Heart",
      kinds: ['selfHeal'],
      magnitudes: { regenMaxHealthPerSecond: 0.03 },
      conditions: { minStat: [{ stat: 'bonusHealth', value: 2000 }], outOfCombat: true },
      valued: true,
    });
  });

  it("reads Warmog's Vitality as 12% of the bonus health from items", () => {
    expect(effect(3083, 'pass3')).toMatchObject({
      kinds: ['stats'],
      magnitudes: { bonusHealthFromItems: 0.12 },
      valued: true,
    });
  });
});

describe('Locket of the Iron Solari', () => {
  // "Grants you and allied champions within ... 850 units a {{tip|shield}} for
  //  {{pp|290 to 360 for 11|1;9 to 18|type=target's level}} ...", cd "90"
  it('shields nearby allies by the target level, on a 90 second active', () => {
    const devotion = effect(3190, 'act');
    expect(devotion).toMatchObject({
      name: 'Devotion',
      active: true,
      cooldown: 90,
      magnitudes: {
        allyShield: { min: 290, max: 360, by: 'targetLevel' },
        selfShield: { min: 290, max: 360, by: 'level' },
      },
      conditions: { requiresAlly: true, area: true },
      valued: true,
    });
    expect(devotion.kinds).toEqual(['allyProtect', 'selfShield']);
  });
});

describe("Knight's Vow", () => {
  // act:  "Designate the target allied champion as being ''Worthy'', forming a {{tip|tether}}"
  // pass: "While your ''Worthy'' ally is ... tethered to you ..., redirect 14% of the ...
  //        damage they take to you"
  it('protects one tethered ally, not an area', () => {
    const sacrifice = effect(3109, 'pass');
    expect(sacrifice.kinds).toContain('allyProtect');
    expect(sacrifice.conditions.requiresAlly).toBe(true);
    expect(sacrifice.conditions.area).toBeUndefined();
    expect(effect(3109, 'act')).toMatchObject({ conditions: { requiresAlly: true }, cooldown: 60 });
  });
});

describe('melee and ranged values', () => {
  // Immortal Shieldbow: "a {{tip|shield}} that absorbs {{rd|400 to 700 for 11|400*0.8 to
  //   700*0.8 for 11|levels=1;9 to 18|pp=true}} damage"
  it('reads a level table per holder type', () => {
    expect(effect(6673, 'pass')).toMatchObject({
      kinds: ['selfShield'],
      magnitudes: { selfShield: { min: 400, max: 700, by: 'level' } },
      ranged: { selfShield: { min: 320, max: 560, by: 'level' } },
      conditions: { healthBelow: 0.3, onDamageTaken: true },
      cooldown: 90,
    });
  });

  // Riftmaker: "At maximum stacks, gain {{as|{{rd|10%|6%}} omnivamp}}."
  it('keeps only the differing magnitudes in the ranged override', () => {
    const corruption = effect(4633, 'pass');
    expect(corruption.magnitudes).toMatchObject({
      stats: { omnivamp: 10 },
      damageTaken: { value: 0.08, school: 'all', team: false },
    });
    expect(corruption.ranged).toEqual({ stats: { omnivamp: 6 } });
  });
});

describe('kind precision', () => {
  // Morellonomicon: "inflicts them with {{tip|Grievous Wounds}} for 3 seconds."
  it('reads Grievous Wounds as antiHeal, unvalued when its strength is not stated', () => {
    expect(effect(3165, 'pass')).toMatchObject({ kinds: ['antiHeal'], valued: false });
  });

  // Hullbreaker: "Allied siege minions and super minions ... gain ... bonus armor"
  it('does not treat allied minions as ally support', () => {
    const party = effect(3181, 'pass2');
    expect(party.kinds).not.toContain('allyProtect');
    expect(party.kinds).not.toContain('allyBuff');
    expect(party.conditions.requiresAlly).toBeUndefined();
  });

  // Banshee's Veil: "Grants a {{tip|spell shield}} that blocks the next hostile ability
  //   (40 second cooldown, ...)"
  it('does not read a spell shield as a damage shield', () => {
    expect(effect(3102, 'pass')).toMatchObject({ kinds: ['spellShield'], cooldown: 40 });
  });

  // Abyssal Mask: "causing them to receive {{as|12% increased magic damage|magic damage}}
  //   post-mitigation from all sources."
  it('reads a team-wide magic damage amplification, not a resistance shred', () => {
    expect(effect(8020, 'pass')).toMatchObject({
      kinds: ['damageAmp'],
      magnitudes: { damageTaken: { value: 0.12, school: 'magic', team: true } },
    });
  });

  // Crimson Lucidity: "Healing, shielding or buffing an ally, damaging abilities against
  //   champions, and using summoner spells grants you {{rd|10%|8%}} bonus movement speed"
  it('does not require an ally when the ally is one of several triggers', () => {
    expect(effect(3171, 'pass2')).toMatchObject({
      kinds: ['mobility'],
      magnitudes: { moveSpeed: 0.1 },
      ranged: { moveSpeed: 0.08 },
      conditions: {},
    });
  });
});

describe('renderMarkup', () => {
  it('keeps one branch per template and the % sign of formatted numbers', () => {
    const markup =
      "{{as|{{rd|30|20}}% '''bonus''' attack speed}}, {{fd|1.5}}% {{tip|heal|healing}}, {{ft|per tick|{{ap|30*5}} total}}, {{tip|cr|icononly=true}} [[on-hit|on hit]]";
    expect(renderMarkup(markup, 'melee').text).toBe(
      '30% bonus attack speed, 1.5% healing, 150 total , on hit',
    );
    expect(renderMarkup(markup, 'ranged').text).toBe(
      '20% bonus attack speed, 1.5% healing, 150 total , on hit',
    );
  });

  it('turns a level table into a token and a non-level table into an unread one', () => {
    const rendered = renderMarkup(
      "{{pp|100 to 200}} and {{pp|key=%|0 to 30 for 11|0 to 10000|type='''maximum''' health}}",
      'melee',
    );
    expect(rendered.text).toBe('⟦0⟧ and ⟦1⟧%');
    expect(rendered.tables).toEqual([{ min: 100, max: 200, by: 'level' }, undefined]);
  });
});

describe('parseLevelTable', () => {
  it('reads level-1 and level-18 values of the wiki row syntax', () => {
    expect(parseLevelTable('290 to 360 for 11', '1;9 to 18', "target's level")).toEqual({
      min: 290,
      max: 360,
      by: 'targetLevel',
    });
    expect(parseLevelTable('165 to 315', '1;9 to 18 by 1', undefined)).toEqual({
      min: 165,
      max: 315,
      by: 'level',
    });
    expect(parseLevelTable('6 to 8 for 3', '1;11;14', 'level')).toEqual({
      min: 6,
      max: 8,
      by: 'level',
    });
    expect(parseLevelTable('150 + 5*(x-1)', '1;9 to 18 by 1', 'level')).toEqual({
      min: 150,
      max: 200,
      by: 'level',
    });
  });

  it('refuses tables keyed by something else than a level', () => {
    expect(parseLevelTable('0 to 40 for 11', '0 to 100', 'Momentum')).toBeUndefined();
    expect(parseLevelTable('0 to 50', '0 to 100 for 11', 'critical strike chance')).toBeUndefined();
    expect(parseLevelTable('4; then+x', '1;6;10;14;20', undefined)).toBeUndefined();
  });
});

describe('parseLuaModule', () => {
  it('parses literals only, never code', () => {
    expect(() => parseLuaModule('return { ["a"] = os.exit() }')).toThrow();
    expect(() => parseLuaModule('<html></html>')).toThrow(/No `return/);
  });
});
