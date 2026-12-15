import { describe, expect, it } from 'vitest';

import { parseItemEffects, type RawEffect } from './item-effects';

/**
 * The value families of shop schema v3 (D-177 phase 1), each on verbatim
 * `description` fields of `Module:ItemData/data` (patch 16.24, CC BY-SA 3.0)
 * and at least one verbatim look-alike sentence it must not read.
 */
const W = {
  PROTOPLASM:
    "If you would take damage that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain {{as|{{pplevel|100 to 300|extendtolevel=20}} '''bonus''' health}} for 5 seconds and {{tip|heal}} yourself for {{pplevel|100 to 400|extendtolevel=20|color=heal}} {{as|(+ 175% '''bonus''' armor)}} {{as|(+ 175% '''bonus''' magic resistance)}} over the same duration, during which you also gain 15% increased [[size]], {{as|10% '''bonus''' movement speed}}, and 25% {{tip|tenacity}}.",
  MAW: "If you would take {{as|magic damage}} that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain a {{tip|shield}} that absorbs {{as|{{rd|200|150}}|magic damage}} {{as|(+ {{rd|150%|{{fd|112.5}}%}} '''bonus''' AD)}} {{as|magic damage}} for 3 seconds. Additionally, triggering this effect grants you {{as|10% omnivamp}} until the end of [[combat status|combat]].",
  ARMORED_ADVANCE:
    "Taking {{as|physical damage}} from champions grants you a {{tip|shield}} that absorbs {{pp|100 to 200|color=pd}} {{as|(+ 8% '''bonus''' health)}} {{as|physical damage}} for 5 seconds.",
  CRYPTBLOOM:
    'Scoring a {{tip|takedown}} against an enemy champion while alive and within 3 seconds of damaging them summons a nova that radiates from the location of their death over {{fd|1.75}} seconds, {{tip|heal|healing}} you and allied champions hit for 100 {{as|(+ 20% AP)}}.',
  ROD_OF_AGES_HEAL:
    'Restore {{as|mana}} equal to 10% of {{tt|pre-mitigation damage|Damage calculated before modifiers}} taken from champions, and {{tip|heal}} for {{pp|0 to 20|0 to 80 by 5|type=mana spent|label=healing|color=heal|formula=25% of mana spent, up to 20 healing}} per cast. Toggled abilities can only heal for up to 20 per second.',
  STERAK_LIFELINE:
    "If you would take damage that would reduce you below {{as|30% of your '''maximum''' health}}, you first gain a {{tip|shield}} that absorbs damage equal to {{as|60% of '''bonus''' health}} which decays over {{fd|4.5}} seconds.",
  KAENIC:
    "After not taking {{as|magic damage}} for 15 seconds, gain a {{tip|shield}} that absorbs {{as|magic damage}} equal to {{as|15% of '''maximum''' health}} until destroyed.",
  DEFY: "If an enemy champion dies within 3 seconds of you damaging them, removes ''Ignore Pain's'' remaining stored damage and {{tip|heals}} you for {{as|75% '''bonus''' AD}} over 2 seconds.",
  DUSK: "After using an [[Champion ability|ability]], your next basic attack within 10 seconds deals {{as|75% '''base''' AD}} {{as|(+ 10% AP)}} {{as|'''bonus''' magic damage}} and {{tip|heals}} you for {{as|10% AP}} {{as|(+ 3% '''bonus''' health)}} on-hit, and applies {{tip|on-hit}} effects to the target again after a {{fd|0.2}}-second delay ({{fd|1.5}} second cooldown, starts after using the empowered attack).",
  SUNDERED_SKY:
    "Your next basic attack against a champion is empowered to {{tip|critical strike|critically strike}} for{{ft|{{as|{{critical damage|60|80}}|critical damage}} '''bonus''' damage|{{sti|{{as|80% '''total''' critical damage}}}}}}and {{tip|heal}} you for {{as|{{rd|90%|45%}} '''base''' AD}} {{as|(+ 4% of your '''missing''' health)}} (10 second cooldown per target). Excess healing beyond {{as|'''maximum''' health}} is converted to {{as|'''bonus''' health}} for 8 seconds.",
  GUARDIAN_ANGEL:
    "Upon taking [[death|lethal damage]], enter {{tip|resurrection}} for 4 seconds, during which you are {{tip|invulnerable}}, {{tip|untargetable}}, and unable to act, and afterwards {{tip|heal}} for {{as|50% of '''base''' health}} and restore {{as|100% of '''maximum''' mana}} (300 second cooldown, starts after resurrection ends).",
  MOONSTONE:
    "{{tip|Heal|Healing}} or {{tip|shield|shielding}} an allied champion chains the effect to the other nearest and {{tt|most wounded|Lowest health percent}} allied champion within {{tip|cr|icononly = true}} 800 units of them (''excluding yourself''), granting them 30% of the heal or 35% of the shield's initial strength. If no other allied champions are in the radius, grant the same target an additional 30% of the heal or 35% of the shield.",
  SACRIFICE:
    "While your ''Worthy'' ally is {{tt|tethered to you|1250 units, center to edge}} and you are above {{as|30% of your '''maximum''' health}}, redirect 14% of the {{tt|pre-mitigation|Damage calculated before the Worthy ally's modifiers}} {{as|physical|physical damage}} and {{as|magic|magic damage}} damage they take to you as the respective damage type. Additionally, you {{tip|heal}} for 12% of the {{tt|post-mitigation damage|Damage calculated after modifiers}} dealt by your ''Worthy'' ally to champions.",
  PLEDGE:
    "Designate the target allied champion as being ''Worthy'', forming a {{tip|tether}} between you and them. Champions can only be designated as ''Worthy'' by one '''Knight's Vow''' at a time. You cannot be designated as ''Worthy'' by an ally's '''Knight's Vow''' once you've formed a tether.",
  ANGUISH:
    "Every 4 seconds after entering combat with champions, sap all enemy champions around you within {{tip|cr|icononly=true}} 650 units to deal {{as|magic damage}} equal to {{as|3% of your '''bonus''' health}} to them and {{tip|heal}} yourself equal to 250% of the {{tt|post-mitigation|Damage calculated after modifiers}} damage dealt.",
  ECHOES:
    "Gain 30% of {{tt|pre-mitigation damage|Damage calculated before modifiers}} dealt to champions as ''Soul Charges'', up to {{pplevel|80 to 250|extendtolevel=20}}. {{tip|Healing}} or {{tip|shielding}} an allied champion ''(excluding yourself)'' consumes all charges to heal them equal to the consumed amount.",
  SPIRIT_VISAGE:
    'Increases all {{tip|heal|healing}} and {{tip|shield|shielding}} received as well as {{stil|health regeneration}} by 25%.',
  NOW_AND_FOREVER:
    "While above {{as|50% of your '''maximum''' health}}, you deal 4% increased damage. While below {{as|50% of your '''maximum''' health}}, you gain 12% increased {{tip|heal|healing}}, {{tip|shield|shielding}}, and {{stil|health regeneration}}.",
  ACTUALIZER:
    "For 8 seconds, your mana is ''Empowered''. While ''Empowered'': your [[champion ability|abilities]] cost 100% more mana; you gain 15% {{as|(+ {{fd|0.5}}% per 100 '''bonus''' mana)}} increased {{tip|ability damage|ability}} and {{tip|pet damage}}, {{tip|healing}}, and {{tip|shielding}}; and your basic abilities' cooldowns progress 30% faster.",
  FROZEN_HEART:
    '{{tip|Cripple|Cripples}} the [[attack speed]] of enemy champions within {{tt|700 units|center to edge}} by 20%.',
  GUNBLADE:
    'Shocks the target enemy champion with a bolt of lightning, dealing {{as|{{pplevel|175 to 253|extendtolevel=20}}|magic damage}} {{as|(+ 30% AP)}} {{as|magic damage}} and {{tip|slow|slowing}} them by 25% for {{fd|1.5}} seconds.',
  STEELCAPS:
    "Reduces all incoming {{tip|basic damage}} by 10% (''excluding from [[turret]] attacks'').",
  RESILIENCE: 'Reduces incoming damage from {{tip|critical strike|critical strikes}} by 30%.',
  IGNORE_PAIN:
    'Reduces {{rd|30%|10%}} of all {{tt|post-mitigation|Damage calculated after modifiers}} {{as|physical|physical damage}} and {{as|magic|magic damage}} damage received and instead stores the damage to successively take it as {{as|true damage}} over 3 seconds, dealing a third of the stored damage each second.',
  FEAST:
    'Scoring a {{tip|takedown}} against an enemy champion within 3 seconds of damaging them grants you {{as|15% omnivamp}} for 8 seconds.',
  BANDLEPIPES:
    "{{tip|Slow|Slowing}} or {{tip|immobilize|immobilizing}} an enemy champion empowers you with ''Fanfare'' for {{rd|8|4}} seconds, granting you {{as|20 '''bonus''' movement speed}}. While empowered, you and nearby allied champions also gain {{as|{{rd|30|20}}% '''bonus''' attack speed}}.",
  RAPIDS:
    "{{tip|Heal|Healing}} or {{tip|shield|shielding}} allied champions (''excluding yourself'') grants you and them {{as|40 ability power}} and {{as|15 ability haste}} for 6 seconds.",
  INSPIRING_SPEECH:
    "Grants you and all allies within 1000 units {{as|30% '''bonus''' movement speed}} for 4 seconds.",
  SEETHING_STRIKE:
    "Basic attacks {{tip|on-attack}} grant {{as|8% '''bonus''' attack speed}} for 4 seconds, stacking up to 4 times for a total of {{as|32% '''bonus''' attack speed}}. At maximum stacks, basic attacks {{tip|on-attack}} also grant a ''Phantom'' stack for 4 seconds, up to 2 stacks. At 2 ''Phantom'' stacks, the next basic attack consumes all of those stacks {{tip|on-attack}} to trigger a ''Phantom Hit'' that applies {{tip|on-hit}} effects to the target after a {{fd|0.15}}-second delay.",
  EMINENCE:
    "Scoring a {{tip|takedown}} against an enemy champion within 3 seconds of damaging them generates a permanent stack and grants you {{as|{{rd|15|10}}|ad}} (+ {{rd|3|2}} per stack) {{as|'''bonus''' attack damage}} for 90 seconds.",
  OVERDRIVE:
    "Upon casting your ultimate ability, enter ''Overdrive'' to gain {{as|{{rd|50%|25%}} '''bonus''' attack speed}} and {{as|{{rd|20%|10%}} '''bonus''' movement speed}} for 8 seconds (30 second cooldown, starts on ultimate cast).",
  HAUNT:
    "Gain {{as|{{rd|20|10}} '''bonus''' movement speed}} while out-of-combat with enemy champions for 3 seconds.",
  OPENING_BARRAGE:
    "After casting your ultimate ability, your next 3 basic attacks {{tip|on-attack}} within 8 seconds gain {{as|50% '''bonus''' attack speed}} and are empowered to {{tip|critically strike}} for{{ft|{{as|{{critical damage|60|80}}|critical damage}} '''bonus''' damage.|{{sti|{{as|80% '''total''' critical damage}}}}.}}If an attack would have already critically struck, it instead critically strikes for{{ft|{{as|{{critical damage|100|100}}|critical damage}} '''bonus''' damage|{{sti|{{as|100% '''total''' critical damage}}}}}}and deals {{as|'''bonus''' true damage}} equal to 15% of the triggering attack's damage {{tt|pre-mitigation|Damage calculated before modifiers}}.",
  BOARDING_PARTY:
    "Allied {{ui|Blue Siege Minion|link=Siege minion|siege minions}} and {{ui|Blue Super Minion|link=Super minion|super minions}} within {{tip|er|icononly=true}} {{tt|1050|Estimated}} units gain {{rd|70 to 130 for 11|70*0.5 to 130*0.5 for 11|levels=1;9 to 18|pp=true}} {{as|'''bonus''' armor}} and {{as|'''bonus''' magic resistance}}, as well as 10% increased size.",
  TYRANNY: "Gain {{as|'''bonus''' attack damage}} equal to {{as|{{fd|2.5}}% '''bonus''' health}}.",
  CLAWS: "Gain {{as|'''bonus''' attack damage}} equal to {{as|50% '''base''' AD}}.",
  FAMINE: "Gain {{as|5|ah}} {{as|(+ {{rd|13%|10%}} '''bonus''' AD)}} {{as|ability haste}}.",
  MAGICAL_OPUS: 'Increase your {{as|ability power}} by 30%.',
  VOIDBORN:
    "Gain a stack for each second [[Combat status|in combat]] with enemy champions, stacking up to 5 times. At '''maximum''' stacks, increase your {{as|'''bonus''' armor}} and {{as|'''bonus''' magic resistance}} by 30% until the end of combat.",
  FIRST_LIGHT:
    "Gain {{as|2% heal and shield power|hsp}} and {{as|15 ability power}} for every additional {{as|100% '''base''' mana regeneration}}.",
  BLACKFIRE:
    "For each champion, epic monster, and large monster afflicted with ''Baleful Blaze's'' burn, increase your {{as|ability power}} by 4%.",
  NOXIAN_FERVOR:
    "Gain {{tip|adaptive force}} equal to {{as|5% of your '''total''' movement speed}}.",
  VITALITY: "Gain bonus health equal to {{as|12% '''bonus''' health '''from items'''}}.",
  TIMELESS:
    "This item gains {{as|10 '''bonus''' health}}, {{as|30 '''bonus''' mana}}, and {{as|3 ability power}} every minute, up to 10 times, for a maximum of {{as|100 '''bonus''' health}}, {{as|300 '''bonus''' mana}}, and {{as|30 ability power}}. Upon reaching maximum stacks, gain a level that preserves your current experience (level cap remains the same).",
  MANAFLOW:
    "Grants a charge every 8 seconds, up to 5 charges. Affecting an enemy or ally with an [[champion ability|ability]] consumes a charge to grant {{as|5 '''bonus''' mana}}, increased to {{as|10|mana}} if they are a champion, up to a '''maximum''' of {{as|360 '''bonus''' mana}}.",
  TRANSFORM: "Transforms into {{ii|Seraph's Embrace}} at {{as|360 '''bonus''' mana}}.",
  SPELLBLADE:
    "After using an [[Champion ability|ability]], your next basic attack within 10 seconds deals {{as|200% '''base''' AD}} {{as|'''bonus''' physical damage}} [[on-hit]] ({{fd|1.5}} second cooldown, starts after using the empowered attack).",
  SHADOW:
    "Basic attacks deal {{as|30|magic damage}} {{as|(+ 10% '''bonus''' AD)}} {{as|(+ 10% AP)}} {{as|'''bonus''' magic damage}} [[on-hit]].",
  SHAPED_CHARGE:
    "Your next instance of {{tip|ability damage}} to a champion or epic monster with a [[champion ability]] deals {{as|{{rd|40|20}} {{as|(+ {{rd|{{fd|1.5}}|{{fd|0.75}}}} per 1 lethality)}} '''bonus''' true damage}}.",
  SABOTAGE:
    "Scoring a {{tip|takedown}} against an enemy champion within 3 seconds of damaging them grants you ''Sabotage'', empowering your next basic attack against a {{tip|turret}} or epic {{tip|monster}} to consume the effect to deal {{as|{{rd|300|240}} {{as|(+ {{rd|25|20}} per 1 lethality)}} '''bonus''' true damage}} over 3 seconds.",
  THORNS:
    "When struck by a basic attack [[on-hit]], deal {{as|20 {{as|(+ 10% '''bonus''' armor)}} magic damage|magic damage}} to the attacker and, if they are a champion, inflict them with {{tip|Grievous Wounds}} for 3 seconds.",
  MISTS_EDGE:
    "Basic attacks deal {{as|'''bonus''' physical damage}} [[on-hit]] equal to {{as|{{rd|9%|6%}} of the target's '''current''' health}}, with a '''maximum''' of 100 against {{tip|minions}} and {{tip|monsters}}.",
  FIRMAMENT:
    "When fully {{tip|Energized}}, your next basic attack [[on-hit]] grants you {{as|{{rd|15|12}} lethality}} for 4 seconds and deals {{as|'''bonus''' physical damage}} equal to {{as|{{rd|8%|6%}} of the target's '''current''' health}}, capped at 200 against non-champions.",
  WINDS_FURY:
    'Basic attacks [[on-attack]] fire additional bolts at up to 2 enemies {{tt|in front of you|180{{degree}}}}, each dealing {{as|60% AD}} {{as|physical damage}}. Bolts apply {{tip|on-hit}} effects and are affected by {{tip|critical strike}} modifiers.',
  ELECTROSPARK:
    "When fully {{tip|Energized}}, your next basic attack on-hit is empowered to form chain lightning, dealing {{as|60 '''bonus''' magic damage}}, increased to {{as|90|magic damage}} against non-champions. This bounces to the closest target within 500 units, repeating from the new target to strike up to {{pp|4; then+x|1;6;10;14;20|displaymaxlevel=default}} targets, dealing the same damage and applying {{tip|on-hit}} effects to secondary targets hit.",
  SUPERSONIC:
    "{{tip|Dash}} 275 units in the target direction, though not through terrain, then unleash an arc of 7 rockets forward which travel up to 1050 units; and upon collision with an enemy or terrain, explode in a {{tip|cr|icononly = true}} {{tt|185-radius|estimated}} area. Enemies within {{tt|85 units|center-to-edge, estimated}} of your dash and ones hit by any rocket's explosion are dealt {{as|135 {{as|(+ 15% AP)}} magic damage|magic damage}}, once per cast.",
  LICH_BANE:
    "After using an [[Champion ability|ability]], your next basic attack within 10 seconds gains {{as|50% '''bonus''' attack speed}} and deals {{as|75% '''base''' AD}} {{as|(+ 45% AP)}} {{as|'''bonus''' magic damage}} [[on-hit]] ({{fd|1.5}} second cooldown, starts after using the empowered attack).",
} as const;

