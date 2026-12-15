import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Engine from '@draftorb/engine';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  modelValues,
  notModelledParts,
  recommendDraftItems,
  type DraftItemResult,
  type DraftPick,
  type DraftReason,
  type ValueTerm,
} from '@draftorb/engine';
import type { ItemBuildExport } from '@draftorb/shared';

import { strings } from '../strings';
import { draftPickCaveats, draftPickLines, draftReasonLine } from './draft-advice';
import { adviseItems, type GameItemData } from './item-advice';
import { CLASSES, ITEMS, PLAYERS, PRIORS, PROFILES, SHOP, snapshotOf } from './test-fixtures';

// The real engine runs; the spy counts calls and lets a test fix the result.
vi.mock('@draftorb/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof Engine>();
  return { ...actual, recommendDraftItems: vi.fn(actual.recommendDraftItems) };
});
const draftSpy = vi.mocked(recommendDraftItems);

beforeEach(() => {
  draftSpy.mockClear();
});

/** Janna (SUPPORT, blue) at 10:00 with World Atlas, as in the fixtures. */
const ME = { localChampionId: 40 };
const DATA: GameItemData = {
  patch: '16.22',
  items: ITEMS,
  itemClasses: CLASSES,
  shop: SHOP,
  profiles: PROFILES,
  priors: PRIORS,
};

const NO_GAINS = {
  durability: 0,
  damage: 0,
  allyProtect: 0,
  teamAmp: 0,
  counter: 0,
  utility: 0,
};

function pick(itemId: number, over: Partial<DraftPick> = {}): DraftPick {
  return {
    itemId,
    score: 0,
    reasons: [],
    unvalued: [],
    partlyValued: [],
    unreadCounts: [],
    inactive: [],
    seconds: 240,
    firstStep: null,
    prior: null,
    gains: NO_GAINS,
    afterLane: false,
    ...over,
  };
}

function result(over: Partial<DraftItemResult> = {}): DraftItemResult {
  return {
    myLead: 'even',
    teamLead: 'even',
    physicalShare: 0.5,
    fedEnemies: [],
    fedAllies: [],
    slot: 1,
    goldInHand: 0,
    picks: [],
    boots: null,
    ...over,
  };
}

function draftView(
  data: GameItemData = DATA,
  role: 'SUPPORT' | 'JUNGLE' = 'SUPPORT',
  snap = snapshotOf(ME),
) {
  const view = adviseItems(snap, role, data);
  if (view?.kind !== 'draft') throw new Error(`expected a draft view, got ${view?.kind}`);
  return view.draft;
}

/** The game opening: no items, clock at 0 (starting items, slot 0). */
function openingSnapshot() {
  const late = snapshotOf(
    ME,
    PLAYERS.map((p, i) => (i === 0 ? { ...p, items: [] } : p)),
  );
  if (late.gameState === null) throw new Error('expected a game state');
  return { ...late, gameState: { ...late.gameState, time: 0 } };
}

const nameOf = (id: number): string => ITEMS[String(id)]?.name ?? `Item ${id}`;

describe('draftPickCaveats', () => {
  it('says when a first item is finished only after the lane phase', () => {
    expect(draftPickCaveats(pick(3083, { afterLane: true }))).toContain(strings.draftAfterLane);
    expect(draftPickCaveats(pick(3190))).toEqual([]);
  });
});

