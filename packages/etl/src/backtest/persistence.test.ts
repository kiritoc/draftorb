import { describe, expect, it } from 'vitest';
import type { Role } from '@draftorb/shared';
import { mulberry32 } from './draft';
import { runPersistenceTest, type PersistenceRow } from './persistence';

// D-161 item 10: does the estimate of a champion on earlier patches predict
// its win rate on the next closed patch? The data below is simulated with a
// known true spread, so the expected behaviour of the shrinkage is known.

const DIAMOND_SCORE = 6.5; // rank_score scale: 6.5 = DIAMOND (aggregate-shared)

interface Simulation {
  rows: PersistenceRow[];
  patchIndex: Map<string, number>;
  labels: string[];
}

/** One role, `champions` champions, `patches` patches, true spread `trueSd`. */
function simulate(options: {
  champions: number;
  patches: number;
  gamesPerChampionPerPatch: number;
  trueSd: number;
  role?: Role;
  seed?: number;
}): Simulation {
  const rand = mulberry32(options.seed ?? 7);
  const normal = (): number => {
    // Box-Muller from the seeded generator.
    const u = Math.max(rand(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  const effects = Array.from({ length: options.champions }, () => options.trueSd * normal());
  const labels = Array.from({ length: options.patches }, (_, i) => `16.${20 + i}`);
  const patchIndex = new Map(labels.map((label, i) => [label, i + 1]));
  const rows: PersistenceRow[] = [];
  let matchNumber = 0;
  for (const label of labels) {
    for (let champion = 0; champion < options.champions; champion += 1) {
      for (let g = 0; g < options.gamesPerChampionPerPatch; g += 1) {
        const win = rand() < 0.5 + (effects[champion] ?? 0) ? 1 : 0;
        rows.push({
          matchId: `EUW1_${(matchNumber += 1)}`,
          patch: label,
          championId: champion + 1,
          role: options.role ?? 'SUPPORT',
          win,
          matchRankScore: DIAMOND_SCORE,
          rankKnownCount: 5,
        });
      }
    }
  }
  return { rows, patchIndex, labels };
}

const GRID = [0, 20, 100, 300, 700, 1500, 3000];

describe('runPersistenceTest (D-161 item 10)', () => {
  const sim = simulate({
    champions: 100,
    patches: 6,
    gamesPerChampionPerPatch: 250,
    trueSd: 0.015,
  });
  const report = runPersistenceTest(sim.rows, {
    patchIndex: sim.patchIndex,
    k0Grid: GRID,
    resamples: 200,
  });
  const role = report.roles.find((r) => r.role === 'SUPPORT');

  it('tests only closed patches that have an earlier patch to learn from', () => {
    // 6 patches: the first has no past, the last is still open.
    expect(role?.testPatches).toEqual(sim.labels.slice(1, -1));
  });

  it('shows that raw win rates (k0 = 0) persist far less than one-for-one', () => {
    const raw = role?.byK0.find((r) => r.k0 === 0);
    expect(raw?.slope).not.toBeNull();
    expect(raw?.slope ?? 1).toBeLessThan(0.6);
  });

  it('finds a strong prior best, with a slope near one', () => {
    expect(role?.bestK0).not.toBeNull();
    expect(role?.bestK0 ?? 0).toBeGreaterThanOrEqual(300);
    const best = role?.byK0.find((r) => r.k0 === role.bestK0);
    expect(best?.slope ?? 0).toBeGreaterThan(0.6);
    expect(best?.slope ?? 9).toBeLessThan(1.6);
    // The weak prior of today (k0 = 20) predicts the next patch worse.
    const today = role?.byK0.find((r) => r.k0 === 20);
    expect(best?.mse ?? 1).toBeLessThan(today?.mse ?? 0);
  });

  it('reports a confidence interval around every slope', () => {
    for (const result of role?.byK0 ?? []) {
      if (result.slope === null) continue;
      expect(result.slopeCiLower).not.toBeNull();
      expect(result.slopeCiLower ?? 0).toBeLessThanOrEqual(result.slope);
      expect(result.slopeCiUpper ?? 0).toBeGreaterThanOrEqual(result.slope);
    }
  });

  it('is deterministic', () => {
    const again = runPersistenceTest(sim.rows, {
      patchIndex: sim.patchIndex,
      k0Grid: GRID,
      resamples: 200,
    });
    expect(JSON.stringify(again)).toBe(JSON.stringify(report));
  });
});

describe('runPersistenceTest edge cases', () => {
  it('reports insufficient data instead of a number when there is too little to test', () => {
    const sim = simulate({
      champions: 5,
      patches: 3,
      gamesPerChampionPerPatch: 30,
      trueSd: 0.01,
    });
    const report = runPersistenceTest(sim.rows, {
      patchIndex: sim.patchIndex,
      k0Grid: GRID,
      resamples: 50,
    });
    const role = report.roles.find((r) => r.role === 'SUPPORT');
    expect(role?.insufficientData).toBe(true);
    expect(role?.bestK0).toBeNull();
    expect(role?.byK0).toEqual([]);
  });

  it('ignores rows whose patch label is unknown', () => {
    const sim = simulate({
      champions: 40,
      patches: 4,
      gamesPerChampionPerPatch: 150,
      trueSd: 0.015,
    });
    const withStray: PersistenceRow[] = [
      ...sim.rows,
      {
        matchId: 'EUW1_X',
        patch: '99.99',
        championId: 1,
        role: 'SUPPORT',
        win: 1,
        matchRankScore: DIAMOND_SCORE,
        rankKnownCount: 5,
      },
    ];
    const a = runPersistenceTest(sim.rows, {
      patchIndex: sim.patchIndex,
      k0Grid: GRID,
      resamples: 50,
    });
    const b = runPersistenceTest(withStray, {
      patchIndex: sim.patchIndex,
      k0Grid: GRID,
      resamples: 50,
    });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('only reports the requested roles', () => {
    const sim = simulate({
      champions: 40,
      patches: 4,
      gamesPerChampionPerPatch: 150,
      trueSd: 0.015,
      role: 'TOP',
    });
    const report = runPersistenceTest(sim.rows, {
      patchIndex: sim.patchIndex,
      k0Grid: GRID,
      resamples: 50,
      roles: ['SUPPORT'],
    });
    expect(report.roles.map((r) => r.role)).toEqual(['SUPPORT']);
    expect(report.roles[0]?.insufficientData).toBe(true);
  });
});
