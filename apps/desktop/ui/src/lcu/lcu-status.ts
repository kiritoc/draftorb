/**
 * Poll-state → status-view adapter (BL-041b / issue #98).
 *
 * Pure mapping from `LcuPollState` (one poll tick) plus the pick screen's
 * confirm flag to the small status line the UI renders. Every outcome —
 * disabled kill switch, client closed, timeout, degraded session — becomes
 * an explicit, non-blocking view; the manual draft path is never affected
 * (AC of #98).
 */

import type { LcuPollState } from './lcu-client';
import { strings } from '../strings';

export type LcuStatusKind =
  /** Kill switch off or outside the desktop shell. */
  | 'off'
  /** Client reachable but not in champ select (or session not live yet). */
  | 'waiting'
  /** Snapshot applied; fields mirror the client. */
  | 'connected'
  /** Snapshot applied but the local player could not be identified. */
  | 'degraded'
  /** Client unreachable / lockfile missing / typed failure. */
  | 'unavailable'
  /** Transport or parse failure on this side. */
  | 'error'
  /** User confirmed the draft; auto-fill is frozen. */
  | 'paused';

export interface LcuStatusView {
  readonly kind: LcuStatusKind;
  readonly text: string;
  /** Secondary detail (LCU reason/message); may be technical, shown small. */
  readonly detail?: string;
}

/**
 * Maps the latest poll state to the status line. `confirmed` only
 * relabels an active snapshot as paused — idle/unavailable states keep
 * their own honest description.
 */
export function describeLcuStatus(state: LcuPollState, confirmed = false): LcuStatusView {
  switch (state.kind) {
    case 'disabled':
      return { kind: 'off', text: strings.lcuStatusOff, detail: strings.lcuStatusOffHint };
    case 'idle':
      return { kind: 'waiting', text: strings.lcuStatusWaiting };
    case 'unavailable':
      return {
        kind: 'unavailable',
        text: strings.lcuStatusUnavailable,
        detail: state.message ?? state.reason,
      };
    case 'error':
      return { kind: 'error', text: strings.lcuStatusError, detail: state.message };
    case 'snapshot':
      if (confirmed) return { kind: 'paused', text: strings.lcuStatusPaused };
      return state.draft.userIdentified
        ? { kind: 'connected', text: strings.lcuStatusConnected }
        : { kind: 'degraded', text: strings.lcuStatusDegraded };
  }
}
