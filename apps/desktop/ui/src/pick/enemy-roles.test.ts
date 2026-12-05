/**
 * Enemy role inference UI helpers (BL-015): the view model must use the same
 * engine slot resolution as `recommend`, mark manual overrides as confidence 1,
 * and let a dropdown change flow into a recomputed recommendation.
 */

import { describe, expect, it } from 'vitest';

import { recommend } from '@draftorb/engine';
import type { ChampionRoleProbabilities, DraftInput, RecommendData, Role } from '@draftorb/shared';

import { enemyRoleViews, formatRoleConfidence, teamRoleViews } from './enemy-roles';

const roleProb = {
  '1': { SUPPORT: 1 },
  '200': { ADC: 0.75, SUPPORT: 0.25 },
} as ChampionRoleProbabilities;

function makeRecommendData(): RecommendData {
  return {
    baselines: [[1, 'DIAMOND', 30, 50, 0.1, 50]],
    allyPairs: [],
    enemyPairs: [[1, 200, 'ADC', 'DIAMOND', 40, 50, 0.1]],
    laneVs: [],
    laneFull: [],
    roleProb,
    tags: {},
    championIds: [1, 200],
  };
}

function draftInput(enemies: ReadonlyArray<{ championId: number; role?: Role }>): DraftInput {
  return {
    userRank: 'DIAMOND',
    userRole: 'SUPPORT',
    allies: [],
    enemies: [...enemies],
    blindPick: false,
  };
}

describe('enemyRoleViews', () => {
  it('returns the engine inferred role and confidence for an enemy without a role', () => {
    const views = enemyRoleViews([{ championId: 200 }], roleProb);

    expect(views).toEqual([{ championId: 200, source: 'inferred', role: 'ADC', confidence: 0.75 }]);
  });

  it('marks a chosen role as a manual override with confidence 1', () => {
    const views = enemyRoleViews([{ championId: 200, role: 'SUPPORT' }], roleProb);

    expect(views).toEqual([{ championId: 200, source: 'manual', role: 'SUPPORT', confidence: 1 }]);
  });

  it('labels a client-filled role as auto instead of manual (BL-041b)', () => {
    const views = enemyRoleViews([{ championId: 200, role: 'SUPPORT' }], roleProb, new Set([0]));

    expect(views).toEqual([{ championId: 200, source: 'auto', role: 'SUPPORT', confidence: 1 }]);
  });

  it('keeps the manual label when the slot is not in the auto set', () => {
    const views = enemyRoleViews([{ championId: 200, role: 'SUPPORT' }], roleProb, new Set([1]));

    expect(views[0]?.source).toBe('manual');
  });

  it('marks a slot the engine cannot resolve as unresolved', () => {
    const views = enemyRoleViews([{ championId: 999 }], roleProb);

    expect(views).toEqual([
      { championId: 999, source: 'unresolved', role: null, confidence: null },
    ]);
  });

  it('marks manually fixed roles dropped as ambiguous as unresolved', () => {
    const views = enemyRoleViews(
      [
        { championId: 200, role: 'SUPPORT' as Role },
        { championId: 201, role: 'SUPPORT' as Role },
      ],
      roleProb,
    );

    expect(views).toEqual([
      { championId: 200, source: 'unresolved', role: null, confidence: null },
      { championId: 201, source: 'unresolved', role: null, confidence: null },
    ]);
  });

  it('recomputes recommendations when the dropdown changes inferred to manual', () => {
    const inferredSlots = [{ championId: 200 }];
    const overriddenSlots = [{ championId: 200, role: 'SUPPORT' as Role }];
    const data = makeRecommendData();

    const [beforeView] = enemyRoleViews(inferredSlots, roleProb);
    const [afterView] = enemyRoleViews(overriddenSlots, roleProb);
    expect(beforeView).toMatchObject({ source: 'inferred', role: 'ADC', confidence: 0.75 });
    expect(afterView).toMatchObject({ source: 'manual', role: 'SUPPORT', confidence: 1 });

    const before = recommend(draftInput(inferredSlots), data).recommendations.find(
      (entry) => entry.championId === 1,
    );
    const after = recommend(draftInput(overriddenSlots), data).recommendations.find(
      (entry) => entry.championId === 1,
    );

    expect(before).toBeDefined();
    expect(after).toBeDefined();
    expect(after?.score).not.toBe(before?.score);
  });
});

describe('formatRoleConfidence', () => {
  it('formats a fraction as a whole percent', () => {
    expect(formatRoleConfidence(0.7)).toBe('70%');
    expect(formatRoleConfidence(1)).toBe('100%');
  });
});

describe('teamRoleViews on the ally side (BL-066)', () => {
  const allyProb = {
    '10': { TOP: 0.9, MID: 0.1 },
    '11': { MID: 0.8, TOP: 0.2 },
    '12': { JUNGLE: 1 },
    '13': { SUPPORT: 0.7, ADC: 0.3 },
    '14': { SUPPORT: 1 },
  } as ChampionRoleProbabilities;
  const slot = (championId: number | null, role?: Role) =>
    role === undefined ? { championId } : { championId, role };

  it('infers a role for every ally without a forced role ("likely X")', () => {
    const views = teamRoleViews([slot(10), slot(12), slot(null), slot(null)], allyProb, {
      side: 'ally',
      reservedRoles: ['SUPPORT'],
    });
    expect(views.map((view) => view?.source ?? null)).toEqual(['inferred', 'inferred', null, null]);
    expect(views.map((view) => view?.role ?? null)).toEqual(['TOP', 'JUNGLE', null, null]);
  });

  it('never infers an ally into the role the user already holds', () => {
    // 13 would be SUPPORT (0.7) but the user plays SUPPORT: it must take ADC.
    const views = teamRoleViews([slot(13)], allyProb, { side: 'ally', reservedRoles: ['SUPPORT'] });
    expect(views[0]?.role).toBe('ADC');
  });

  it('keeps a forced role at confidence 1 and re-infers the others around it', () => {
    const before = teamRoleViews([slot(10), slot(11)], allyProb, { side: 'ally' });
    expect(before.map((view) => view?.role)).toEqual(['TOP', 'MID']);
    // Forcing 10 to MID pushes 11 out of MID.
    const after = teamRoleViews([slot(10, 'MID'), slot(11)], allyProb, { side: 'ally' });
    expect(after[0]).toMatchObject({ source: 'manual', role: 'MID', confidence: 1 });
    expect(after[1]).toMatchObject({ source: 'inferred', role: 'TOP' });
  });

  it('two allies never get the same role', () => {
    const views = teamRoleViews([slot(13), slot(14)], allyProb, { side: 'ally' });
    const roles = views.map((view) => view?.role);
    expect(new Set(roles).size).toBe(2);
  });

  it("reports a role fixed to the user's own role as unresolved", () => {
    const views = teamRoleViews([slot(14, 'SUPPORT')], allyProb, {
      side: 'ally',
      reservedRoles: ['SUPPORT'],
    });
    expect(views[0]?.source).toBe('unresolved');
  });

  it('marks client-supplied ally roles as auto', () => {
    const views = teamRoleViews([slot(12, 'JUNGLE')], allyProb, {
      side: 'ally',
      autoRoleIndexes: new Set([0]),
    });
    expect(views[0]?.source).toBe('auto');
  });
});
