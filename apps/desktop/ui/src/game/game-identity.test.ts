import { describe, expect, it } from 'vitest';

import type { LcdPollState } from '../live-client/live-client-client';
import { mapLcdGame } from '../live-client/live-client-map';
import { gameIdentity, isNewGame, trackGame } from './game-identity';
import { LOOKUP, PLAYERS, snapshotOf } from './test-fixtures';

function snapshotAt(gameTime: number, players: unknown = PLAYERS) {
  const snapshot = mapLcdGame({ gameTime }, players, { championIdByKey: LOOKUP });
  if (snapshot === null) throw new Error('fixture payload did not map');
  return snapshot;
}

const poll = (gameTime: number, players: unknown = PLAYERS): LcdPollState => ({
  kind: 'snapshot',
  snapshot: snapshotAt(gameTime, players),
});

describe('isNewGame', () => {
  it('keeps the same game while the clock moves on and items change', () => {
    const later = PLAYERS.map((p, i) => (i === 0 ? { ...p, items: [] } : p));
    expect(isNewGame(gameIdentity(snapshotAt(600)), gameIdentity(snapshotAt(660, later)))).toBe(
      false,
    );
  });

  it('sees a new game when the clock goes backwards', () => {
    expect(isNewGame(gameIdentity(snapshotAt(1500)), gameIdentity(snapshotAt(30)))).toBe(true);
  });

  it('sees a new game when a champion of the roster is gone', () => {
    const other = PLAYERS.map((p, i) => (i === 2 ? { ...p, championName: 'Wukong' } : p));
    expect(isNewGame(gameIdentity(snapshotAt(600)), gameIdentity(snapshotAt(900, other)))).toBe(
      true,
    );
  });

  it('does not reset while the player list fills in during loading', () => {
    const partial = PLAYERS.slice(0, 2);
    expect(isNewGame(gameIdentity(snapshotAt(5, partial)), gameIdentity(snapshotAt(6)))).toBe(
      false,
    );
  });
});

describe('trackGame (focus reset)', () => {
  it('never resets on the first snapshot of the screen', () => {
    const tracked = trackGame(null, poll(600));
    expect(tracked.newGame).toBe(false);
    expect(tracked.identity).toEqual(gameIdentity(snapshotOf()));
  });

  it('resets when the game ends (out of game), then not again', () => {
    const first = trackGame(null, poll(600));
    const ended = trackGame(first.identity, { kind: 'disabled' });
    expect(ended).toEqual({ identity: null, newGame: true });
    const idle: LcdPollState = { kind: 'unavailable', reason: 'request-failed' };
    expect(trackGame(ended.identity, idle).newGame).toBe(false);
    expect(trackGame(null, poll(10)).newGame).toBe(false);
  });

  it('resets on back-to-back games seen without an out-of-game poll', () => {
    const first = trackGame(null, poll(1800));
    expect(trackGame(first.identity, poll(20)).newGame).toBe(true);
  });

  it('keeps the game through a transient error', () => {
    const first = trackGame(null, poll(600));
    const failed = trackGame(first.identity, { kind: 'error', message: 'parse' });
    expect(failed).toEqual({ identity: first.identity, newGame: false });
    expect(trackGame(failed.identity, poll(605)).newGame).toBe(false);
  });
});