describe('draftReasonLine', () => {
  it('phrases the observed share as an observation at its level, never a win rate', () => {
    const observed = (level: 'champion' | 'class' | 'role', slot: number): DraftReason => ({
      kind: 'observed',
      share: 0.412,
      n: 350,
      players: 41,
      level,
      slot,
    });
    expect(draftReasonLine(observed('champion', 2), false)).toBe(
      '41.2% of item 2 purchases by players of this champion, among items you can still buy (n≈350 purchases, 41 players)',
    );
    expect(draftReasonLine(observed('class', 1), false)).toBe(
      '41.2% of item 1 purchases by players of this champion class, among items you can still buy (n≈350 purchases, 41 players)',
    );
    // Slot "5" of the export also holds later slots.
    expect(draftReasonLine(observed('role', 5), false)).toBe(
      '41.2% of item 5+ purchases by players in this role, among items you can still buy (n≈350 purchases, 41 players)',
    );
    expect(draftReasonLine(observed('role', 2), true)).toBe(
      '41.2% of boots purchases by players in this role (n≈350 purchases, 41 players)',
    );
    expect(draftReasonLine(observed('champion', 2), false)).not.toMatch(/won|win/);
  });

  it('phrases each context key of the priors', () => {
    const line = (context: string) => draftReasonLine({ kind: 'context', context }, false);
    expect(line('profile:AP')).toBe('Bought more often against AP-heavy teams');
    expect(line('profile:AD')).toBe('Bought more often against AD-heavy teams');
    expect(line('team:behind')).toBe('Bought more often when the team is behind');
    expect(line('me:ahead')).toBe('Bought more often when ahead in lane');
    expect(line('profile:unknown')).toBeNull();
  });

  it('phrases each value term with its gain where it has one', () => {
    const term = (t: ValueTerm, gain: number) =>
      draftReasonLine({ kind: 'term', term: t, gain }, false);
    expect(term('durability', 0.184)).toBe('+18.4% effective health against this team');
    expect(term('damage', 0.12)).toBe('+12.0% damage');
    expect(term('allyProtect', 0.061)).toBe('Shields or heals allies (≈6.1% of an ally’s health)');
    expect(term('teamAmp', 0.05)).toBe('Your team deals +5.0% damage');
    expect(term('counter', 0.3)).toBe('Counters their healing, shields or burst');
    expect(term('utility', 0.3)).toBe('Haste, speed or mana');
  });

  it('phrases an earlier finish', () => {
    expect(draftReasonLine({ kind: 'soon', seconds: 130 }, false)).toBe('Finished in about 3 min');
    expect(draftReasonLine({ kind: 'soon', seconds: 0 }, false)).toBe(strings.draftAffordableNow);
  });
});

describe('draftPickLines', () => {
  const reasons: DraftReason[] = [
    { kind: 'term', term: 'allyProtect', gain: 0.06 },
    { kind: 'observed', share: 0.3, n: 80, players: 12, level: 'class', slot: 1 },
    { kind: 'context', context: 'profile:AD' },
    { kind: 'term', term: 'utility', gain: 0.2 },
  ];

  it('keeps the engine order, at most three reasons, then the timing line', () => {
    expect(draftPickLines(pick(3190, { reasons, seconds: 250 }), nameOf)).toEqual([
      'Shields or heals allies (≈6.0% of an ally’s health)',
      '30.0% of item 1 purchases by players of this champion class, among items you can still buy (n≈80 purchases, 12 players)',
      'Bought more often against AD-heavy teams',
      strings.draftTiming(5),
    ]);
  });

  it('skips the timing line when a "soon" reason already says it', () => {
    const lines = draftPickLines(
      pick(3190, { reasons: [{ kind: 'soon', seconds: 250 }], seconds: 250 }),
      nameOf,
    );
    expect(lines).toEqual(['Finished in about 5 min']);
  });

  it('adds the first component to buy', () => {
    const lines = draftPickLines(
      pick(3190, { seconds: 400, firstStep: { itemId: 3107, gold: 900, seconds: 61 } }),
      nameOf,
    );
    expect(lines).toEqual([strings.draftTiming(7), 'Buy first: Redemption (about 2 min)']);
    const now = draftPickLines(
      pick(3190, { seconds: 400, firstStep: { itemId: 3107, gold: 900, seconds: 0 } }),
      nameOf,
    );
    expect(now[1]).toBe('Buy first: Redemption (affordable now)');
  });
});