const parse = (markup: string) => {
  const raw: RawEffect = { slot: 'pass', unique: true, markup };
  const [effect] = parseItemEffects([raw]);
  if (effect === undefined) throw new Error('no effect');
  return effect;
};
const m = (markup: string) => parse(markup).magnitudes;
const ranged = (markup: string) => parse(markup).ranged;
const unread = (markup: string) => parse(markup).unread.map((u) => u.token);

describe('heal and shield ratio terms and damage types', () => {
  it('adds the ratio groups written after a flat amount', () => {
    expect(m(W.PROTOPLASM).selfHeal).toEqual({
      min: 100,
      max: 400,
      by: 'level',
      ratios: { bonusArmor: 1.75, bonusMr: 1.75 },
    });
    expect(m(W.MAW).selfShield).toEqual({
      min: 200,
      max: 200,
      by: 'none',
      ratios: { bonusAd: 1.5 },
      school: 'magic',
    });
    expect(ranged(W.MAW)?.selfShield).toMatchObject({ min: 150, ratios: { bonusAd: 1.125 } });
    expect(m(W.ARMORED_ADVANCE).selfShield).toEqual({
      min: 100,
      max: 200,
      by: 'level',
      ratios: { bonusHealth: 0.08 },
      school: 'physical',
    });
    const nova = m(W.CRYPTBLOOM);
    expect(nova.selfHeal).toEqual({ min: 100, max: 100, by: 'none', ratios: { ap: 0.2 } });
    expect(nova.allyHeal).toEqual(nova.selfHeal);
  });

  // Look-alike: a heal from a table keyed by mana spent has no level curve.
  it('does not read a heal from a table keyed by something else than a level', () => {
    expect(m(W.ROD_OF_AGES_HEAL).selfHeal).toBeUndefined();
  });
});

