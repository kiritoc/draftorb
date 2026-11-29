import { describe, expect, it } from 'vitest';

import type { LcuPollState } from './lcu-client';
import type { LcuDraftSnapshot } from './lcu-map';
import { describeLcuStatus } from './lcu-status';
import { strings } from '../strings';

const SNAPSHOT: LcuDraftSnapshot = {
  sessionStatus: 'CHOOSING',
  phase: 'ChampSelect',
  userIdentified: true,
  userRole: 'SUPPORT',
  userChampionId: 40,
  allies: [],
  enemies: [],
  bans: [],
};

describe('describeLcuStatus', () => {
  it('maps disabled to the off hint', () => {
    const view = describeLcuStatus({ kind: 'disabled' });
    expect(view.kind).toBe('off');
    expect(view.text).toBe(strings.lcuStatusOff);
    expect(view.detail).toBe(strings.lcuStatusOffHint);
  });

  it('maps idle to waiting', () => {
    expect(describeLcuStatus({ kind: 'idle', phase: 'Lobby' }).kind).toBe('waiting');
  });

  it('maps unavailable with the client detail', () => {
    const view = describeLcuStatus({
      kind: 'unavailable',
      reason: 'lockfile-missing',
      message: 'League client is not running',
    });
    expect(view.kind).toBe('unavailable');
    expect(view.detail).toBe('League client is not running');
  });

  it('falls back to the reason when no message exists', () => {
    const view = describeLcuStatus({ kind: 'unavailable', reason: 'lcu-poll-timeout' });
    expect(view.detail).toBe('lcu-poll-timeout');
  });

  it('maps transport errors', () => {
    const view = describeLcuStatus({ kind: 'error', message: 'lcu-bad-response' });
    expect(view.kind).toBe('error');
    expect(view.detail).toBe('lcu-bad-response');
  });

  it('maps an identified snapshot to connected', () => {
    const state: LcuPollState = { kind: 'snapshot', phase: 'ChampSelect', draft: SNAPSHOT };
    expect(describeLcuStatus(state).kind).toBe('connected');
  });

  it('maps an unidentified snapshot to degraded', () => {
    const state: LcuPollState = {
      kind: 'snapshot',
      phase: 'ChampSelect',
      draft: { ...SNAPSHOT, userIdentified: false },
    };
    expect(describeLcuStatus(state).kind).toBe('degraded');
  });

  it('labels an active snapshot as paused once confirmed', () => {
    const state: LcuPollState = { kind: 'snapshot', phase: 'ChampSelect', draft: SNAPSHOT };
    expect(describeLcuStatus(state, true).kind).toBe('paused');
    // Non-snapshot states keep their own description even when confirmed.
    expect(describeLcuStatus({ kind: 'idle', phase: 'Lobby' }, true).kind).toBe('waiting');
  });
});
