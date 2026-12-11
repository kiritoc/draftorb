import { afterEach, describe, expect, it } from 'vitest';

import { pollLiveClientGame, type LcdCommand } from './live-client-client';
import { lcdChampionKey } from './live-client-map';

const CHAMPION_IDS = new Map([
  ['annie', 1],
  ['olaf', 2],
]);

const PLAYERS = [
  {
    championName: 'Olaf',
    team: 'ORDER',
    position: 'JUNGLE',
    level: 11,
    scores: { kills: 5, deaths: 2, assists: 7, creepScore: 80 },
    items: [{ itemID: 3020, count: 1, slot: 0 }],
  },
];

const OK_PAYLOAD = { state: 'ok', gameStats: { gameTime: 754 }, players: PLAYERS };

function commandReturning(payload: unknown): LcdCommand {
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

describe('pollLiveClientGame', () => {
  it('reports disabled outside the Tauri shell', async () => {
    const state = await pollLiveClientGame(commandReturning(OK_PAYLOAD));
    expect(state).toEqual({ kind: 'disabled' });
  });

  it('maps an ok payload into a snapshot', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLiveClientGame(commandReturning(OK_PAYLOAD), 8000, {
        championIdByKey: CHAMPION_IDS,
        localChampionId: 2,
      });
      expect(state.kind).toBe('snapshot');
      if (state.kind !== 'snapshot') return;
      expect(state.snapshot.gameTimeSeconds).toBe(754);
      expect(state.snapshot.localPlayerIdentified).toBe(true);
      expect(state.snapshot.gameState?.me.championId).toBe(2);
      expect(state.snapshot.gameState?.me.kills).toBe(5);
    } finally {
      restore();
    }
  });

  it('carries the scheme that answered (D-150) and omits it for older shells', async () => {
    const restore = fakeTauri();
    try {
      const https = await pollLiveClientGame(
        commandReturning({ ...OK_PAYLOAD, transport: 'https' }),
      );
      expect(https.kind === 'snapshot' ? https.transport : null).toBe('https');
      const legacy = await pollLiveClientGame(commandReturning(OK_PAYLOAD));
      expect(legacy.kind).toBe('snapshot');
      expect('transport' in legacy).toBe(false);
      const unknown = await pollLiveClientGame(
        commandReturning({ ...OK_PAYLOAD, transport: 'ftp' }),
      );
      expect(unknown).toEqual({ kind: 'error', message: 'lcd-bad-response' });
    } finally {
      restore();
    }
  });

  it('reports unavailable when the LCD server is not running', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLiveClientGame(
        commandReturning({ state: 'unavailable', reason: 'request-failed' }),
      );
      expect(state).toEqual({ kind: 'unavailable', reason: 'request-failed' });
    } finally {
      restore();
    }
  });

  it('reports disabled when the kill switch is off', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLiveClientGame(commandReturning({ state: 'disabled' }));
      expect(state).toEqual({ kind: 'disabled' });
    } finally {
      restore();
    }
  });

  it('errors on an unparseable command payload', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLiveClientGame(commandReturning({ nope: true }));
      expect(state).toEqual({ kind: 'error', message: 'lcd-bad-response' });
    } finally {
      restore();
    }
  });

  it('errors on a schema-mismatched players payload', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLiveClientGame(
        commandReturning({ state: 'ok', gameStats: {}, players: 'bad' }),
      );
      expect(state).toEqual({ kind: 'error', message: 'lcd-payload-invalid' });
    } finally {
      restore();
    }
  });

  it('turns a rejecting command into an error state', async () => {
    const restore = fakeTauri();
    try {
      const state = await pollLiveClientGame(async () => {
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
      const state = await pollLiveClientGame(() => new Promise(() => {}), 10);
      expect(state).toEqual({ kind: 'error', message: 'lcd-poll-timeout' });
    } finally {
      restore();
    }
  });

  it('exposes the champion-key helper contract for catalog consumers', () => {
    // Consumers build championIdByKey with lcdChampionKey over catalog names.
    expect(lcdChampionKey('Twisted Fate')).toBe('twistedfate');
    expect(CHAMPION_IDS.get(lcdChampionKey('Olaf'))).toBe(2);
  });
});
