import { describe, expect, it } from 'vitest';
import type { DraftInput, RecommendData } from '@draftorb/shared';
import type { ProfileLoad } from '../profile/profile-export';
import { makeProfile } from '../profile/test-fixtures';
import { buildPersonalList } from './personal-list';
import { runRecommend } from './run-recommend';

// SPECS §18.2-18.3, D-162 item 1: the personalized list ("<gameName>'s picks")
// blends the unchanged overall list with the profile's own results. It is a
// separate output and never changes the overall list.

const DAY_MS = 86_400_000;
// The fixture games are stamped on day 20000; evaluate one day later so the
// recency weights are close to one.
const NOW_MS = 20_001 * DAY_MS;

const data: RecommendData = {
  baselines: [
    [1, 'DIAMOND', 30, 50, 0.1, 50],
    [2, 'DIAMOND', 25, 50, 0.1, 50],
    [3, 'DIAMOND', 25, 50, 0.1, 50],
  ],
  allyPairs: [],
  enemyPairs: [],
  laneVs: [],
  laneFull: [],
  roleProb: { '1': { SUPPORT: 1 }, '2': { SUPPORT: 1 }, '3': { SUPPORT: 1 } },
  tags: {},
  championIds: [1, 2, 3],
};

const input: DraftInput = {
  userRank: 'DIAMOND',
  userRole: 'SUPPORT',
  allies: [],
  enemies: [],
  blindPick: false,
};

const recommendations = runRecommend(input, data, null).recommendations;

// Champion 2: ten wins in ten games as SUPPORT. Champion 3: one game only.
const profileLoad: ProfileLoad = {
  kind: 'loaded',
  profile: makeProfile([
    ...Array.from({ length: 10 }, () => ({ championId: 2, role: 'SUPPORT' as const, win: true })),
    { championId: 3, role: 'SUPPORT', win: true },
  ]),
};

const base = { profileLoad, draftInput: input, data, recommendations, nowMs: NOW_MS };

describe('buildPersonalList', () => {
  it('names the list after the profile owner and ranks champions the profile does well on', () => {
    const list = buildPersonalList({ ...base, userChampionId: null });
    expect(list?.gameName).toBe('KiriToc');
    expect(list?.error).toBeNull();
    const entries = list?.entries ?? [];
    expect(entries.map((entry) => entry.championId).sort()).toEqual([1, 2, 3]);
    // Ten wins in ten games lifts champion 2 above the overall leader (1).
    expect(entries[0]?.championId).toBe(2);
    expect(entries[0]?.insufficientData).toBe(false);
    expect(entries[0]?.profileWinRate).toBeGreaterThan(0.5);
    expect(entries.map((entry) => entry.rank)).toEqual([1, 2, 3]);
  });

  it('shows no percentage for a champion without enough games (D-075)', () => {
    const entry = buildPersonalList({ ...base, userChampionId: null })?.entries.find(
      (e) => e.championId === 3,
    );
    expect(entry?.insufficientData).toBe(true);
    expect(entry?.profileWinRate).toBeNull();
    expect(entry?.deltaVsBaselinePp).toBeNull();
  });

  it('leaves the champion already picked by the user out and closes the rank gap', () => {
    const list = buildPersonalList({ ...base, userChampionId: 2 });
    expect(list?.entries.map((entry) => entry.championId)).not.toContain(2);
    expect(list?.entries.map((entry) => entry.rank)).toEqual([1, 2]);
  });

  it('never touches the overall list it was given', () => {
    const before = JSON.stringify(recommendations);
    buildPersonalList({ ...base, userChampionId: null });
    expect(JSON.stringify(recommendations)).toBe(before);
  });

  it('is absent without a loaded profile, without data, or without an overall list', () => {
    expect(
      buildPersonalList({
        ...base,
        profileLoad: { kind: 'none', reason: 'missing' },
        userChampionId: null,
      }),
    ).toBeNull();
    expect(
      buildPersonalList({
        ...base,
        profileLoad: { kind: 'invalid', notice: 'x' },
        userChampionId: null,
      }),
    ).toBeNull();
    expect(buildPersonalList({ ...base, data: null, userChampionId: null })).toBeNull();
    expect(buildPersonalList({ ...base, recommendations: [], userChampionId: null })).toBeNull();
  });

  it('is absent for Mid and ADC, where the profile has no in-scope games (D-097, D-136)', () => {
    for (const userRole of ['MID', 'ADC'] as const) {
      expect(
        buildPersonalList({ ...base, draftInput: { ...input, userRole }, userChampionId: null }),
      ).toBeNull();
    }
  });

  it('reports an engine failure instead of throwing', () => {
    const list = buildPersonalList({
      ...base,
      data: {} as RecommendData,
      userChampionId: null,
    });
    expect(list?.entries).toEqual([]);
    expect(list?.error).not.toBeNull();
  });
});
