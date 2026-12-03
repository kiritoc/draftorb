/**
 * Live Client poll loop (BL-042a / issue #99).
 *
 * Framework-free interval driver around `pollLiveClientGame`, written for
 * the game screen (BL-043+) to consume: it creates one poller, feeds it
 * the `liveClientEnabled` setting and the local-player hints, and applies
 * `snapshot` states. It never throws and never overlaps polls — a stalled
 * command is cut by the client-side timeout.
 *
 * Backoff (owner constraint): the LCD server only exists during a game,
 * so `unavailable`/`error` results stretch the cadence exponentially up
 * to `maxBackoffMs` instead of busy-looping on a dead port; the first
 * `snapshot` resets it to `intervalMs`.
 */

import { pollLiveClientGame, type LcdPollState } from './live-client-client';
import type { LcdMapOptions } from './live-client-map';

export const DEFAULT_LIVE_CLIENT_POLL_INTERVAL_MS = 2000;
export const DEFAULT_LIVE_CLIENT_MAX_BACKOFF_MS = 15000;

export interface LiveClientPollerOptions {
  /** Read on every tick so a settings change applies without a restart. */
  isEnabled: () => boolean;
  onState: (state: LcdPollState) => void;
  /** Base poll cadence; defaults to 2 s. */
  intervalMs?: number;
  /** Cap for the failure backoff; defaults to 15 s. */
  maxBackoffMs?: number;
  /** Per-poll cap forwarded to `pollLiveClientGame`. */
  timeoutMs?: number;
  /** Champion lookup + local-player hints forwarded to the mapper. */
  mapOptions?: LcdMapOptions;
  /** Injectable poll function for tests. */
  poll?: (timeoutMs?: number) => Promise<LcdPollState>;
}

export interface LiveClientPoller {
  start(): void;
  stop(): void;
  /** Runs one poll immediately (also used by tests). */
  pollOnce(): Promise<LcdPollState>;
}

export function createLiveClientPoller(options: LiveClientPollerOptions): LiveClientPoller {
  const intervalMs = options.intervalMs ?? DEFAULT_LIVE_CLIENT_POLL_INTERVAL_MS;
  const maxBackoffMs = options.maxBackoffMs ?? DEFAULT_LIVE_CLIENT_MAX_BACKOFF_MS;
  const poll =
    options.poll ?? ((t?: number) => pollLiveClientGame(undefined, t, options.mapOptions ?? {}));
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight = false;
  let failures = 0;
  let stopped = true;
  // Advanced by start() and stop(): a timer chain whose generation is stale
  // ends, so stop() then start() during a poll never forks a second chain (B-144).
  let generation = 0;

  /** Delay before the next tick given the consecutive-failure count. */
  const delayMs = (): number =>
    failures === 0 ? intervalMs : Math.min(intervalMs * 2 ** failures, maxBackoffMs);

  /** Records the outcome for backoff; `disabled` ticks are free, not failures. */
  const track = (state: LcdPollState): void => {
    if (state.kind === 'snapshot') {
      failures = 0;
    } else if (state.kind === 'unavailable' || state.kind === 'error') {
      failures += 1;
    }
  };

  const emit = (state: LcdPollState): LcdPollState => {
    track(state);
    options.onState(state);
    return state;
  };

  /** Delivers a finished poll unless stop()/start() ran meanwhile or the kill switch turned off (B-164). */
  const settle = (state: LcdPollState, gen: number): LcdPollState => {
    if (gen !== generation) return state;
    if (!options.isEnabled()) return emit({ kind: 'disabled' });
    return emit(state);
  };

  const pollOnce = async (): Promise<LcdPollState> => {
    if (!options.isEnabled()) return emit({ kind: 'disabled' });
    if (inFlight) return { kind: 'unavailable', reason: 'busy' };
    inFlight = true;
    const gen = generation;
    try {
      return settle(await poll(options.timeoutMs), gen);
    } catch (err) {
      // pollLiveClientGame never throws; this guards injected/test polls.
      return settle(
        { kind: 'error', message: err instanceof Error ? err.message : String(err) },
        gen,
      );
    } finally {
      inFlight = false;
    }
  };

  const tick = async (gen: number): Promise<void> => {
    if (stopped || gen !== generation) return;
    await pollOnce();
    if (stopped || gen !== generation) return;
    timer = setTimeout(() => {
      void tick(gen);
    }, delayMs());
  };

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      generation += 1;
      void tick(generation);
    },
    stop() {
      stopped = true;
      generation += 1;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    pollOnce,
  };
}