describe('heals and shields that are a share of a stat', () => {
  it('reads a shield as a share of health, with its damage type', () => {
    expect(m(W.STERAK_LIFELINE).selfShield).toEqual({
      min: 0,
      max: 0,
      by: 'none',
      ratios: { bonusHealth: 0.6 },
    });
    expect(m(W.KAENIC).selfShield).toEqual({
      min: 0,
      max: 0,
      by: 'none',
      ratios: { maxHealth: 0.15 },
      school: 'magic',
    });
  });

  it('reads a heal as a share of a stat, with its ratio groups', () => {
    expect(m(W.DEFY).selfHeal).toMatchObject({ max: 0, ratios: { bonusAd: 0.75 } });
    expect(m(W.DUSK).selfHeal).toMatchObject({ ratios: { ap: 0.1, bonusHealth: 0.03 } });
    expect(m(W.SUNDERED_SKY).selfHeal).toMatchObject({
      ratios: { baseAd: 0.9, missingHealth: 0.04 },
    });
    expect(m(W.GUARDIAN_ANGEL).selfHeal).toMatchObject({ ratios: { baseHealth: 0.5 } });
    // The mana restored is not a heal.
    expect(unread(W.GUARDIAN_ANGEL)).toEqual(['100%']);
  });

  it('reads a heal as a share of the damage an ally or the effect deals', () => {
    expect(m(W.SACRIFICE).selfHeal).toMatchObject({ ratios: { allyDamageDealt: 0.12 } });
    expect(m(W.ANGUISH).selfHeal).toMatchObject({ ratios: { effectDamage: 2.5 } });
  });

  // Look-alikes: a share of another heal, a heal equal to stored charges.
  it('does not read a share of the heal itself or a consumed amount', () => {
    expect(m(W.MOONSTONE)).toEqual({});
    expect(m(W.ECHOES).allyHeal).toBeUndefined();
  });
});