describe('draftPickCaveats', () => {
  it('names effects given no value and effects inactive now', () => {
    expect(draftPickCaveats(pick(6617))).toEqual([]);
    expect(
      draftPickCaveats(pick(6617, { unvalued: ['Starlit Grace'], inactive: ['A', 'B'] })),
    ).toEqual(['Not valued: Starlit Grace', 'Inactive now: A, B']);
  });

  it('shows each caveat alone', () => {
    expect(draftPickCaveats(pick(1, { unvalued: ['A'] }))).toEqual(['Not valued: A']);
    expect(draftPickCaveats(pick(1, { partlyValued: ['B', 'C'] }))).toEqual([
      'Partly valued: B, C',
    ]);
    expect(draftPickCaveats(pick(1, { inactive: ['D'] }))).toEqual(['Inactive now: D']);
    expect(draftPickCaveats(pick(1, { afterLane: true }))).toEqual([strings.draftAfterLane]);
  });

  it('orders them: Not valued, Partly valued, Inactive now, then the after-lane line', () => {
    expect(
      draftPickCaveats(
        pick(1, { unvalued: ['A'], partlyValued: ['B'], inactive: ['C'], afterLane: true }),
      ),
    ).toEqual(['Not valued: A', 'Partly valued: B', 'Inactive now: C', strings.draftAfterLane]);
  });

  it('never shows effects with only unread counts', () => {
    expect(draftPickCaveats(pick(1, { unreadCounts: ['Carve'] }))).toEqual([]);
  });

  // Precedence, as the engine assigns the lists: an effect inactive now earns
  // nothing, so it is named under "Inactive now" only; an effect not valued is
  // never also partly valued. Each effect is named once per option.
  it('names an effect once: inactive before not valued before partly valued', () => {
    expect(
      draftPickCaveats(pick(1, { partlyValued: ['Lifeline', 'Rapids'], inactive: ['Lifeline'] })),
    ).toEqual(['Partly valued: Rapids', 'Inactive now: Lifeline']);
    expect(draftPickCaveats(pick(1, { unvalued: ['Fray'], partlyValued: ['Fray'] }))).toEqual([
      'Not valued: Fray',
    ]);
    expect(draftPickCaveats(pick(1, { unvalued: ['Fray'], inactive: ['Fray'] }))).toEqual([
      'Inactive now: Fray',
    ]);
  });
});

