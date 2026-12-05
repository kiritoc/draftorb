/**
 * What allies and enemies do to the ranking (D-097, D-133), pinned through the
 * same `runRecommend` call the pick screen makes. With matchup layers on, a
 * pick moves the scores; with them off (no validated backtest) or for a
 * minimal role, the ranking is champion statistics only and a pick just
 * removes that champion from the list. The pick screen says so in a notice.
 */

import { describe, expect, it } from 'vitest';

import type { ChampionRoleProbabilities, DraftInput, RecommendData, Role } from '@draftorb/shared';

import { runRecommend } from './run-recommend';

const champions = [1, 2, 3, 4, 5, 6];

/** Supports 1, 2, 3, 6 and ADCs 4, 5; 1 pairs strongly with ally 4, 2 counters enemy 5. */
function data(): RecommendData {
  const roleProb = {
    '1': { SUPPORT: 1 },
    '2': { SUPPORT: 1 },
    '3': { SUPPORT: 1 },
    '4': { ADC: 1 },
    '5': { ADC: 1 },
    '6': { SUPPORT: 1 },
  } as ChampionRoleProbabilities;
  return {
    baselines: champions.map((id) => [id, 'DIAMOND', 30, 50, 0.1, 50]),
    allyPairs: [[1, 4, 'ADC', 'DIAMOND', 450, 500, 50]],
    enemyPairs: [[2, 5, 'ADC', 'DIAMOND', 450, 500, 50]],
    laneVs: [],
    laneFull: [],
    roleProb,
    tags: {},
    championIds: champions,
  };
}

function input(allies: number[], enemies: number[], userRole: Role): DraftInput {
  return {
    userRank: 'DIAMOND',
    userRole,
    allies: allies.map((championId) => ({ championId })),
    enemies: enemies.map((championId) => ({ championId })),
    blindPick: false,
  };
}

function scores(
  allies: number[],
  enemies: number[],
  matchupConfig: { enabled: true; shrinkK: number } | null,
  userRole: Role = 'SUPPORT',
): Map<number, number> {
  const output = runRecommend(input(allies, enemies, userRole), data(), matchupConfig);
  return new Map(output.recommendations.map((rec) => [rec.championId, rec.score]));
}

describe('draft influence on the ranking', () => {
  const on = { enabled: true as const, shrinkK: 0 };

  it('with matchup layers on, an ally changes the score of the champion that pairs with it', () => {
    const before = scores([], [], on);
    const after = scores([4], [], on);
    expect(after.get(1) ?? 0).toBeGreaterThan((before.get(1) ?? 0) + 0.1);
  });

  it('with matchup layers on, an enemy changes the score of the champion that counters it', () => {
    const before = scores([], [], on);
    const after = scores([], [5], on);
    expect(after.get(2) ?? 0).toBeGreaterThan(before.get(2) ?? 0);
  });

  it('with matchup layers off, allies and enemies leave every score unchanged', () => {
    const before = scores([], [], null);
    const after = scores([4], [5], null);
    for (const [championId, score] of after) expect(score).toBe(before.get(championId));
  });

  it('with matchup layers off, a picked champion only leaves the candidate list', () => {
    const before = scores([], [], null);
    const after = scores([], [6], null);
    expect(before.has(6)).toBe(true);
    expect(after.has(6)).toBe(false);
  });
});

describe('the four lists of the pick screen (general and matchup, all champions and pool)', () => {
  const pool = [1, 2];
  function lists(matchupConfig: { enabled: true; shrinkK: number } | null) {
    return runRecommend({ ...input([4], [5], 'SUPPORT'), pool }, data(), matchupConfig);
  }
  const byId = (recs: readonly { championId: number; score: number }[]) =>
    new Map(recs.map((rec) => [rec.championId, rec.score]));

  it('gives each ranking its own all-champions list and its own pool list', () => {
    const general = lists(null);
    const matchup = lists({ enabled: true, shrinkK: 0 });
    for (const output of [general, matchup]) {
      expect(output.recommendations.length).toBeGreaterThan(0);
      expect(output.poolRecommendations.map((rec) => rec.championId).sort()).toEqual(pool);
    }
  });

  it('shows the draft only in the matchup lists: the general lists ignore allies and enemies', () => {
    const general = lists(null);
    const matchup = lists({ enabled: true, shrinkK: 0 });
    const alone = runRecommend({ ...input([], [], 'SUPPORT'), pool }, data(), null);
    // General: pool scores equal the draft-free ones.
    expect(byId(general.poolRecommendations)).toEqual(byId(alone.poolRecommendations));
    // Matchup: the pool champion that pairs with ally 4 / counters enemy 5 moves.
    expect(byId(matchup.poolRecommendations).get(1)).toBeGreaterThan(
      byId(general.poolRecommendations).get(1) ?? 0,
    );
    expect(byId(matchup.poolRecommendations).get(2)).toBeGreaterThan(
      byId(general.poolRecommendations).get(2) ?? 0,
    );
  });
});
