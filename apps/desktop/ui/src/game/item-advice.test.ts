import { describe, expect, it } from 'vitest';

import type { ItemBuildExport, ItemsMap } from '@draftorb/shared';

import { strings } from '../strings';
import { adviceRole, adviseItems, itemLaneContext, type GameItemData } from './item-advice';
import { CLASSES, ITEMS, PLAYERS, PRIORS, PROFILES, SHOP, snapshotOf } from './test-fixtures';

/** Janna (SUPPORT, blue) is the local player in these tests. */
const ME = { localChampionId: 40 };

function entry(itemId: number, winsW: number, gamesW: number, pickShare: number) {
  return { itemId, winsW, gamesW, gamesW2: gamesW, winrate: winsW / gamesW, pickShare };
}

/** Slot 1 context that only the champion/slot back-off level matches. */
const BUILD: ItemBuildExport = {
  championId: 40,
  myRole: 'SUPPORT',
  contexts: [
    {
      slotIdx: 1,
      timeBucket: 'other',
      stateBucket: 'even',
      profileKey: 'mixed',
      items: [
        entry(3190, 60, 100, 0.32),
        entry(3107, 45, 100, 0.32),
        entry(6617, 50, 100, 0.32),
        entry(3504, 7, 12, 0.04),
      ],
    },
  ],
};

const DATA: GameItemData = { patch: '16.22', items: ITEMS, itemClasses: CLASSES, build: BUILD };

describe('adviseItems', () => {
  it('waits while the local player is unidentified', () => {
    expect(adviseItems(snapshotOf(), 'SUPPORT', DATA)).toBeNull();
  });

  it('proposes several data options and highlights exactly one (D-140)', () => {
    const view = adviseItems(snapshotOf(ME), 'SUPPORT', DATA);
    expect(view?.kind).toBe('options');
    if (view?.kind !== 'options') return;
    expect(view.options.length).toBeGreaterThanOrEqual(2);
    expect(view.options.filter((o) => o.highlighted)).toHaveLength(1);
    const [first] = view.options;
    expect(first?.itemId).toBe(3190);
    expect(first?.highlighted).toBe(true);
    expect(first?.name).toBe('Locket of the Iron Solari');
    expect(first?.source).toBe('data');
    // Sample size on the result line, pick share on its own line (D-102).
    expect(first?.statsLine).toMatch(/^Players who bought it here won \d+\.\d% \(n≈100\)$/);
    expect(first?.shareLine).toBe(strings.gameAdvicePickShare('32.0%'));
  });

  it('shows "Not enough data" and no bare rate below the evidence gate', () => {
    const [context] = BUILD.contexts;
    if (context === undefined) throw new Error('fixture context missing');
    const thin: ItemBuildExport = {
      ...BUILD,
      contexts: [
        {
          ...context,
          items: [
            entry(3504, 11, 12, 0.06),
            entry(3190, 50, 100, 0.47),
            entry(3107, 45, 100, 0.47),
          ],
        },
      ],
    };
    const view = adviseItems(snapshotOf(ME), 'SUPPORT', { ...DATA, build: thin });
    if (view?.kind !== 'options') throw new Error('expected options');
    const low = view.options.find((o) => o.itemId === 3504);
    expect(low?.statsLine).toBe(strings.gameAdviceLowData(12));
    expect(low?.shareLine).toBeUndefined();
  });

  it('labels the analytic fallback as a rule without numbers (D-103)', () => {
    const view = adviseItems(snapshotOf(ME), 'SUPPORT', { ...DATA, build: undefined });
    if (view?.kind !== 'options') throw new Error('expected options');
    expect(view.options.every((o) => o.source === 'analytic')).toBe(true);
    expect(view.options.every((o) => o.statsLine === strings.gameAdviceRule)).toBe(true);
    expect(view.options.filter((o) => o.highlighted)).toHaveLength(1);
  });

  it('never highlights a lone option (no single prescription, D-143 item 3)', () => {
    const { '3865': atlas, '3190': locket } = ITEMS;
    if (atlas === undefined || locket === undefined) throw new Error('fixture items missing');
    const one: ItemsMap = { '3865': atlas, '3190': locket };
    const view = adviseItems(snapshotOf(ME), 'SUPPORT', {
      ...DATA,
      items: one,
      build: undefined,
    });
    if (view?.kind !== 'options') throw new Error('expected options');
    expect(view.options).toHaveLength(1);
    expect(view.options[0]?.highlighted).toBe(false);
  });

  it('reports a full inventory instead of options', () => {
    const full = PLAYERS.map((p, i) =>
      i === 0
        ? { ...p, items: Array.from({ length: 6 }, (_, slot) => ({ itemID: 3107, slot })) }
        : p,
    );
    expect(adviseItems(snapshotOf(ME, full), 'SUPPORT', DATA)).toEqual({
      kind: 'full',
      role: 'SUPPORT',
    });
  });

  it('never suggests an item you own', () => {
    const owned = PLAYERS.map((p, i) =>
      i === 0 ? { ...p, items: [{ itemID: 3190, slot: 0 }] } : p,
    );
    const view = adviseItems(snapshotOf(ME, owned), 'SUPPORT', DATA);
    if (view?.kind !== 'options') throw new Error('expected options');
    expect(view.options.some((o) => o.itemId === 3190)).toBe(false);
    expect(view.skip.some((s) => s.itemId === 3190)).toBe(false);
  });
});