describe('healing and shielding received', () => {
  it('reads what increases the healing, shielding and regeneration I receive', () => {
    expect(m(W.SPIRIT_VISAGE).received).toEqual({
      healing: 0.25,
      shielding: 0.25,
      regeneration: 0.25,
    });
  });

  // Look-alikes: increased healing and shielding with no "received" (outgoing
  // for Actualizer, unstated for Immortal Path) stay unread.
  it('does not read increased healing that is not stated as received', () => {
    expect(m(W.ACTUALIZER).received).toBeUndefined();
    expect(m(W.NOW_AND_FOREVER).received).toBeUndefined();
    expect(unread(W.NOW_AND_FOREVER)).toContain('12%');
  });
});

describe('damage redirected from an ally', () => {
  it('reads the share redirected and the health it needs', () => {
    expect(m(W.SACRIFICE).redirect).toEqual({ value: 0.14, healthAbove: 0.3 });
    expect(unread(W.SACRIFICE)).toEqual([]);
  });

  // Look-alike: the tether itself redirects nothing.
  it('does not read a tether as a redirect', () => {
    expect(m(W.PLEDGE).redirect).toBeUndefined();
  });
});

describe('attack-speed reduction on enemies', () => {
  it('reads a crippled attack speed', () => {
    expect(m(W.FROZEN_HEART)).toEqual({ attackSpeedSlow: 0.2 });
  });

  // Look-alike: a movement slow is a slow, not an attack-speed reduction.
  it('does not read a movement slow as one', () => {
    expect(m(W.GUNBLADE)).toMatchObject({ slow: 0.25 });
    expect(m(W.GUNBLADE).attackSpeedSlow).toBeUndefined();
  });
});

