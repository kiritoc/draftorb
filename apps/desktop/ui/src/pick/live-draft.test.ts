import { describe, expect, it } from 'vitest';

import type { LcuPollState } from '../lcu/lcu-client';
import type { LcuDraftSnapshot } from '../lcu/lcu-map';
import { deriveLiveDraft, liveDraftKey, liveDraftToTargets } from './live-draft';

function snapshotState(overrides: Partial<LcuDraftSnapshot> = {}): LcuPollState {
  return {
    kind: 'snapshot',
    phase: 'ChampSelect',
    draft: {
      sessionStatus: 'CHOOSING',
      phase: 'ChampSelect',
      userIdentified: true,
      userRole: null,
      userChampionId: null,
      allies: [],
      enemies: [],
      bans: [],
      ...overrides,
    },
  };
}

describe('deriveLiveDraft', () => {
  it('is null for every non-snapshot state and for null', () => {
    expect(deriveLiveDraft(null)).toBeNull();
    expect(deriveLiveDraft({ kind: 'disabled' })).toBeNull();
    expect(deriveLiveDraft({ kind: 'idle', phase: 'Lobby' })).toBeNull();
    expect(deriveLiveDraft({ kind: 'unavailable', reason: 'no-lockfile' })).toBeNull();
    expect(deriveLiveDraft({ kind: 'error', message: 'x' })).toBeNull();
  });

  it('is null when the local player is not identified (not in a usable draft)', () => {
    expect(deriveLiveDraft(snapshotState({ userIdentified: false }))).toBeNull();
  });

  it('cannot derive the position or the first-picking team from this snapshot', () => {
    const live = deriveLiveDraft(snapshotState());
    expect(live?.userPosition).toBeNull();
    expect(live?.playerTeamFirst).toBeNull();
  });

  it('pads allies to 4 and enemies to 5 empty slots', () => {
    const live = deriveLiveDraft(snapshotState());
    expect(live?.allies).toHaveLength(4);
    expect(live?.enemies).toHaveLength(5);
    expect(live?.allies.every((slot) => slot.championId === null && slot.role === null)).toBe(true);
  });

  it('counts a non-zero champion (ally, enemy, user) and leaves absent ones null', () => {
    const live = deriveLiveDraft(
      snapshotState({
        userChampionId: 412,
        allies: [{ championId: 86 }, { championId: null }],
        enemies: [{ championId: 91 }, { championId: null }],
      }),
    );
    expect(live?.user.championId).toBe(412);
    expect(live?.allies.map((slot) => slot.championId)).toEqual([86, null, null, null]);
    expect(live?.enemies.map((slot) => slot.championId)).toEqual([91, null, null, null, null]);
  });

  it('keeps roles on the user and allies only; enemy roles are always null', () => {
    const live = deriveLiveDraft(
      snapshotState({
        userRole: 'SUPPORT',
        allies: [{ championId: 86, role: 'TOP' }, { championId: 11 }],
        enemies: [{ championId: 91, role: 'MID' }],
      }),
    );
    expect(live?.user.role).toBe('SUPPORT');
    expect(live?.allies.map((slot) => slot.role)).toEqual(['TOP', null, null, null]);
    expect(live?.enemies.every((slot) => slot.role === null)).toBe(true);
  });
});

describe('liveDraftToTargets', () => {
  it('puts ordinal allies into 0..3 and the user champion into userChampionId', () => {
    const live = deriveLiveDraft(
      snapshotState({
        userChampionId: 412,
        userRole: 'SUPPORT',
        allies: [
          { championId: 1, role: 'TOP' },
          { championId: 2, role: 'JUNGLE' },
          { championId: 4, role: 'ADC' },
          { championId: 5, role: 'MID' },
        ],
        enemies: [{ championId: 9 }, { championId: 8 }],
      }),
    );
    if (live === null) throw new Error('expected a live draft');
    const targets = liveDraftToTargets(live);
    expect(targets.userChampionId).toBe(412);
    expect(targets.allyChampionIds).toEqual([1, 2, 4, 5]);
    expect(targets.enemyChampionIds).toEqual([9, 8, null, null, null]);
    expect(targets.roleByTarget).toEqual([
      'SUPPORT',
      'TOP',
      'JUNGLE',
      'ADC',
      'MID',
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});

describe('liveDraftKey', () => {
  it('is empty without a live draft and stable across identical polls', () => {
    expect(liveDraftKey(null)).toBe('');
    const a = deriveLiveDraft(snapshotState({ userChampionId: 1 }));
    const b = deriveLiveDraft(snapshotState({ userChampionId: 1 }));
    expect(liveDraftKey(a)).toBe(liveDraftKey(b));
    expect(liveDraftKey(a)).not.toBe(liveDraftKey(deriveLiveDraft(snapshotState())));
  });
});
