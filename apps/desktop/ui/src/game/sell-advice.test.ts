import { describe, expect, it } from 'vitest';

import type { ItemBuildExport, ItemClassesExport, ItemsMap } from '@draftorb/shared';

import { strings } from '../strings';
import type { GameItemData } from './item-advice';
import { adviseSells } from './sell-advice';
import { CLASSES, ITEMS, PLAYERS, snapshotOf } from './test-fixtures';

/** Janna (SUPPORT, blue) is the local player. */
const ME = { localChampionId: 40 };

/** Id 3865 is World Atlas (quest line) and 1054 a starter, as in 16.22. */
function extra(id: number, name: string) {
  return {
    id,
    name,
    icon: `${id}.png`,
    goldTotal: 400,
    purchasable: true,
    tags: [],
    from: [],
    into: [],
    stats: {},
  };
}

const CATALOG: ItemsMap = {
  ...ITEMS,
  '3865': extra(3865, 'World Atlas'),
  '1054': extra(1054, "Doran's Shield"),
};

const TAXONOMY: ItemClassesExport = {
  ...CLASSES,
  items: { ...CLASSES.items, '3865': { cls: 'quest_line' }, '1054': { cls: 'starter' } },
};

function row(itemId: number, winsW: number) {
  return { itemId, winsW, gamesW: 100, gamesW2: 100, winrate: winsW / 100, pickShare: 0.5 };
}

const BUILD: ItemBuildExport = {
  championId: 40,
  myRole: 'SUPPORT',
  contexts: [
    {
      slotIdx: 2,
      timeBucket: '14-25',
      stateBucket: 'even',
      profileKey: 'mixed',
      items: [row(3504, 40), row(3107, 60)],
    },
  ],
};

const DATA: GameItemData = { patch: '16.22', items: CATALOG, itemClasses: TAXONOMY, build: BUILD };

function owning(...itemIds: number[]) {
  const players = PLAYERS.map((p, i) =>
    i === 0 ? { ...p, items: itemIds.map((itemID, slot) => ({ itemID, slot })) } : p,
  );
  return snapshotOf(ME, players);
}

describe('adviseSells', () => {
  it('waits while the local player is unidentified', () => {
    expect(adviseSells(snapshotOf(), 'SUPPORT', DATA)).toBeNull();
  });

  it('says there is room while slots are free', () => {
    expect(adviseSells(owning(3865, 1054), 'SUPPORT', DATA)).toEqual({ kind: 'roomLeft' });
  });

  it('shows reasons with a sample size or the rule label, one highlighted', () => {
    const view = adviseSells(owning(3865, 1054, 3504, 3190, 3107), 'SUPPORT', DATA);
    if (view?.kind !== 'options') throw new Error('expected options');
    expect(view.options.map((o) => [o.itemId, o.highlighted, o.basisLine])).toEqual([
      [1054, true, strings.gameSellBasisRule],
      [3504, false, strings.gameSellBasisData(100)],
    ]);
    expect(view.options[0]?.reason).toBe(strings.gameSellReasonStarter);
    expect(view.options[1]?.reason).toMatch(/won \d+\.\d%, against 50\.0% /);
  });

  it('never highlights a lone candidate', () => {
    const view = adviseSells(owning(3865, 1054, 3190, 3107, 6617), 'SUPPORT', DATA);
    if (view?.kind !== 'options') throw new Error('expected options');
    expect(view.options.map((o) => [o.itemId, o.highlighted])).toEqual([[1054, false]]);
  });

  it('says so when nothing stands out', () => {
    const view = adviseSells(owning(3865, 3190, 3107, 6617, 3504), 'SUPPORT', {
      ...DATA,
      build: undefined,
    });
    expect(view).toEqual({ kind: 'none' });
  });
});
