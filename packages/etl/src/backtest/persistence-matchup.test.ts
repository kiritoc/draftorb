import { describe, expect, it } from 'vitest';
import { mulberry32 } from './draft';
import {
  runMatchupPersistenceTest,
  type MatchupMatch,
  type MatchupPersistenceReport,
} from './persistence-matchup';

// Matchup counterpart of the champion persistence test: does a matchup
// cell's estimate from earlier patches predict its win rate on the next
// closed patch, and which prior strength k / kLane shrinks best?

const DIAMOND_SCORE = 6.5; // rank_score scale: 6.5 = DIAMOND (aggregate-shared)

const ALLY_SUPPORTS = [1, 2, 3, 4, 5, 6];
const ENEMY_SUPPORTS = [101, 102, 103, 104];
const PATCHES = ['16.20', '16.21', '16.22', '16.23', '16.24'];

/** Small persistent champion effect so the baseline prior has something to learn. */
function championEffect(championId: number): number {
  return (((championId * 37) % 7) - 3) * 0.004;
}

/** Persistent (ally support, enemy support) interaction, in [-0.04, 0.04]. */
function pairEffect(allyIndex: number, enemyIndex: number): number {
  return (((allyIndex * 7 + enemyIndex * 13) % 11) - 5) * 0.008;
}

function roster(allyIndex: number, enemyIndex: number, winA: number) {
  const p = (
    teamId: number,
    championId: number,
    role: 'TOP' | 'JUNGLE' | 'MID' | 'ADC' | 'SUPPORT',
    win: number,
  ) => ({ teamId, championId, role, win });
  return [
    p(1, ALLY_SUPPORTS[allyIndex] ?? 1, 'SUPPORT', winA),
    p(1, 201, 'ADC', winA),
    p(1, 211, 'TOP', winA),
    p(1, 212, 'JUNGLE', winA),
    p(1, 213, 'MID', winA),
    p(2, ENEMY_SUPPORTS[enemyIndex] ?? 101, 'SUPPORT', 1 - winA),
    p(2, 202, 'ADC', 1 - winA),
    p(2, 221, 'TOP', 1 - winA),
    p(2, 222, 'JUNGLE', 1 - winA),
    p(2, 223, 'MID', 1 - winA),
  ];
}

interface Simulation {
  matches: MatchupMatch[];
  patchIndex: Map<string, number>;
}

/**
 * `gamesPerPatch` games per patch; (ally, enemy) support pairs cycle evenly.
 * `matchupEffects` false gives pure-noise cells (nothing persists).
 */
function simulate(options: {
  gamesPerPatch: number;
  matchupEffects: boolean;
  seed?: number;
}): Simulation {
  const rand = mulberry32(options.seed ?? 7);
  const patchIndex = new Map(PATCHES.map((label, i) => [label, i + 1]));
  const matches: MatchupMatch[] = [];
  for (const patch of PATCHES) {
    for (let g = 0; g < options.gamesPerPatch; g += 1) {
      const allyIndex = g % ALLY_SUPPORTS.length;
      const enemyIndex = Math.floor(g / ALLY_SUPPORTS.length) % ENEMY_SUPPORTS.length;
      const pair = options.matchupEffects ? pairEffect(allyIndex, enemyIndex) : 0;
      const pA = Math.min(
        0.9,
        Math.max(
          0.1,
          0.5 +
            championEffect(ALLY_SUPPORTS[allyIndex] ?? 1) -
            championEffect(ENEMY_SUPPORTS[enemyIndex] ?? 101) +
            pair,
        ),
      );
      matches.push({
        patch,
        rankScore: DIAMOND_SCORE,
        rankKnownCount: 5,
        participants: roster(allyIndex, enemyIndex, rand() < pA ? 1 : 0),
      });
    }
  }
  return { matches, patchIndex };
}

const GRID = [0, 40, 160, 640, 2560];
const BASE_OPTIONS = {
  kGrid: GRID,
  kLaneGrid: GRID,
  roles: ['SUPPORT'] as const,
  minTestNEff: 10,
  resamples: 100,
};

function group(report: MatchupPersistenceReport, role: string, name: string) {
  const r = report.roles.find((x) => x.role === role);
  const g = r?.groups.find((x) => x.group === name);
  if (g === undefined) throw new Error(`missing group ${role}/${name}`);
  return g;
}

