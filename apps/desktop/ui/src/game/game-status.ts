/**
 * Live Client poll state -> game-screen status line (v3, D-147, D-150).
 *
 * Pure mapping, mirrors `lcu/lcu-status.ts`. Out of game the Rust command
 * reports `unavailable` / `request-failed` (connection refused on both
 * schemes): that is the normal idle state, shown as "waiting" without the
 * technical detail. The scheme that answered (HTTPS or HTTP) is shown on
 * the connected line so the owner can record which protocol real games use
 * (D-150 stays PROPOSED until then).
 */

import type { LcdPollState } from '../live-client/live-client-client';
import { strings } from '../strings';

export type GameStatusKind =
  /** Kill switch off or outside the desktop shell. */
  | 'off'
  /** No game running (the LCD server refuses connections). */
  | 'waiting'
  /** In game, local player identified: advice can run. */
  | 'connected'
  /** In game, but the local player is not identified yet. */
  | 'unidentified'
  /** The game answered with something unreadable. */
  | 'unavailable'
  /** Transport or parse failure on this side. */
  | 'error';

export interface GameStatusView {
  readonly kind: GameStatusKind;
  readonly text: string;
  /** Secondary detail (reason/message); technical, shown small. */
  readonly detail?: string;
}

/** `unavailable` reasons that only mean "no game right now". */
const IDLE_REASONS: ReadonlySet<string> = new Set(['request-failed', 'busy']);

/**
 * True when the poll says no game is running (reading off, or the LCD
 * server refuses connections): per-game answers such as "which champion
 * are you?" must not leak into the next game. Errors and unreadable
 * answers do not count, so a transient failure mid-game keeps them.
 */
export function isOutOfGame(state: LcdPollState): boolean {
  return (
    state.kind === 'disabled' || (state.kind === 'unavailable' && IDLE_REASONS.has(state.reason))
  );
}

export function describeGameStatus(state: LcdPollState): GameStatusView {
  switch (state.kind) {
    case 'disabled':
      return { kind: 'off', text: strings.gameStatusOff, detail: strings.gameStatusOffHint };
    case 'unavailable':
      return IDLE_REASONS.has(state.reason)
        ? { kind: 'waiting', text: strings.gameStatusWaiting }
        : {
            kind: 'unavailable',
            text: strings.gameStatusUnreadable,
            detail: state.message ?? state.reason,
          };
    case 'error':
      return { kind: 'error', text: strings.gameStatusError, detail: state.message };
    case 'snapshot':
      return state.snapshot.localPlayerIdentified
        ? { kind: 'connected', text: strings.gameStatusConnected(state.transport) }
        : { kind: 'unidentified', text: strings.gameStatusUnidentified };
  }
}