describe('basic and critical damage reduction', () => {
  it('reads reductions of basic and critical damage apart from all damage', () => {
    expect(m(W.STEELCAPS)).toEqual({ basicDamageReduction: 0.1 });
    expect(m(W.RESILIENCE)).toEqual({ critDamageReduction: 0.3 });
  });

  // Look-alike: damage stored and taken later is delayed, not removed.
  it('does not read a delayed share of damage as a reduction', () => {
    expect(m(W.IGNORE_PAIN)).toEqual({});
  });
});

describe('buffs: stats granted for a stated time', () => {
  it('reads temporary health with the stats granted during the same effect', () => {
    expect(m(W.PROTOPLASM).buffs).toEqual([
      {
        stats: {
          hp: { min: 100, max: 300, by: 'level' },
          tenacity: { min: 25, max: 25, by: 'none' },
        },
        seconds: 5,
        to: 'self',
      },
    ]);
    // The size grant is no stat: classified as a size, not left unread.
    expect(unread(W.PROTOPLASM)).toEqual([]);
  });

  it('reads the duration after the grant, before it, or until combat ends', () => {
    expect(m(W.FEAST).buffs).toEqual([
      { stats: { omnivamp: { min: 15, max: 15, by: 'none' } }, seconds: 8, to: 'self' },
    ]);
    expect(m(W.MAW).buffs).toEqual([
      { stats: { omnivamp: { min: 10, max: 10, by: 'none' } }, untilCombatEnd: true, to: 'self' },
    ]);
    expect(m(W.OVERDRIVE).buffs).toEqual([
      { stats: { attackSpeed: { min: 50, max: 50, by: 'none' } }, seconds: 8, to: 'self' },
    ]);
    // My percent movement speed stays in `moveSpeed`.
    expect(m(W.OVERDRIVE).moveSpeed).toBe(0.2);
  });

  it('reads who gains it: me, allies, or both', () => {
    expect(m(W.BANDLEPIPES).buffs).toEqual([
      { stats: { moveSpeedFlat: { min: 20, max: 20, by: 'none' } }, seconds: 8, to: 'self' },
      { stats: { attackSpeed: { min: 30, max: 30, by: 'none' } }, seconds: 8, to: 'selfAndAllies' },
    ]);
    expect(ranged(W.BANDLEPIPES)?.buffs?.[1]).toMatchObject({ seconds: 4 });
    expect(m(W.RAPIDS).buffs).toEqual([
      {
        stats: {
          ap: { min: 40, max: 40, by: 'none' },
          abilityHaste: { min: 15, max: 15, by: 'none' },
        },
        seconds: 6,
        to: 'selfAndAllies',
      },
    ]);
    expect(m(W.INSPIRING_SPEECH)).toEqual({
      moveSpeed: 0.3,
      buffs: [
        { stats: { moveSpeedPct: { min: 30, max: 30, by: 'none' } }, seconds: 4, to: 'allies' },
      ],
    });
  });

  it('stores a stacked total, and leaves a per-stack term unread', () => {
    expect(m(W.SEETHING_STRIKE).buffs).toEqual([
      { stats: { attackSpeed: { min: 32, max: 32, by: 'none' } }, seconds: 4, to: 'self' },
    ]);
    expect(m(W.EMINENCE).buffs).toEqual([
      { stats: { ad: { min: 15, max: 15, by: 'none' } }, seconds: 90, to: 'self' },
    ]);
    expect(unread(W.EMINENCE)).toEqual(['3']);
    // Look-alike of a count: "(+ 3 per stack)" is an amount per stack.
    expect(parse(W.EMINENCE).unread[0]?.kind).toBe('amount');
  });

  // Look-alikes: a grant while out of combat, the next attacks' attack speed,
  // allied minions.
  it('does not read a grant without its own duration, or for minions', () => {
    expect(m(W.HAUNT).buffs).toBeUndefined();
    expect(m(W.OPENING_BARRAGE).buffs).toBeUndefined();
    expect(m(W.LICH_BANE).buffs).toBeUndefined();
    expect(m(W.BOARDING_PARTY).buffs).toBeUndefined();
  });
});

