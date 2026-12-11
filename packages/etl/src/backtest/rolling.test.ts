import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG, DEFAULT_RECOMMEND_CONFIG, sigmoid } from '@draftorb/engine';

import {
  ROLLING_LAYERS,
  ROLLING_VARIANTS,
  bootstrapRatio,
  centeredPrediction,
  maskEnemies,
  pointSeed,
  rankKernelWeight,
  rollingVariantSetups,
  summarizePredictions,
  summarizeRolling,
  weightedCalibrationFit,
  type RollingLayer,
  type RollingPoint,
  type RollingVariant,
} from './rolling';
import { mulberry32 } from './draft';

const SUMMARY = {
  resamples: 200,
  confidenceLevel: 0.95,
  minGamesPerRole: 10,
  logLossTolerance: 0,
  seed: 7,
};

function point(overrides: Partial<RollingPoint> & { matchId: string }): RollingPoint {
  const pred = Object.fromEntries(ROLLING_VARIANTS.map((v) => [v, 0.5])) as Record<
    RollingVariant,
    number
  >;
  const flags = Object.fromEntries(ROLLING_VARIANTS.map((v) => [v, true])) as Record<
    RollingVariant,
    boolean
  >;
  const centeredLayer = Object.fromEntries(ROLLING_LAYERS.map((l) => [l, 0.5])) as Record<
    RollingLayer,
    number
  >;
  return {
    patch: '16.23',
    role: 'SUPPORT',
    win: 1,
    weight: 1,
    hiddenEnemies: 0,
    pred,
    scored: { ...flags },
    inTop: { ...flags },
    centeredModel: 0.5,
    centeredLayer,
    side: 0.5,
    ...overrides,
  };
}

describe('maskEnemies (D-161 item 3)', () => {
  const enemies = ['a', 'b', 'c', 'd', 'e'];

  it('is deterministic for a seed and keeps the visible order', () => {
    const first = maskEnemies(enemies, 1234, 5);
    expect(maskEnemies(enemies, 1234, 5)).toEqual(first);
    const positions = first.visible.map((e) => enemies.indexOf(e));
    expect(positions).toEqual([...positions].sort((x, y) => x - y));
    expect(first.visible.length + first.hidden).toBe(enemies.length);
  });

  it('hides 0 to 5 enemies, each count about equally often', () => {
    const counts = [0, 0, 0, 0, 0, 0];
    for (let seed = 0; seed < 6000; seed += 1) {
      const { hidden } = maskEnemies(enemies, pointSeed(seed, seed % 10), 5);
      counts[hidden] = (counts[hidden] ?? 0) + 1;
    }
    for (const count of counts) {
      expect(count).toBeGreaterThan(850);
      expect(count).toBeLessThan(1150);
    }
  });

  it('never hides more enemies than are known', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const { visible, hidden } = maskEnemies(['a', 'b'], seed, 5);
      expect(hidden).toBeLessThanOrEqual(2);
      expect(visible.length).toBe(2 - hidden);
    }
  });
});

describe('centeredPrediction (D-161 item 3: candidate-varying terms only)', () => {
  const eps = DEFAULT_CONFIG.eps;
  const without = new Map([
    [1, 0.5],
    [2, 0.52],
    [3, 0.48],
  ]);

  it('cancels a shift shared by every candidate', () => {
    const shift = 0.3;
    const withLayer = new Map(
      [...without].map(([c, p]) => [c, sigmoid(Math.log(p / (1 - p)) + shift)]),
    );
    expect(centeredPrediction(withLayer, without, 2, 0.4, eps)).toBeCloseTo(0.52, 10);
  });

  it('keeps the part of the shift that differs between candidates', () => {
    const withLayer = new Map([
      [1, sigmoid(0 + 0.1)],
      [2, sigmoid(Math.log(0.52 / 0.48) + 0.4)],
      [3, sigmoid(Math.log(0.48 / 0.52) + 0.1)],
    ]);
    // mean shift 0.2, pick shift 0.4: the pick keeps +0.2 log-odds.
    expect(centeredPrediction(withLayer, without, 2, 0.4, eps)).toBeCloseTo(
      sigmoid(Math.log(0.52 / 0.48) + 0.2),
      10,
    );
  });

  it('falls back to the prediction without the layer when the pick is unscored', () => {
    const withLayer = new Map([[1, 0.6]]);
    expect(centeredPrediction(withLayer, without, 2, 0.4, eps)).toBe(0.52);
    expect(centeredPrediction(withLayer, new Map(), 2, 0.4, eps)).toBe(0.4);
  });
});

