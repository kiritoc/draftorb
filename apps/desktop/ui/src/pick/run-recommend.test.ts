import { describe, expect, it } from 'vitest';

import type { DraftInput, RecommendData } from '@draftorb/shared';

import { runRecommend } from './run-recommend';

const data: RecommendData = {
  baselines: [
    [1, 'DIAMOND', 30, 50, 0.1, 50],
    [2, 'DIAMOND', 20, 50, 0.1, 50],
  ],
  allyPairs: [],
  enemyPairs: [],
  laneVs: [],
  laneFull: [],
  roleProb: { '1': { SUPPORT: 1 }, '2': { SUPPORT: 1 } },
  tags: {},
  championIds: [1, 2],
};

const input: DraftInput = {
  userRank: 'DIAMOND',
  userRole: 'SUPPORT',
  allies: [],
  enemies: [],
  blindPick: false,
  pool: [2],
};

describe('runRecommend (B-154, refactor R4)', () => {
  it('returns empty lists and no error without data', () => {
    expect(runRecommend(input, null, null)).toEqual({
      recommendations: [],
      poolRecommendations: [],
      poolUnavailable: [],
      insufficientData: [],
      error: null,
    });
  });

  it('turns a throwing engine input into empty lists plus the error', () => {
    const out = runRecommend(input, {} as RecommendData, null);
    expect(out.recommendations).toEqual([]);
    expect(out.poolRecommendations).toEqual([]);
    expect(out.error).not.toBeNull();
  });

  it('yields equal output for the same input twice', () => {
    const first = runRecommend(input, data, null);
    expect(first.error).toBeNull();
    expect(first.recommendations.length).toBeGreaterThan(0);
    expect(first.poolRecommendations.map((r) => r.championId)).toEqual([2]);
    expect(runRecommend(input, data, null)).toEqual(first);
  });
});
