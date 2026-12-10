import { describe, expect, it } from 'vitest';
import type { BaselineTable, Role } from '@draftorb/shared';
import {
  BASELINE_K0_BY_ROLE,
  DEFAULT_CONFIG,
  DEFAULT_RECOMMEND_CONFIG,
  rankWeightingConfigSchema,
  roleBaselineK0,
} from '../src/config.js';
import { baselinePrior } from '../src/levels.js';
import { recommend } from '../src/recommend.js';
import { asRoleProb, makeData, makeInput } from '../src/recommend-test-utils.js';

// D-168 item 1: champion win rates differ by only 1-2 points, so the baseline
// is shrunk toward 0.5 with a prior strength measured per role by the
// persistence test (D-161 item 10), instead of the former k0 of 20.

const ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];

describe('roleBaselineK0', () => {
  it('uses the default per-role strengths, all far above the former k0 of 20', () => {
    for (const role of ROLES) {
      expect(roleBaselineK0(DEFAULT_CONFIG, role)).toBe(BASELINE_K0_BY_ROLE[role]);
      expect(BASELINE_K0_BY_ROLE[role]).toBeGreaterThanOrEqual(700);
    }
  });

  it('falls back to k0 when the config has no per-role table or misses a role', () => {
    expect(roleBaselineK0({ ...DEFAULT_CONFIG, k0ByRole: undefined }, 'TOP')).toBe(
      DEFAULT_CONFIG.k0,
    );
    expect(roleBaselineK0({ ...DEFAULT_CONFIG, k0ByRole: { TOP: 123 } }, 'TOP')).toBe(123);
    expect(roleBaselineK0({ ...DEFAULT_CONFIG, k0ByRole: { TOP: 123 } }, 'MID')).toBe(
      DEFAULT_CONFIG.k0,
    );
  });

  it('is accepted by the config schema, partial, and rejects negative strengths', () => {
    expect(() =>
      rankWeightingConfigSchema.parse({ ...DEFAULT_CONFIG, k0ByRole: { SUPPORT: 700 } }),
    ).not.toThrow();
    expect(() =>
      rankWeightingConfigSchema.parse({ ...DEFAULT_CONFIG, k0ByRole: { SUPPORT: -1 } }),
    ).toThrow();
  });
});

describe('recommend: baseline prior per drafted role', () => {
  // One champion with a raw 60% record over 25,000 equivalent games.
  const baselines: BaselineTable = [[1, 'DIAMOND', 30, 50, 0.1, 50]];
  const winsE = 15000;
  const gamesE = 25000;
  const off = { ...DEFAULT_CONFIG, matchupEnabled: false };

  it.each(['TOP', 'SUPPORT'] as const)('scores a %s pick with that role prior', (role) => {
    const data = makeData({
      champions: [1],
      baselines,
      roleProb: asRoleProb({ '1': { [role]: 1 } }),
    });
    const result = recommend(makeInput({ userRole: role }), data, off, DEFAULT_RECOMMEND_CONFIG);
    expect(result.recommendations[0]?.score).toBeCloseTo(
      baselinePrior(winsE, gamesE, BASELINE_K0_BY_ROLE[role]),
      12,
    );
  });

  it('shrinks harder where champions differ least (TOP, k0 2000) than for SUPPORT (k0 700)', () => {
    const score = (role: Role): number => {
      const data = makeData({
        champions: [1],
        baselines,
        roleProb: asRoleProb({ '1': { [role]: 1 } }),
      });
      return (
        recommend(makeInput({ userRole: role }), data, off, DEFAULT_RECOMMEND_CONFIG)
          .recommendations[0]?.score ?? 0
      );
    };
    expect(BASELINE_K0_BY_ROLE.TOP).toBeGreaterThan(BASELINE_K0_BY_ROLE.SUPPORT);
    expect(score('TOP')).toBeGreaterThan(0.5);
    expect(score('TOP')).toBeLessThan(score('SUPPORT'));
  });

  it('keeps the champion order of the raw win rate when every champion has the same sample', () => {
    const rows: BaselineTable = [
      [1, 'DIAMOND', 30, 50, 0.1, 50],
      [2, 'DIAMOND', 28, 50, 0.1, 50],
      [3, 'DIAMOND', 26, 50, 0.1, 50],
    ];
    const data = makeData({
      champions: [1, 2, 3],
      baselines: rows,
      roleProb: asRoleProb({ '1': { TOP: 1 }, '2': { TOP: 1 }, '3': { TOP: 1 } }),
    });
    const result = recommend(makeInput({ userRole: 'TOP' }), data, off, DEFAULT_RECOMMEND_CONFIG);
    expect(result.recommendations.map((r) => r.championId)).toEqual([1, 2, 3]);
  });

  it('lets a thin sample be outranked by a well-sampled slightly lower one', () => {
    // Raw: champion 1 = 70% over 30 games; champion 2 = 55% over 20,000 games.
    // With k0 = 20 champion 1 won; with a strong prior the thin 70% is mostly noise.
    const rows: BaselineTable = [
      [1, 'DIAMOND', 21, 30, 30, 30],
      [2, 'DIAMOND', 11000, 20000, 20000, 20000],
    ];
    const roleProb = asRoleProb({ '1': { SUPPORT: 1 }, '2': { SUPPORT: 1 } });
    const data = makeData({ champions: [1, 2], baselines: rows, roleProb });
    const input = makeInput({ userRole: 'SUPPORT' });
    const old = recommend(
      input,
      data,
      { ...off, k0ByRole: undefined },
      DEFAULT_RECOMMEND_CONFIG,
    ).recommendations.map((r) => r.championId);
    const now = recommend(input, data, off, DEFAULT_RECOMMEND_CONFIG).recommendations.map(
      (r) => r.championId,
    );
    expect(old).toEqual([1, 2]);
    expect(now).toEqual([2, 1]);
  });
});