describe('adviseItems without the draft model files (D-177)', () => {
  const previous = adviseItems(snapshotOf(ME), 'SUPPORT', DATA);

  it('switches to the draft view only with the shop, the profiles and the role priors', () => {
    const view = adviseItems(snapshotOf(ME), 'SUPPORT', {
      ...DATA,
      shop: SHOP,
      profiles: PROFILES,
      priors: PRIORS,
    });
    expect(view?.kind).toBe('draft');
    const noPriors = adviseItems(snapshotOf(ME), 'SUPPORT', {
      ...DATA,
      shop: SHOP,
      profiles: PROFILES,
    });
    expect(noPriors).toEqual(previous);
  });

  it('shows exactly the previous options view without the shop', () => {
    expect(previous?.kind).toBe('options');
    expect(adviseItems(snapshotOf(ME), 'SUPPORT', { ...DATA, profiles: PROFILES })).toEqual(
      previous,
    );
  });

  it('shows exactly the previous options view without the profiles', () => {
    expect(adviseItems(snapshotOf(ME), 'SUPPORT', { ...DATA, shop: SHOP })).toEqual(previous);
  });

  it('ignores priors alone', () => {
    expect(adviseItems(snapshotOf(ME), 'SUPPORT', { ...DATA, priors: PRIORS })).toEqual(previous);
  });
});

describe('itemLaneContext', () => {
  it('lists role-tagged allies and enemies around you', () => {
    expect(itemLaneContext(snapshotOf(ME))).toEqual({
      allies: [{ role: 'ADC', championId: 222 }],
      enemies: [
        { role: 'SUPPORT', championId: 412 },
        { role: 'ADC', championId: 51 },
      ],
    });
  });

  it('is undefined while you are unidentified', () => {
    expect(itemLaneContext(snapshotOf())).toBeUndefined();
  });
});

describe('adviceRole', () => {
  it("uses the game client's position, else the fallback", () => {
    expect(adviceRole(snapshotOf(ME), 'TOP')).toBe('SUPPORT');
    const noPosition = PLAYERS.map((p, i) => (i === 0 ? { ...p, position: '' } : p));
    expect(adviceRole(snapshotOf(ME, noPosition), 'TOP')).toBe('TOP');
    expect(adviceRole(snapshotOf(), 'JUNGLE')).toBe('JUNGLE');
  });
});
