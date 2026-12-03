import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LcdPollState } from './live-client-client';
import { createLiveClientPoller } from './live-client-poller';

const SNAPSHOT: LcdPollState = {
  kind: 'snapshot',
  snapshot: {
    gameTimeSeconds: 10,
    players: [],
    unmappedChampionNames: [],
    localPlayerIndex: null,
    localPlayerIdentified: false,
    gameState: null,
  },
};
const UNAVAILABLE: LcdPollState = { kind: 'unavailable', reason: 'request-failed' };

afterEach(() => {
  vi.useRealTimers();
});

type State = LcdPollState;

describe('createLiveClientPoller', () => {
  it('emits disabled without calling the poll when the flag is off', async () => {
    const poll = vi.fn(async () => SNAPSHOT);
    const states: LcdPollState[] = [];
    const poller = createLiveClientPoller({
      isEnabled: () => false,
      onState: (s) => states.push(s),
      poll,
    });
    const state = await poller.pollOnce();
    expect(state).toEqual({ kind: 'disabled' });
    expect(poll).not.toHaveBeenCalled();
    expect(states).toEqual([{ kind: 'disabled' }]);
  });

  it('forwards poll results to onState', async () => {
    const states: LcdPollState[] = [];
    const poller = createLiveClientPoller({
      isEnabled: () => true,
      onState: (s) => states.push(s),
      poll: async () => SNAPSHOT,
    });
    const state = await poller.pollOnce();
    expect(state).toBe(SNAPSHOT);
    expect(states).toEqual([SNAPSHOT]);
  });

  it('does not overlap polls while one is in flight', async () => {
    let release: ((s: LcdPollState) => void) | undefined;
    const poll = vi.fn(
      () =>
        new Promise<LcdPollState>((resolve) => {
          release = resolve;
        }),
    );
    const poller = createLiveClientPoller({ isEnabled: () => true, onState: () => {}, poll });
    const first = poller.pollOnce();
    const second = await poller.pollOnce();
    expect(second).toEqual({ kind: 'unavailable', reason: 'busy' });
    expect(poll).toHaveBeenCalledTimes(1);
    release?.(SNAPSHOT);
    expect(await first).toBe(SNAPSHOT);
  });

  it('converts a throwing poll into an error state', async () => {
    const states: LcdPollState[] = [];
    const poller = createLiveClientPoller({
      isEnabled: () => true,
      onState: (s) => states.push(s),
      poll: async () => {
        throw new Error('boom');
      },
    });
    const state = await poller.pollOnce();
    expect(state).toEqual({ kind: 'error', message: 'boom' });
  });

  it('backs off on consecutive failures and resets on a snapshot', async () => {
    vi.useFakeTimers();
    let outcome: LcdPollState = UNAVAILABLE;
    const poll = vi.fn(async () => outcome);
    const poller = createLiveClientPoller({
      isEnabled: () => true,
      onState: () => {},
      intervalMs: 1000,
      maxBackoffMs: 5000,
      poll,
    });
    poller.start();
    await vi.advanceTimersByTimeAsync(0); // tick 1: unavailable (failures=1)
    expect(poll).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000); // tick 2 at +2s: unavailable (failures=2)
    expect(poll).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3000); // no tick yet: next delay is 4s
    expect(poll).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1000); // tick 3 at +4s (failures=3 -> 5s cap)
    expect(poll).toHaveBeenCalledTimes(3);
    outcome = SNAPSHOT;
    await vi.advanceTimersByTimeAsync(5000); // tick 4 at +5s: snapshot -> failures reset
    expect(poll).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(1000); // tick 5 back on the 1s cadence
    expect(poll).toHaveBeenCalledTimes(5);
    poller.stop();
  });

  it('polls immediately on start and keeps the base cadence on success', async () => {
    vi.useFakeTimers();
    const poll = vi.fn(async () => SNAPSHOT);
    const poller = createLiveClientPoller({
      isEnabled: () => true,
      onState: () => {},
      intervalMs: 1000,
      poll,
    });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(poll).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(poll).toHaveBeenCalledTimes(4);
    poller.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(poll).toHaveBeenCalledTimes(4);
  });

  it('re-reads isEnabled on every tick', async () => {
    vi.useFakeTimers();
    let enabled = false;
    const poll = vi.fn(async () => SNAPSHOT);
    const states: LcdPollState[] = [];
    const poller = createLiveClientPoller({
      isEnabled: () => enabled,
      onState: (s) => states.push(s),
      intervalMs: 1000,
      poll,
    });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(poll).not.toHaveBeenCalled();
    enabled = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(poll).toHaveBeenCalledTimes(1);
    enabled = false;
    await vi.advanceTimersByTimeAsync(1000);
    expect(poll).toHaveBeenCalledTimes(1);
    expect(states[states.length - 1]).toEqual({ kind: 'disabled' });
    poller.stop();
  });

  it('restart during an in-flight poll keeps a single chain (B-144)', async () => {
    vi.useFakeTimers();
    let releaseFirst: ((s: LcdPollState) => void) | undefined;
    let calls = 0;
    const poll = vi.fn(() => {
      calls += 1;
      if (calls === 1) {
        return new Promise<LcdPollState>((resolve) => {
          releaseFirst = resolve;
        });
      }
      return Promise.resolve(SNAPSHOT);
    });
    const poller = createLiveClientPoller({
      isEnabled: () => true,
      onState: () => {},
      poll,
      intervalMs: 1000,
    });
    poller.start();
    poller.stop();
    poller.start();
    await vi.advanceTimersByTimeAsync(500);
    releaseFirst?.(SNAPSHOT);
    const before = poll.mock.calls.length;
    await vi.advanceTimersByTimeAsync(3000);
    expect(poll.mock.calls.length - before).toBe(3);
    poller.stop();
  });

  it('drops a pending result when the kill switch turns off (B-164)', async () => {
    let release: ((s: State) => void) | undefined;
    let enabled = true;
    const states: State[] = [];
    const poller = createLiveClientPoller({
      isEnabled: () => enabled,
      onState: (s) => states.push(s),
      poll: () =>
        new Promise<State>((resolve) => {
          release = resolve;
        }),
    });
    const pending = poller.pollOnce();
    enabled = false;
    release?.(SNAPSHOT);
    expect(await pending).toEqual({ kind: 'disabled' });
    expect(states).toEqual([{ kind: 'disabled' }]);
  });

  it('does not deliver a pending result after stop() (B-164)', async () => {
    let release: ((s: State) => void) | undefined;
    const states: State[] = [];
    const poller = createLiveClientPoller({
      isEnabled: () => true,
      onState: (s) => states.push(s),
      poll: () =>
        new Promise<State>((resolve) => {
          release = resolve;
        }),
    });
    const pending = poller.pollOnce();
    poller.stop();
    release?.(SNAPSHOT);
    await pending;
    expect(states).toEqual([]);
  });
});