describe('adviseItems with the draft item model (D-177)', () => {
  it('runs the draft model once per snapshot, scenarios included', () => {
    draftSpy.mockReturnValueOnce(
      result({
        picks: [pick(3190), pick(3107), pick(6617)],
        scenarios: { ahead: [3107, 6617, 3190], behind: [3190, 3504, 6617] },
      }),
    );
    const draft = draftView();
    expect(draftSpy).toHaveBeenCalledTimes(1);
    expect(draftSpy.mock.calls[0]?.[0].scenarios).toBe(true);
    expect(draftSpy.mock.calls[0]?.[0].stage).toBe('finished');
    expect(draft.scenarios).toEqual([
      {
        label: 'If you are ahead:',
        names: 'Redemption, Moonstone Renewer, Locket of the Iron Solari',
      },
      {
        label: 'If you are behind:',
        names: 'Locket of the Iron Solari, Ardent Censer, Moonstone Renewer',
      },
    ]);
  });

  it('shows my lead and my team lead separately', () => {
    draftSpy.mockReturnValueOnce(
      result({ myLead: 'ahead', teamLead: 'behind', physicalShare: 0.7 }),
    );
    expect(draftView().context).toBe(
      'You: ahead · Team: behind (estimated from kills and items) · enemy damage 70.0% physical',
    );
  });

  it('renders each option from its reasons, timing, first step and caveats', () => {
    draftSpy.mockReturnValueOnce(
      result({
        picks: [
          pick(6617, {
            reasons: [
              { kind: 'observed', share: 0.6, n: 20, players: 5, level: 'champion', slot: 1 },
              { kind: 'term', term: 'allyProtect', gain: 0.072 },
              { kind: 'context', context: 'team:behind' },
            ],
            unvalued: ['Starlit Grace'],
            seconds: 170,
            firstStep: { itemId: 3107, gold: 800, seconds: 40 },
          }),
          pick(3190, { inactive: ['Devotion'] }),
        ],
      }),
    );
    const [first, second] = draftView().calculated;
    expect(first).toEqual({
      itemId: 6617,
      name: 'Moonstone Renewer',
      icon: '6617.png',
      highlighted: true,
      lines: [
        '60.0% of item 1 purchases by players of this champion, among items you can still buy (n≈20 purchases, 5 players)',
        'Shields or heals allies (≈7.2% of an ally’s health)',
        'Bought more often when the team is behind',
        'Finished in about 3 min at your role’s income',
        'Buy first: Redemption (about 1 min)',
      ],
      caveats: ['Not valued: Starlit Grace'],
    });
    expect(second?.highlighted).toBe(false);
    expect(second?.caveats).toEqual(['Inactive now: Devotion']);
  });

  it('names the unvalued passive of the real engine result', () => {
    const draft = draftView();
    const moonstone = draft.calculated.find((o) => o.itemId === 6617);
    expect(moonstone?.caveats).toContain('Not valued: Starlit Grace');
    expect(draft.calculated.filter((o) => o.highlighted)).toHaveLength(1);
    expect(draft.scenarios.map((s) => s.label)).toEqual([
      'If you are ahead:',
      'If you are behind:',
    ]);
  });

  // Selected by parsed property: the model reads a magnitude and leaves an
  // amount unread or a part not modelled (the ally share of a buff).
  const effectsOf = (id: number) => SHOP.items[String(id)]?.effects ?? [];
  const partlyOf = (id: number) =>
    effectsOf(id)
      .filter(
        (e) =>
          modelValues(e.magnitudes) &&
          (e.unread.some((u) => u.kind === 'amount') || notModelledParts(e.magnitudes).length > 0),
      )
      .map((e) => e.name ?? e.slot);
  const fullOf = (id: number) =>
    effectsOf(id)
      .filter((e) => modelValues(e.magnitudes) && !partlyOf(id).includes(e.name ?? e.slot))
      .map((e) => e.name ?? e.slot);

  it('names a partly valued effect over the full ranked picks of the real engine result, never a fully valued one', () => {
    // The screen's call, with the fixture's priors untouched.
    const draft = draftView();
    const input = draftSpy.mock.calls[0]?.[0];
    const shownResult = draftSpy.mock.results[0]?.value as DraftItemResult | undefined;
    if (input === undefined || shownResult === undefined) throw new Error('no engine call');
    // The shown options carry the caveats of their engine picks.
    for (const option of draft.calculated) {
      const pick = [...shownResult.picks, ...(shownResult.boots ? [shownResult.boots] : [])].find(
        (p) => p.itemId === option.itemId,
      );
      if (pick === undefined) throw new Error(`no pick for ${option.itemId}`);
      expect(option.caveats).toEqual(draftPickCaveats(pick));
    }
    // The same game, every candidate ranked (the screen shows the first ones).
    const full = recommendDraftItems({
      ...input,
      config: { ...(input.config ?? DEFAULT_DRAFT_ITEM_CONFIG), topItems: 1000 },
    });
    expect(full.picks.length).toBeGreaterThan(shownResult.picks.length);
    let named = 0;
    let fullyValued = 0;
    for (const pick of full.picks) {
      const caveats = draftPickCaveats(pick);
      // Precedence: an effect inactive now or not valued is named there only.
      const expected = partlyOf(pick.itemId).filter(
        (n) => !pick.inactive.includes(n) && !pick.unvalued.includes(n),
      );
      if (expected.length > 0) {
        named += 1;
        expect(caveats).toContain(`Partly valued: ${expected.join(', ')}`);
      }
      for (const name of fullOf(pick.itemId)) {
        fullyValued += 1;
        expect(caveats.join(' | ')).not.toContain(name);
      }
    }
    expect(named).toBeGreaterThan(0);
    expect(fullyValued).toBeGreaterThan(0);
  });

  it('synthetic priors (purchase counts of partly valued items raised): the screen shows one with its caveat', () => {
    const boost = (counts: Readonly<Record<string, number>>) =>
      Object.fromEntries(
        Object.entries(counts).map(([id, n]) => [
          id,
          partlyOf(Number(id)).length > 0 ? n + 100 : n,
        ]),
      );
    const slots = Object.fromEntries(
      Object.entries(PRIORS.slots).map(([slot, s]) => [
        slot,
        {
          ...s,
          role: boost(s.role),
          classes: Object.fromEntries(Object.entries(s.classes).map(([k, c]) => [k, boost(c)])),
          champions: Object.fromEntries(Object.entries(s.champions).map(([k, c]) => [k, boost(c)])),
        },
      ]),
    );
    const shown = draftView({ ...DATA, priors: { ...PRIORS, slots } }).calculated;
    const withPartly = shown.filter((o) => partlyOf(o.itemId).length > 0);
    expect(withPartly.length).toBeGreaterThan(0);
    for (const option of withPartly) {
      expect(option.caveats).toContain(`Partly valued: ${partlyOf(option.itemId).join(', ')}`);
    }
  });

  it("passes the priors, and keeps the previous advice without the role's priors (D-177)", () => {
    draftView({ ...DATA, priors: PRIORS });
    expect(draftSpy.mock.calls[0]?.[0].priors).toBe(PRIORS);
    for (const priors of [undefined, { ...PRIORS, myRole: 'TOP' as const }]) {
      const view = adviseItems(snapshotOf(ME), 'SUPPORT', { ...DATA, priors });
      expect(view?.kind).toBe('options');
    }
    expect(draftSpy).toHaveBeenCalledTimes(1);
  });

  it('never highlights a lone calculated option; boots do not count', () => {
    draftSpy.mockReturnValueOnce(result({ picks: [pick(3190)], boots: pick(3158) }));
    const draft = draftView();
    expect(draft.calculated.map((o) => o.itemId)).toEqual([3190, 3158]);
    expect(draft.calculated.some((o) => o.highlighted)).toBe(false);
  });
});