describe('stat conversions', () => {
  it('reads a stat equal to a share of another', () => {
    expect(m(W.TYRANNY).statRatios).toEqual([{ stat: 'ad', ratio: 0.025, of: 'bonusHealth' }]);
    expect(m(W.CLAWS).statRatios).toEqual([{ stat: 'ad', ratio: 0.5, of: 'baseAd' }]);
    expect(m(W.FAMINE)).toEqual({
      stats: { abilityHaste: 5 },
      statRatios: [{ stat: 'abilityHaste', ratio: 0.13, of: 'bonusAd' }],
    });
  });

  it('reads a stat increased by a percent of itself, and a stat per another stat', () => {
    expect(m(W.MAGICAL_OPUS).statRatios).toEqual([{ stat: 'ap', ratio: 0.3, of: 'ap' }]);
    expect(m(W.VOIDBORN).statRatios).toEqual([
      { stat: 'armor', ratio: 0.3, of: 'bonusArmor' },
      { stat: 'mr', ratio: 0.3, of: 'bonusMr' },
    ]);
    expect(m(W.FIRST_LIGHT).statRatios).toEqual([
      { stat: 'healShieldPower', ratio: 0.02, of: 'manaRegenPct' },
      { stat: 'ap', ratio: 0.15, of: 'manaRegenPct' },
    ]);
  });

  // Look-alikes: a percent per afflicted target, adaptive force, and health from items.
  it('does not read a count-based increase, an unknown stat or a re-added bonus', () => {
    expect(m(W.BLACKFIRE)).toEqual({});
    expect(m(W.NOXIAN_FERVOR)).toEqual({});
    expect(m(W.VITALITY)).toEqual({ bonusHealthFromItems: 0.12 });
  });
});