describe('rankKernelWeight (D-161 item 8)', () => {
  it('weights a Diamond game 1 for a Diamond user and drops unknown or far-below games', () => {
    expect(rankKernelWeight(6.5, 'DIAMOND', DEFAULT_CONFIG)).toBeCloseTo(1, 10);
    expect(rankKernelWeight(7.2, 'DIAMOND', DEFAULT_CONFIG)).toBeLessThan(1);
    expect(rankKernelWeight(7.2, 'DIAMOND', DEFAULT_CONFIG)).toBeGreaterThan(0);
    expect(rankKernelWeight(2.0, 'DIAMOND', DEFAULT_CONFIG)).toBe(0);
    expect(rankKernelWeight(null, 'DIAMOND', DEFAULT_CONFIG)).toBe(0);
  });
});

describe('rollingVariantSetups (ablation)', () => {
  const setups = rollingVariantSetups(DEFAULT_CONFIG, DEFAULT_RECOMMEND_CONFIG);

  it('turns matchup layers off only for the baseline', () => {
    expect(setups.baseline.config.matchupEnabled).toBe(false);
    for (const variant of ROLLING_VARIANTS.filter((v) => v !== 'baseline')) {
      expect(setups[variant].config.matchupEnabled).toBe(true);
    }
  });

  it('removes one pair side through the draft influence and leaves the other', () => {
    const ally = setups['no-allyPairs'].config.influence.draft.SUPPORT;
    const enemy = setups['no-enemyPairs'].config.influence.draft.SUPPORT;
    expect(Object.values(ally.ally).every((cell) => cell === null || cell === 0)).toBe(true);
    expect(ally.enemy).toEqual(DEFAULT_CONFIG.influence.draft.SUPPORT.enemy);
    expect(Object.values(enemy.enemy).every((cell) => cell === 0)).toBe(true);
    expect(enemy.ally).toEqual(DEFAULT_CONFIG.influence.draft.SUPPORT.ally);
    // The shared default config is never mutated.
    expect(Object.values(DEFAULT_CONFIG.influence.draft.SUPPORT.enemy).some((c) => c !== 0)).toBe(
      true,
    );
  });

  it('removes comp and blind through their weights and lanes through their tables', () => {
    expect(setups['no-comp'].rc.wComp).toBe(0);
    expect(setups['no-blind'].rc.wBlind).toBe(0);
    const data = {
      laneVs: [[1]],
      laneFull: [[2]],
      allyPairs: [[3]],
    } as unknown as Parameters<(typeof setups)['no-lane']['data']>[0];
    const stripped = setups['no-lane'].data(data);
    expect(stripped.laneVs).toEqual([]);
    expect(stripped.laneFull).toEqual([]);
    expect(stripped.allyPairs).toEqual(data.allyPairs);
  });
});

describe('weightedCalibrationFit', () => {
  it('recovers the slope of an overconfident model', () => {
    const rand = mulberry32(42);
    const rows: Array<{ z: number; y: number; w: number }> = [];
    for (let i = 0; i < 20_000; i += 1) {
      const z = (rand() - 0.5) * 4;
      const y = rand() < sigmoid(0.4 * z) ? 1 : 0;
      rows.push({ z, y, w: 1 });
    }
    const fit = weightedCalibrationFit(rows);
    expect(fit).not.toBeNull();
    expect(fit?.slope).toBeGreaterThan(0.33);
    expect(fit?.slope).toBeLessThan(0.47);
  });

  it('returns null when there is nothing to fit', () => {
    expect(weightedCalibrationFit([])).toBeNull();
  });
});

describe('bootstrapRatio', () => {
  it('is reproducible and brackets the observed ratio', () => {
    const units = Array.from({ length: 50 }, (_, i) => ({ num: (i % 7) - 3, den: 1 + (i % 3) }));
    const a = bootstrapRatio(units, 300, 0.95, 11);
    expect(bootstrapRatio(units, 300, 0.95, 11)).toEqual(a);
    expect(a.ciLower).toBeLessThanOrEqual(a.estimate as number);
    expect(a.ciUpper).toBeGreaterThanOrEqual(a.estimate as number);
  });

  it('has no estimate without weight', () => {
    expect(bootstrapRatio([{ num: 0, den: 0 }], 10, 0.95, 1).estimate).toBeNull();
  });
});

