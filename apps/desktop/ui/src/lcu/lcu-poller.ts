/**
 * LCU poll loop (BL-041a / issue #97).
 *
 * Framework-free interval driver around `pollLcuChampSelect`, written for
 * BL-041b (#98) to consume: the pick screen creates one poller, feeds it
 * the `lcuEnabled` setting, and applies `snapshot` states to the draft
 * slots. It never throws and never overlaps polls — a stalled command is
 * cut by the client-side timeout, and a skipped tick simply waits for the
 * next interval.
 */

import { pollLcuChampSelect, type LcuPollState } from './lcu-client';

export const DEFAULT_LCU_POLL_INTERVAL_MS = 2000;

export interface LcuPollerOptions {
  /** Read on every tick so a settings change applies without a restart. */
  isEnabled: () => boolean;
  onState: (state: LcuPollState) => void;
  /** Poll cadence; defaults to 2 s (champ select moves on human time). */
  intervalMs?: number;
  /** Per-poll cap forwarded to `pollLcuChampSelect`. */
  timeoutMs?: number;
  /** Injectable poll function for tests. */
  poll?: (timeoutMs?: number) => Promise<LcuPollState>;
}

export interface LcuPoller {
  start(): void;
  stop(): void;
  /** Runs one poll immediately (also used by tests). */
  pollOnce(): Promise<LcuPollState>;
}

export function createLcuPoller(options: LcuPollerOptions): LcuPoller {
  const intervalMs = options.intervalMs ?? DEFAULT_LCU_POLL_INTERVAL_MS;
  const poll = options.poll ?? ((t?: number) => pollLcuChampSelect(undefined, t));
  let timer: ReturnType<typeof setInterval> | null = null;
  let inFlight = false;
  // Advanced by stop(): a poll that resolves after it is not delivered (B-164).
  let generation = 0;

  const emit = (state: LcuPollState): LcuPollState => {
    options.onState(state);
    return state;
  };

  /** Delivers a finished poll unless stop() ran meanwhile or the kill switch turned off. */
  const settle = (state: LcuPollState, gen: number): LcuPollState => {
    if (gen !== generation) return state;
    if (!options.isEnabled()) return emit({ kind: 'disabled' });
    return emit(state);
  };

  const pollOnce = async (): Promise<LcuPollState> => {
    if (!options.isEnabled()) return emit({ kind: 'disabled' });
    if (inFlight) return { kind: 'disabled' };
    inFlight = true;
    const gen = generation;
    try {
      return settle(await poll(options.timeoutMs), gen);
    } catch (err) {
      // pollLcuChampSelect never throws; this guards injected/test polls.
      return settle(
        { kind: 'error', message: err instanceof Error ? err.message : String(err) },
        gen,
      );
    } finally {
      inFlight = false;
    }
  };

  return {
    start() {
      if (timer !== null) return;
      void pollOnce();
      timer = setInterval(() => {
        void pollOnce();
      }, intervalMs);
    },
    stop() {
      generation += 1;
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    },
    pollOnce,
  };
}
