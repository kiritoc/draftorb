import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LcuPollState } from './lcu-client';
import { createLcuPoller } from './lcu-poller';

const SNAPSHOT: LcuPollState = { kind: 'idle', phase: 'Lobby' };

afterEach(() => {
  vi.useRealTimers();
});

type State = LcuPollState;

describe('createLcuPoller', () => {
  it('emits disabled without calling the poll when the flag is off', async () => {
    const poll = vi.fn(async () => SNAPSHOT);
    const states: LcuPollState[] = [];
    const poller = createLcuPoller({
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
    const states: LcuPollState[] = [];
    const poller = createLcuPoller({
      isEnabled: () => true,
      onState: (s) => states.push(s),
      poll: async () => SNAPSHOT,
    });
    const state = await poller.pollOnce();
    expect(state).toBe(SNAPSHOT);
    expect(states).toEqual([SNAPSHOT]);
  });

  it('does not overlap polls while one is in flight', async () => {
    let release: ((s: LcuPollState) => void) | undefined;
    const poll = vi.fn(
      () =>
        new Promise<LcuPollState>((resolve) => {
          release = resolve;
        }),
    );
    const poller = createLcuPoller({ isEnabled: () => true, onState: () => {}, poll });
    const first = poller.pollOnce();
    const second = await poller.pollOnce();
    expect(second).toEqual({ kind: 'disabled' });
    expect(poll).toHaveBeenCalledTimes(1);
    release?.(SNAPSHOT);
    expect(await first).toBe(SNAPSHOT);
  });

  it('converts a throwing poll into an error state', async () => {
    const states: LcuPollState[] = [];
    const poller = createLcuPoller({
      isEnabled: () => true,
      onState: (s) => states.push(s),
      poll: async () => {
        throw new Error('boom');
      },
    });
    const state = await poller.pollOnce();
    expect(state).toEqual({ kind: 'error', message: 'boom' });
  });

  it('polls immediately on start and on each interval until stop', async () => {
    vi.useFakeTimers();
    const poll = vi.fn(async () => SNAPSHOT);
    const poller = createLcuPoller({
      isEnabled: () => true,
      onState: () => {},
      intervalMs: 1000,
      poll,
    });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(poll).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(poll).toHaveBeenCalledTimes(4); // ticks at 1s, 2s, 3s
    poller.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(poll).toHaveBeenCalledTimes(4);
  });

  it('re-reads isEnabled on every tick', async () => {
    vi.useFakeTimers();
    let enabled = false;
    const poll = vi.fn(async () => SNAPSHOT);
    const states: LcuPollState[] = [];
    const poller = createLcuPoller({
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

  it('drops a pending result when the kill switch turns off (B-164)', async () => {
    let release: ((s: State) => void) | undefined;
    let enabled = true;
    const states: State[] = [];
    const poller = createLcuPoller({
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
    const poller = createLcuPoller({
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