describe('summarizePredictions (weighted)', () => {
  it('ignores points of weight 0 and weights the rest', () => {
    const points = [
      point({ matchId: 'a', win: 1, weight: 3 }),
      point({ matchId: 'b', win: 0, weight: 1 }),
      point({ matchId: 'c', win: 0, weight: 0 }),
    ];
    const summary = summarizePredictions(points, () => 0.5);
    expect(summary.meanActual).toBeCloseTo(0.75, 10);
    expect(summary.logLoss).toBeCloseTo(Math.log(2), 10);
    expect(summarizePredictions([], () => 0.5).logLoss).toBeNull();
  });
});

describe('summarizeRolling (D-161 items 4, 6, 7)', () => {
  /** n matches with one SUPPORT pick each; the candidate is better or worse than the reference. */
  function window(n: number, candidateBetter: boolean): RollingPoint[] {
    return Array.from({ length: n }, (_, i) => {
      const win = i % 2;
      const good = win === 1 ? 0.6 : 0.4;
      const bad = win === 1 ? 0.4 : 0.6;
      const candidate = candidateBetter ? good : bad;
      const base = point({ matchId: `m${i}`, win });
      return {
        ...base,
        centeredModel: candidate,
        centeredLayer: Object.fromEntries(ROLLING_LAYERS.map((l) => [l, candidate])) as Record<
          RollingLayer,
          number
        >,
        pred: { ...base.pred, full: candidate },
      };
    });
  }

  it('marks every comparison insufficient below the per-role game floor', () => {
    const summary = summarizeRolling(window(5, true), ['SUPPORT'], SUMMARY);
    expect(summary.sizeRulePassed).toBe(false);
    expect(summary.model.centered.status).toBe('insufficient');
    expect(summary.model.centered.activation).toBe('unchanged');
  });

  it('passes a clearly better candidate (still pending the sealed holdout)', () => {
    const summary = summarizeRolling(window(40, true), ['SUPPORT'], SUMMARY);
    expect(summary.sizes.SUPPORT?.matches).toBe(40);
    expect(summary.model.centered.status).toBe('pass');
    expect(summary.model.centered.activation).toBe('eligible-pending-sealed');
    expect(summary.layers.lane.status).toBe('pass');
  });

  it('turns off only on a negative estimate', () => {
    const summary = summarizeRolling(window(40, false), ['SUPPORT'], SUMMARY);
    expect(summary.model.centered.status).toBe('negative');
    expect(summary.model.centered.activation).toBe('turn-off');
  });

  it('reports equal predictions as inconclusive and counts hidden enemies', () => {
    const points = Array.from({ length: 40 }, (_, i) =>
      point({ matchId: `m${i}`, win: i % 2, hiddenEnemies: i % 6 }),
    );
    const summary = summarizeRolling(points, ['SUPPORT'], SUMMARY);
    expect(summary.model.centered.status).toBe('inconclusive');
    expect(summary.model.centered.activation).toBe('unchanged');
    expect(Object.keys(summary.hiddenEnemies).sort()).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(summary.differenceConsistency.slope).toBeNull();
  });

  it('measures agreement with the actual picks (item 6)', () => {
    const points = [
      point({ matchId: 'a' }),
      point({
        matchId: 'b',
        inTop: { ...point({ matchId: 'x' }).inTop, full: false },
      }),
    ];
    const summary = summarizeRolling(points, ['SUPPORT'], SUMMARY);
    expect(summary.variants.full.agreementTop).toBeCloseTo(0.5, 10);
    expect(summary.variants.baseline.agreementTop).toBeCloseTo(1, 10);
  });

  it('estimates a difference-consistency slope near 1 for honest differences', () => {
    const rand = mulberry32(5);
    const points: RollingPoint[] = [];
    for (let i = 0; i < 4000; i += 1) {
      const shift = (rand() - 0.5) * 0.2;
      const truth = 0.5 + shift;
      const win = rand() < truth ? 1 : 0;
      const base = point({ matchId: `m${i}`, win });
      points.push({ ...base, centeredModel: truth });
    }
    const summary = summarizeRolling(points, ['SUPPORT'], SUMMARY);
    expect(summary.differenceConsistency.slope).toBeGreaterThan(0.7);
    expect(summary.differenceConsistency.slope).toBeLessThan(1.3);
  });
});
