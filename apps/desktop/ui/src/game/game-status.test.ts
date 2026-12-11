import { describe, expect, it } from 'vitest';

import { strings } from '../strings';
import { describeGameStatus, isOutOfGame } from './game-status';
import { snapshotOf } from './test-fixtures';

describe('describeGameStatus', () => {
  it('shows the Settings hint when reading is off', () => {
    expect(describeGameStatus({ kind: 'disabled' })).toEqual({
      kind: 'off',
      text: strings.gameStatusOff,
      detail: strings.gameStatusOffHint,
    });
  });

  it('treats a refused connection as "waiting for a game", without technical detail', () => {
    const view = describeGameStatus({
      kind: 'unavailable',
      reason: 'request-failed',
      message: 'https: LCD request failed; http: LCD request failed',
    });
    expect(view).toEqual({ kind: 'waiting', text: strings.gameStatusWaiting });
  });

  it('reports an unreadable answer with its reason', () => {
    expect(describeGameStatus({ kind: 'unavailable', reason: 'bad-playerlist-json' })).toEqual({
      kind: 'unavailable',
      text: strings.gameStatusUnreadable,
      detail: 'bad-playerlist-json',
    });
  });

  it('reports errors with their message', () => {
    expect(describeGameStatus({ kind: 'error', message: 'lcd-poll-timeout' }).kind).toBe('error');
  });

  it('names the scheme that answered once the local player is known (D-150)', () => {
    const view = describeGameStatus({
      kind: 'snapshot',
      snapshot: snapshotOf({ localChampionId: 40 }),
      transport: 'https',
    });
    expect(view.kind).toBe('connected');
    expect(view.text).toBe('Reading the game client (HTTPS)');
    const legacy = describeGameStatus({
      kind: 'snapshot',
      snapshot: snapshotOf({ localChampionId: 40 }),
    });
    expect(legacy.text).toBe('Reading the game client');
  });

  it('asks for the champion while the local player is unidentified', () => {
    const view = describeGameStatus({ kind: 'snapshot', snapshot: snapshotOf() });
    expect(view).toEqual({ kind: 'unidentified', text: strings.gameStatusUnidentified });
  });
});

describe('isOutOfGame', () => {
  it('is true only when reading is off or no game answers', () => {
    expect(isOutOfGame({ kind: 'disabled' })).toBe(true);
    expect(isOutOfGame({ kind: 'unavailable', reason: 'request-failed' })).toBe(true);
    expect(isOutOfGame({ kind: 'unavailable', reason: 'bad-gamestats-json' })).toBe(false);
    expect(isOutOfGame({ kind: 'error', message: 'lcd-poll-timeout' })).toBe(false);
    expect(isOutOfGame({ kind: 'snapshot', snapshot: snapshotOf() })).toBe(false);
  });
});