describe('stats built up to a stated maximum', () => {
  it('stores the maximum; the steps and the count restate it', () => {
    expect(m(W.TIMELESS).stats).toEqual({ hp: 100, mana: 300, ap: 30 });
    expect(unread(W.TIMELESS)).toEqual([]);
    expect(m(W.MANAFLOW).stats).toEqual({ mana: 360 });
    // The charge count is a mechanism, not a value.
    expect(unread(W.MANAFLOW)).toEqual(['5']);
  });

  // Look-alike: a transformation threshold is not a stat.
  it('does not read a transformation threshold', () => {
    expect(m(W.TRANSFORM)).toEqual({});
  });
});

describe('damage ratio terms', () => {
  it('reads base AD, bonus AD, bonus armor and per-lethality terms', () => {
    expect(m(W.SPELLBLADE).damage).toMatchObject({ flat: { max: 0 }, ratios: { baseAd: 2 } });
    expect(m(W.SHADOW).damage).toMatchObject({ apRatio: 0.1, ratios: { bonusAd: 0.1 } });
    expect(m(W.THORNS).damage).toMatchObject({ flat: { max: 20 }, ratios: { bonusArmor: 0.1 } });
    expect(m(W.SHAPED_CHARGE).damage).toMatchObject({
      flat: { max: 40 },
      ratios: { lethality: 1.5 },
    });
    expect(ranged(W.SHAPED_CHARGE)?.damage).toMatchObject({ ratios: { lethality: 0.75 } });
  });

  it("reads a share of the target's current health", () => {
    expect(m(W.MISTS_EDGE).damage).toMatchObject({ targetCurrentHealthRatio: 0.09 });
    expect(m(W.FIRMAMENT).damage).toMatchObject({ targetCurrentHealthRatio: 0.08 });
    // The caps against non-champions are not values against champions.
    expect(unread(W.MISTS_EDGE)).toEqual(['100']);
    expect(unread(W.FIRMAMENT)).toEqual(['200']);
  });

  // Look-alike (B-194): damage to a turret or epic monster is not champion damage.
  it('does not read damage dealt only to turrets or monsters', () => {
    expect(m(W.SABOTAGE).damage).toBeUndefined();
    expect(parse(W.SABOTAGE).kinds).not.toContain('bonusDamage');
  });
});