describe('runMatchupPersistenceTest with persistent matchup effects', () => {
  const sim = simulate({ gamesPerPatch: 2000, matchupEffects: true });
  const report = runMatchupPersistenceTest(sim.matches, {
    ...BASE_OPTIONS,
    patchIndex: sim.patchIndex,
  });

  it('reports every cell family for the requested role', () => {
    expect(report.roles.map((r) => r.role)).toEqual(['SUPPORT']);
    const names = report.roles[0]?.groups.map((g) => g.group);
    expect(names).toEqual(['pair', 'lane', 'pairAlly', 'pairEnemy', 'laneVs', 'laneFull']);
  });

  it('finds a nonzero best prior for matchup cells', () => {
    for (const name of ['pairEnemy', 'laneVs', 'laneFull'] as const) {
      const g = group(report, 'SUPPORT', name);
      expect(g.insufficientData).toBe(false);
      expect(g.bestPrior).not.toBeNull();
      expect(g.bestPrior ?? 0).toBeGreaterThan(0);
    }
  });

  it('shrinks well at the best prior: slope near one, better MSE than k = 0', () => {
    const g = group(report, 'SUPPORT', 'laneVs');
    const best = g.byPrior.find((r) => r.prior === g.bestPrior);
    const raw = g.byPrior.find((r) => r.prior === 0);
    expect(best?.slope ?? 0).toBeGreaterThan(0.3);
    expect(best?.slope ?? 9).toBeLessThan(1.8);
    expect(best?.mse ?? 1).toBeLessThan(raw?.mse ?? 0);
  });

  it('tests only closed patches that have an earlier patch to learn from', () => {
    const g = group(report, 'SUPPORT', 'pairEnemy');
    // 5 patches: the first has no past, the last is still open.
    expect(g.testPatches).toEqual(PATCHES.slice(1, -1));
  });

  it('is deterministic', () => {
    const again = runMatchupPersistenceTest(sim.matches, {
      ...BASE_OPTIONS,
      patchIndex: sim.patchIndex,
    });
    expect(JSON.stringify(again)).toBe(JSON.stringify(report));
  });
});

describe('runMatchupPersistenceTest on pure-noise cells', () => {
  const sim = simulate({ gamesPerPatch: 2000, matchupEffects: false });
  const report = runMatchupPersistenceTest(sim.matches, {
    ...BASE_OPTIONS,
    patchIndex: sim.patchIndex,
  });

  it('prefers the strongest shrinkage when nothing persists', () => {
    for (const name of ['pairEnemy', 'laneVs'] as const) {
      const g = group(report, 'SUPPORT', name);
      expect(g.insufficientData).toBe(false);
      expect(g.bestPrior).toBe(Math.max(...GRID));
      expect(g.bestAtGridEdge).toBe(true);
    }
  });
});

describe('runMatchupPersistenceTest lane groups', () => {
  const sim = simulate({ gamesPerPatch: 1200, matchupEffects: true });
  const report = runMatchupPersistenceTest(sim.matches, {
    ...BASE_OPTIONS,
    roles: ['TOP', 'JUNGLE', 'SUPPORT'],
    patchIndex: sim.patchIndex,
  });

  it('emits no lane cells for 1v1 lane groups (TOP, JUNGLE)', () => {
    for (const role of ['TOP', 'JUNGLE'] as const) {
      const r = report.roles.find((x) => x.role === role);
      for (const name of ['lane', 'laneVs', 'laneFull'] as const) {
        const g = r?.groups.find((x) => x.group === name);
        expect(g?.insufficientData).toBe(true);
        expect(g?.points).toBe(0);
      }
      // Pairs still exist for solo-lane roles.
      const pair = r?.groups.find((x) => x.group === 'pair');
      expect(pair?.insufficientData).toBe(false);
    }
  });
});

describe('runMatchupPersistenceTest edge cases', () => {
  it('reports insufficient data on an empty input', () => {
    const report = runMatchupPersistenceTest([], {
      ...BASE_OPTIONS,
      patchIndex: new Map(PATCHES.map((label, i) => [label, i + 1])),
    });
    for (const role of report.roles) {
      for (const g of role.groups) {
        expect(g.insufficientData).toBe(true);
        expect(g.byPrior).toEqual([]);
        expect(g.bestPrior).toBeNull();
      }
    }
  });

  it('ignores matches whose patch label is unknown', () => {
    const sim = simulate({ gamesPerPatch: 800, matchupEffects: true });
    const stray: MatchupMatch = {
      patch: '99.99',
      rankScore: DIAMOND_SCORE,
      rankKnownCount: 5,
      participants: roster(0, 0, 1),
    };
    const a = runMatchupPersistenceTest(sim.matches, {
      ...BASE_OPTIONS,
      patchIndex: sim.patchIndex,
    });
    const b = runMatchupPersistenceTest([...sim.matches, stray], {
      ...BASE_OPTIONS,
      patchIndex: sim.patchIndex,
    });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
});
