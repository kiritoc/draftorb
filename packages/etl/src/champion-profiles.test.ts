import { describe, expect, it } from 'vitest';

import { buildChampionProfiles } from './champion-profiles';

const STATS = {
  hp: 600,
  hpperlevel: 100,
  mp: 300,
  mpperlevel: 40,
  armor: 30,
  armorperlevel: 4,
  spellblock: 30,
  spellblockperlevel: 2,
  attackdamage: 55,
  attackdamageperlevel: 3,
  attackrange: 550,
  attackspeed: 0.625,
};

describe('buildChampionProfiles', () => {
  it('derives class and damage type for any champion, keyed by id', () => {
    const profiles = buildChampionProfiles({
      Shen: { key: '98', tags: ['Tank'], info: { attack: 3, magic: 3 }, stats: STATS },
      Nami: { key: '267', tags: ['Support', 'Mage'], info: { attack: 4, magic: 7 }, stats: STATS },
    });
    expect(profiles['98']).toMatchObject({ class: 'tank', damage: 'MIXED' });
    expect(profiles['267']).toMatchObject({ class: 'enchanter', damage: 'AP' });
  });

  it('reads resource, mana growth, attack range and attack speed', () => {
    const profiles = buildChampionProfiles({
      Nami: { key: '267', tags: ['Support'], partype: 'Mana', stats: STATS },
    });
    expect(profiles['267']).toMatchObject({
      resource: 'mana',
      mana: { base: 300, perLevel: 40 },
      attackRange: 550,
      attackSpeed: 0.625,
    });
  });

  it('maps Data Dragon resource names to mana, energy, none or other', () => {
    const resources = Object.fromEntries(
      [
        ['1', 'Mana'],
        ['2', 'Energy'],
        ['3', 'None'],
        ['4', ''],
        ['5', 'Fury'],
        ['6', 'Blood Well'],
      ].map(([key, partype]) => {
        const profiles = buildChampionProfiles({ c: { key: key ?? '', partype, stats: STATS } });
        return [partype, profiles[key ?? '']?.resource];
      }),
    );
    expect(resources).toEqual({
      Mana: 'mana',
      Energy: 'energy',
      None: 'none',
      '': 'none',
      Fury: 'other',
      'Blood Well': 'other',
    });
  });

  it('reads a champion without partype as having no resource', () => {
    const profiles = buildChampionProfiles({ c: { key: '1', stats: STATS } });
    expect(profiles['1']?.resource).toBe('none');
  });
});