describe('B-192: a share of movement speed no longer swallows the sentence', () => {
  it('reads a movement speed listed after an earlier "of your" clause', () => {
    expect(m(W.PROTOPLASM).moveSpeed).toBe(0.1);
  });

  // Look-alike: a share of my movement speed is not a movement speed grant.
  it('does not read a share of movement speed as one', () => {
    expect(m(W.NOXIAN_FERVOR).moveSpeed).toBeUndefined();
  });
});

describe('per-effect unread numbers', () => {
  it('lists the numbers left unread with their phrasing family', () => {
    expect(parse(W.LICH_BANE).unread).toEqual([
      { token: '50%', family: 'N% bonus attack speed', kind: 'amount' },
    ]);
    expect(parse(W.FROZEN_HEART).unread).toEqual([]);
  });

  it('tells a count (charges, stacks, a stack cap) from an amount', () => {
    expect(parse(W.MANAFLOW).unread).toEqual([
      { token: '5', family: 'count: N charges', kind: 'count' },
    ]);
    expect(parse(W.SEETHING_STRIKE).unread.map((u) => u.kind)).toEqual(['count', 'count']);
    const energized = parse('Moving and basic attacking generates energize stacks, up to 100.');
    expect(energized.unread).toEqual([{ token: '100', family: 'up to N', kind: 'count' }]);
    // A count of targets that each take the damage multiplies it: an amount.
    expect(parse(W.WINDS_FURY).unread).toEqual([
      { token: '2', family: 'count: N enemies', kind: 'amount' },
    ]);
    expect(parse(W.ELECTROSPARK).unread.map((u) => u.kind)).toEqual(['amount', 'amount']);
    // Look-alike: rockets whose damage lands "once per cast" stay a count.
    expect(parse(W.SUPERSONIC).unread).toEqual([
      { token: '7', family: 'count: N rockets', kind: 'count' },
    ]);
    // Look-alike: a cap on an amount against monsters is an amount.
    expect(parse(W.MISTS_EDGE).unread).toEqual([
      { token: '100', family: 'maximum of N', kind: 'amount' },
    ]);
  });
});
