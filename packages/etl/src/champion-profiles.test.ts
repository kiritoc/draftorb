import { describe, expect, it } from 'vitest';

import { buildChampionProfiles } from './champion-profiles';

const STATS = {
  hp: 600,
  hpperlevel: 100,
  armor: 30,
  armorperlevel: 4,
  spellblock: 30,
  spellblockperlevel: 2,
  attackdamage: 55,
  attackdamageperlevel: 3,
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
});
