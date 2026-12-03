import { afterEach, describe, expect, it } from 'vitest';

import { pollLcuChampSelect, type LcuCommand } from './lcu-client';

const SESSION = {
  status: 'CHOOSING',
  myTeam: [
    { championId: 81, assignedPosition: 'TOP', isPlayer: true },
    { championId: 64, assignedPosition: 'JUNGLE' },
  ],
  enemyTeam: [{ championId: 91, assignedPosition: 'TOP' }],
  actions: [{ type: 'ban', completed: true, championId: 777 }],
};

function commandReturning(payload: unknown): LcuCommand {
  return async () => payload;
}

/** Fakes the Tauri webview global so `isTauri()` returns true. */
function fakeTauri(): () => void {
  const globals = globalThis as Record<string, unknown>;
  const hadWindow = 'window' in globals;
  const previous = globals['window'];
  globals['window'] = { __TAURI_INTERNALS__: {} };
  return () => {
    if (hadWindow) globals['window'] = previous;
    else delete globals['window'];
  };
}

afterEach(() => {
  delete (globalThis as Record<string, unknown>)['window'];
});

describe('pollLcuChampSelect', () => {
  it('reports disabled outside the Tauri shell', async () => {
    const state = await pollLcuChampSelect(commandReturning({ state: 'ok' }));
    expect(state).toEqual({ kind: 'disabled' });
  });

  it('maps an ok snapshot into draft fields', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLcuChampSelect(
        commandReturning({ state: 'ok', phase: 'ChampSelect', session: SESSION }),
      );
      expect(state.kind).toBe('snapshot');
      if (state.kind !== 'snapshot') return;
      expect(state.phase).toBe('ChampSelect');
      expect(state.draft.userRole).toBe('TOP');
      expect(state.draft.userChampionId).toBe(81);
      expect(state.draft.allies).toEqual([{ championId: 64, role: 'JUNGLE' }]);
      expect(state.draft.enemies).toEqual([{ championId: 91, role: 'TOP' }]);
      expect(state.draft.bans).toEqual([777]);
    } finally {
      restore();
    }
  });

  it('maps a session with nested action groups to a snapshot (B-115)', async () => {
    const restore = fakeTauri();
    try {
      const nested = {
        ...SESSION,
        enemyTeam: undefined,
        theirTeam: [{ championId: 91, assignedPosition: 'top' }],
        actions: [[{ type: 'ban', completed: true, championId: 777 }], []],
      };
      const state = await pollLcuChampSelect(
        commandReturning({ state: 'ok', phase: 'ChampSelect', session: nested }),
      );
      expect(state.kind).toBe('snapshot');
      if (state.kind !== 'snapshot') return;
      expect(state.draft.enemies).toEqual([{ championId: 91, role: 'TOP' }]);
      expect(state.draft.bans).toEqual([777]);
    } finally {
      restore();
    }
  });

  it('reports idle when the client is up but not in champ select', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLcuChampSelect(
        commandReturning({ state: 'ok', phase: 'Lobby', session: null }),
      );
      expect(state).toEqual({ kind: 'idle', phase: 'Lobby' });
    } finally {
      restore();
    }
  });

  it('passes through unavailable reasons', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLcuChampSelect(
        commandReturning({ state: 'unavailable', reason: 'lockfile-missing' }),
      );
      expect(state).toEqual({ kind: 'unavailable', reason: 'lockfile-missing' });
    } finally {
      restore();
    }
  });

  it('reports disabled when the kill switch is off', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLcuChampSelect(commandReturning({ state: 'disabled' }));
      expect(state).toEqual({ kind: 'disabled' });
    } finally {
      restore();
    }
  });

  it('errors on an unparseable session payload', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLcuChampSelect(
        commandReturning({ state: 'ok', phase: 'ChampSelect', session: { myTeam: 'bad' } }),
      );
      expect(state).toEqual({ kind: 'error', message: 'lcu-session-invalid' });
    } finally {
      restore();
    }
  });

  it('errors on a malformed command payload', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLcuChampSelect(commandReturning({ nope: true }));
      expect(state).toEqual({ kind: 'error', message: 'lcu-bad-response' });
    } finally {
      restore();
    }
  });

  it('turns a rejecting command into an error state', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLcuChampSelect(async () => {
        throw new Error('ipc gone');
      });
      expect(state).toEqual({ kind: 'error', message: 'ipc gone' });
    } finally {
      restore();
    }
  });

  it('times out instead of hanging on a stalled command', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLcuChampSelect(() => new Promise(() => {}), 10);
      expect(state).toEqual({ kind: 'error', message: 'lcu-poll-timeout' });
    } finally {
      restore();
    }
  });
});
