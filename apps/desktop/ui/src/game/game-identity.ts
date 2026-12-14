/**
 * Detects that the Live Client is now reporting a different game, so
 * per-game choices such as the focus highlight do not leak into the next
 * game. Pure.
 *
 * The Live Client API carries no game id (D-147: narrow endpoints, no
 * identifiers), so a game is recognised by what it shows:
 *
 * - out of game (reading off, or the client refuses connections, the same
 *   signal that already clears "which champion are you?"): the game ended;
 * - the clock went backwards: a game clock only moves forward;
 * - a champion of the previous roster is gone: champions never leave a
 *   game. New entries alone do not count, because the player list can fill
 *   in while the game loads.
 *
 * Two of these together cover back-to-back games even when a poll misses
 * the short out-of-game window between them. The "New game" button
 * remounts the Game screen, which resets everything anyway.
 */

import type { LcdPollState } from '../live-client/live-client-client';
import type { LcdGameSnapshot } from '../live-client/live-client-map';
import { isOutOfGame } from './game-status';

export interface GameIdentity {
  /** `team:championName` of every player the client listed. */
  readonly roster: readonly string[];
  readonly timeSeconds: number | null;
}

/** Clock jitter tolerated before "backwards" means another game. */
const CLOCK_TOLERANCE_SECONDS = 1;

export function gameIdentity(snapshot: LcdGameSnapshot): GameIdentity {
  return {
    roster: snapshot.players
      .filter((p) => p.championName !== null)
      .map((p) => `${p.team ?? ''}:${p.championName ?? ''}`)
      .sort(),
    timeSeconds: snapshot.gameTimeSeconds,
  };
}

/** True when `next` cannot be the same game as `previous`. */
export function isNewGame(previous: GameIdentity, next: GameIdentity): boolean {
  if (
    previous.timeSeconds !== null &&
    next.timeSeconds !== null &&
    next.timeSeconds < previous.timeSeconds - CLOCK_TOLERANCE_SECONDS
  ) {
    return true;
  }
  const now = new Set(next.roster);
  return previous.roster.some((entry) => !now.has(entry));
}

/**
 * Folds one poll into the tracked game: the identity to keep and whether
 * a new game started (per-game choices must reset). Transient errors keep
 * the previous identity, so a failed poll mid-game resets nothing.
 */
export function trackGame(
  previous: GameIdentity | null,
  state: LcdPollState,
): { readonly identity: GameIdentity | null; readonly newGame: boolean } {
  if (isOutOfGame(state)) return { identity: null, newGame: previous !== null };
  if (state.kind !== 'snapshot') return { identity: previous, newGame: false };
  const identity = gameIdentity(state.snapshot);
  return { identity, newGame: previous !== null && isNewGame(previous, identity) };
}