describe('draft view: observed column from the data layer (SPECS §8.2)', () => {
  function row(itemId: number, winsW: number, gamesW: number, pickShare: number) {
    return { itemId, winsW, gamesW, gamesW2: gamesW, winrate: winsW / gamesW, pickShare };
  }
  /** Most bought (3107 first on the gamesW tie) differs from the data layer's order. */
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
          row(3190, 60, 100, 0.32),
          row(3107, 45, 100, 0.32),
          row(6617, 50, 100, 0.32),
          row(3504, 7, 12, 0.04),
        ],
      },
    ],
  };

  it('shows the like-for-like picks with their sample size and pick share', () => {
    const options = adviseItems(snapshotOf(ME), 'SUPPORT', {
      ...DATA,
      shop: undefined,
      build: BUILD,
    });
    if (options?.kind !== 'options') throw new Error('expected the options view');
    const draft = draftView({ ...DATA, build: BUILD });
    expect(draft.observed.map((o) => o.itemId)).toEqual(options.options.map((o) => o.itemId));
    // Ranked by the shrunk observed result, not by purchases (3107 would lead).
    expect(draft.observed.map((o) => o.itemId)).toEqual([3190, 3504, 6617]);
    const [first, thin] = draft.observed;
    expect(first?.lines[0]).toMatch(/^Players who bought it here won \d+\.\d% \(n≈100\)$/);
    expect(first?.lines[1]).toBe(strings.gameAdvicePickShare('32.0%'));
    // Below the evidence gate: no bare rate, no share line.
    expect(thin?.lines).toEqual([strings.gameAdviceLowData(12)]);
    // The calculated column carries the highlight; the observed one does not.
    expect(draft.observed.some((o) => o.highlighted)).toBe(false);
  });

  it('features the observed column when the calculated one has no ranking', () => {
    draftSpy.mockReturnValueOnce(result({ picks: [pick(3190)] }));
    const draft = draftView({ ...DATA, build: BUILD });
    expect(draft.observed.filter((o) => o.highlighted).map((o) => o.itemId)).toEqual([3190]);
  });

  it('is empty when the data layer falls back to rules', () => {
    expect(draftView().observed).toEqual([]);
  });
});

describe('draft view: starting items', () => {
  it('opens a support game on the quest item alone, as a rule (B-188)', () => {
    const draft = draftView(DATA, 'SUPPORT', openingSnapshot());
    expect(draft.calculated).toEqual([
      {
        itemId: 3865,
        name: 'World Atlas',
        icon: '3865.png',
        highlighted: false,
        lines: [strings.draftSupportQuest],
        caveats: [],
      },
    ]);
    expect(draft.scenarios).toEqual([]);
    expect(draftSpy.mock.calls[0]?.[0].stage).toBe('starter');
    expect(draftSpy.mock.calls[0]?.[0].exclude).toEqual([3865]);
  });

  it('shows only the observed column for a jungle start', () => {
    const draft = draftView(
      { ...DATA, priors: { ...PRIORS, myRole: 'JUNGLE' } },
      'JUNGLE',
      openingSnapshot(),
    );
    expect(draft.calculated).toEqual([]);
    expect(draft.scenarios).toEqual([]);
  });
});
