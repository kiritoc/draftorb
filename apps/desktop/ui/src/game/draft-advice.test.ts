import { describe, expect, it } from 'vitest';
import type { ChampionProfiles, ItemShop } from '@draftorb/shared';

import { adviseItems, type GameItemData } from './item-advice';
import { CLASSES, ITEMS, PLAYERS, snapshotOf } from './test-fixtures';

const ME = { localChampionId: 40 };

const profile = {
  class: 'tank' as const,
  damage: 'MIXED' as const,
  hp: { base: 600, perLevel: 100 },
  armor: { base: 30, perLevel: 4 },
  mr: { base: 30, perLevel: 2 },
  ad: { base: 60, perLevel: 3 },
};
const SHOP: ItemShop = {
  patch: '16.22',
  source: { url: 'u', license: 'l' },
  items: {
    '3190': {
      name: 'x',
      kind: 'legendary',
      cost: 2200,
      stats: { hp: 200, armor: 30, mr: 30 },
      groups: [],
      traits: ['allySupport'],
      unmodeled: false,
    },
  },
};
const PROFILES: ChampionProfiles = { [String(ME.localChampionId)]: profile };
const DATA: GameItemData = {
  patch: '16.22',
  items: ITEMS,
  itemClasses: CLASSES,
  shop: SHOP,
  profiles: PROFILES,
};

describe('adviseItems with the shop catalog (D-177)', () => {
  it('shows the calculated list, with no popular list without match data', () => {
    const view = adviseItems(snapshotOf(ME), 'TOP', DATA);
    if (view?.kind !== 'draft') throw new Error('expected a draft view');
    expect(view.draft.popular).toEqual([]);
    expect(view.draft.context).toContain('physical');
  });

  it('keeps the previous advice for a release without the catalog', () => {
    const view = adviseItems(snapshotOf(ME), 'SUPPORT', {
      patch: '16.22',
      items: ITEMS,
      itemClasses: CLASSES,
    });
    expect(view?.kind).not.toBe('draft');
  });

  it('opens a support game on the quest item alone (B-188)', () => {
    const late = snapshotOf(
      ME,
      PLAYERS.map((p, i) => (i === 0 ? { ...p, items: [] } : p)),
    );
    if (late.gameState === null) throw new Error('expected a game state');
    const start = { ...late, gameState: { ...late.gameState, time: 0 } };
    const view = adviseItems(start, 'SUPPORT', {
      ...DATA,
      itemClasses: { ...CLASSES, items: { ...CLASSES.items, '3850': { cls: 'quest_line' } } },
    });
    if (view?.kind !== 'draft') throw new Error('expected a draft view');
    expect(view.draft.calculated.map((o) => o.itemId)).toEqual([3850]);
  });
});
