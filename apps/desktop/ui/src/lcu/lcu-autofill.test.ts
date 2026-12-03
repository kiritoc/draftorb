/**
 * Auto-fill merge/override contract (BL-041b, D-146): client values fill
 * empty or still-auto fields, user edits win permanently per aspect,
 * degraded snapshots never touch user/ally slots, bans union with
 * user-removal memory, and confirm freezes everything.
 */

import { describe, expect, it } from 'vitest';

import type { ChampionId, Role } from '@draftorb/shared';

import {
  applyLcuSnapshot,
  confirmLcuAutoFill,
  EMPTY_LCU_AUTO_STATE,
  hasLcuAutoFields,
  lcuSlotAutoFlags,
  lcuSlotKey,
  markLcuBanRemoved,
  markLcuSlotManual,
  resumeLcuAutoFill,
  startLcuSession,
  trackLcuSession,
  INITIAL_LCU_SESSION_TRACKER,
  type LcuAutoFillState,
  type LcuDraftFields,
  type LcuSlotValue,
} from './lcu-autofill';
import type { LcuDraftSnapshot } from './lcu-map';

const emptySlot = (): LcuSlotValue => ({ championId: null });

function emptyFields(): LcuDraftFields {
  return {
    user: emptySlot(),
    allies: Array.from({ length: 4 }, emptySlot),
    enemies: Array.from({ length: 5 }, emptySlot),
    bans: [],
  };
}

function snapshot(overrides: Partial<LcuDraftSnapshot> = {}): LcuDraftSnapshot {
  return {
    sessionStatus: 'CHOOSING',
    phase: 'ChampSelect',
    userIdentified: true,
    userRole: 'SUPPORT',
    userChampionId: 40,
    allies: [
      { championId: 64, role: 'JUNGLE' },
      { championId: null, role: 'MID' },
      { championId: 145, role: 'ADC' },
      { championId: 423, role: 'SUPPORT' },
    ],
    enemies: [
      { championId: 91, role: 'TOP' },
      { championId: 64, role: 'JUNGLE' },
      { championId: 103, role: 'MID' },
      { championId: 236, role: 'ADC' },
      { championId: 360, role: 'SUPPORT' },
    ],
    bans: [777, 360],
    ...overrides,
  };
}

describe('applyLcuSnapshot — first fill', () => {
  it('fills every empty field and flags them auto', () => {
    const result = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    expect(result.changed).toBe(true);
    expect(result.fields.user).toEqual({ championId: 40 });
    expect(result.fields.allies[0]).toEqual({ championId: 64, role: 'JUNGLE' });
    expect(result.fields.allies[1]).toEqual({ championId: null, role: 'MID' });
    expect(result.fields.enemies[4]).toEqual({ championId: 360, role: 'SUPPORT' });
    expect(result.fields.bans).toEqual([777, 360]);
    expect(lcuSlotAutoFlags(result.auto, 'user')).toEqual({ champion: true, role: false });
    expect(lcuSlotAutoFlags(result.auto, 'ally-0')).toEqual({ champion: true, role: true });
    expect(result.auto.autoBans).toEqual([777, 360]);
    expect(hasLcuAutoFields(result.auto)).toBe(true);
  });

  it('is a no-op on an identical second snapshot', () => {
    const first = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    const second = applyLcuSnapshot(first.fields, first.auto, snapshot());
    expect(second.changed).toBe(false);
  });

  it('refreshes auto slots when the client re-picks', () => {
    const first = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    const repicked = snapshot({
      enemies: [{ championId: 99, role: 'TOP' }],
    });
    const second = applyLcuSnapshot(first.fields, first.auto, repicked);
    expect(second.fields.enemies[0]).toEqual({ championId: 99, role: 'TOP' });
    // Slots the snapshot no longer reports keep their last auto value.
    expect(second.fields.enemies[1]).toEqual({ championId: 64, role: 'JUNGLE' });
  });
});

describe('applyLcuSnapshot — user override wins', () => {
  it('never writes a champion aspect the user edited', () => {
    let auto: LcuAutoFillState = EMPTY_LCU_AUTO_STATE;
    let fields = emptyFields();
    ({ fields, auto } = applyLcuSnapshot(fields, auto, snapshot()));
    // User manually picks a different enemy champion.
    fields = {
      ...fields,
      enemies: fields.enemies.map((slot, i) =>
        i === 0 ? { championId: 7, role: slot.role } : slot,
      ),
    };
    auto = markLcuSlotManual(auto, lcuSlotKey('enemy', 0), 'champion');
    const next = applyLcuSnapshot(fields, auto, snapshot());
    expect(next.fields.enemies[0]?.championId).toBe(7);
    // The role aspect is still auto and keeps mirroring the client.
    expect(next.fields.enemies[0]?.role).toBe('TOP');
    expect(lcuSlotAutoFlags(next.auto, 'enemy-0')).toEqual({ champion: false, role: true });
  });

  it('never writes a role aspect the user edited', () => {
    let auto: LcuAutoFillState = EMPTY_LCU_AUTO_STATE;
    let fields = emptyFields();
    ({ fields, auto } = applyLcuSnapshot(fields, auto, snapshot()));
    fields = {
      ...fields,
      enemies: fields.enemies.map((slot, i) =>
        i === 0 ? { ...slot, role: 'SUPPORT' as Role } : slot,
      ),
    };
    auto = markLcuSlotManual(auto, lcuSlotKey('enemy', 0), 'role');
    const next = applyLcuSnapshot(fields, auto, snapshot());
    expect(next.fields.enemies[0]?.role).toBe('SUPPORT');
    expect(next.fields.enemies[0]?.championId).toBe(91);
  });

  it('does not overwrite a manually filled slot that was never auto', () => {
    const fields: LcuDraftFields = {
      ...emptyFields(),
      enemies: emptyFields().enemies.map((slot, i) =>
        i === 2 ? { championId: 555, role: 'MID' as Role } : slot,
      ),
    };
    const result = applyLcuSnapshot(fields, EMPTY_LCU_AUTO_STATE, snapshot());
    expect(result.fields.enemies[2]).toEqual({ championId: 555, role: 'MID' });
    expect(lcuSlotAutoFlags(result.auto, 'enemy-2')).toEqual({
      champion: false,
      role: false,
    });
  });

  it('markLcuSlotManual without an aspect clears the whole slot', () => {
    const first = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    const auto = markLcuSlotManual(first.auto, lcuSlotKey('ally', 1));
    expect(lcuSlotAutoFlags(auto, 'ally-1')).toEqual({ champion: false, role: false });
    expect(hasLcuAutoFields(auto)).toBe(true); // other slots still auto
  });
});

describe('applyLcuSnapshot — degraded local player', () => {
  it('leaves user and ally slots untouched but fills enemies and bans', () => {
    const degraded = snapshot({ userIdentified: false, userChampionId: null, userRole: null });
    const fields: LcuDraftFields = {
      ...emptyFields(),
      user: { championId: 321 },
      allies: emptyFields().allies.map((slot, i) =>
        i === 0 ? { championId: 111, role: 'TOP' as Role } : slot,
      ),
    };
    const result = applyLcuSnapshot(fields, EMPTY_LCU_AUTO_STATE, degraded);
    expect(result.fields.user).toEqual({ championId: 321 });
    expect(result.fields.allies[0]).toEqual({ championId: 111, role: 'TOP' });
    // Allies are skipped entirely when degraded — nothing fills, not even
    // the still-empty slots (the local player may be among them).
    expect(result.fields.allies[1]).toEqual({ championId: null });
    expect(result.fields.enemies[0]).toEqual({ championId: 91, role: 'TOP' });
    expect(result.fields.bans).toEqual([777, 360]);
    expect(lcuSlotAutoFlags(result.auto, 'enemy-0').champion).toBe(true);
    expect(lcuSlotAutoFlags(result.auto, 'ally-0').champion).toBe(false);
    expect(lcuSlotAutoFlags(result.auto, 'user').champion).toBe(false);
  });
});

describe('applyLcuSnapshot — bans', () => {
  it('unions client bans without duplicating manual ones', () => {
    const fields: LcuDraftFields = { ...emptyFields(), bans: [111] };
    const result = applyLcuSnapshot(fields, EMPTY_LCU_AUTO_STATE, snapshot());
    expect(result.fields.bans).toEqual([111, 777, 360]);
  });

  it('never re-adds a ban the user removed while auto', () => {
    const first = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    // User removes auto ban 777 from the list.
    const fields: LcuDraftFields = {
      ...first.fields,
      bans: first.fields.bans.filter((id) => id !== 777),
    };
    const auto = markLcuBanRemoved(first.auto, 777 as ChampionId);
    const second = applyLcuSnapshot(fields, auto, snapshot());
    expect(second.fields.bans).toEqual([360]);
    expect(second.auto.autoBans).toEqual([360]);
    expect(second.auto.removedBans).toEqual([777]);
  });

  it('keeps a manually re-added ban manual even if the client reports it', () => {
    const first = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    const auto = markLcuBanRemoved(first.auto, 777 as ChampionId);
    // User bans 777 manually afterwards.
    const fields: LcuDraftFields = { ...first.fields, bans: [777, 360] };
    const second = applyLcuSnapshot(fields, auto, snapshot());
    expect(second.fields.bans).toEqual([777, 360]);
    expect(second.auto.autoBans).toEqual([360]); // 777 stays manual
  });

  it('respects the 10-ban cap', () => {
    const many = Array.from({ length: 12 }, (_, i) => 500 + i);
    const result = applyLcuSnapshot(
      { ...emptyFields(), bans: [1, 2] },
      EMPTY_LCU_AUTO_STATE,
      snapshot({ bans: many }),
    );
    expect(result.fields.bans).toHaveLength(10);
    expect(result.fields.bans.slice(0, 2)).toEqual([1, 2]);
    // Ids blocked by the cap were never written: they are not auto (B-116).
    expect(result.auto.autoBans).toEqual(many.slice(0, 8));
  });

  it('a manual ban the client also reports stays manual (B-116)', () => {
    const result = applyLcuSnapshot(
      { ...emptyFields(), bans: [777] },
      EMPTY_LCU_AUTO_STATE,
      snapshot({ bans: [777, 360] }),
    );
    expect(result.fields.bans).toEqual([777, 360]);
    expect(result.auto.autoBans).toEqual([360]);
  });

  it('keeps an auto ban auto on the next snapshot', () => {
    const first = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    const second = applyLcuSnapshot(first.fields, first.auto, snapshot());
    expect(second.auto.autoBans).toEqual([777, 360]);
    expect(second.changed).toBe(false);
  });
});

describe('applyLcuSnapshot — confirm/resume', () => {
  it('confirmed state freezes all auto writes', () => {
    const first = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    const confirmed = confirmLcuAutoFill();
    const next = applyLcuSnapshot(first.fields, confirmed, snapshot({ userChampionId: 999 }));
    expect(next.changed).toBe(false);
    expect(next.fields.user).toEqual({ championId: 40 });
    expect(next.auto.confirmed).toBe(true);
  });

  it('resume refills still-empty slots but keeps confirmed slots manual', () => {
    const first = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    // User clears enemy 4 manually, then confirms.
    const fields: LcuDraftFields = {
      ...first.fields,
      enemies: first.fields.enemies.map((slot, i) => (i === 4 ? emptySlot() : slot)),
    };
    const confirmed = confirmLcuAutoFill();
    const resumed = resumeLcuAutoFill(confirmed);
    const next = applyLcuSnapshot(fields, resumed, snapshot());
    // Confirmed slots are manual now: enemy 0 keeps its value untouched.
    expect(lcuSlotAutoFlags(next.auto, 'enemy-0').champion).toBe(false);
    // The emptied slot fills again after resume.
    expect(next.fields.enemies[4]).toEqual({ championId: 360, role: 'SUPPORT' });
    expect(lcuSlotAutoFlags(next.auto, 'enemy-4').champion).toBe(true);
  });
});

describe('champ-select session reset (B-117, D-146 Update)', () => {
  it('startLcuSession clears client-owned values and keeps manual edits', () => {
    const first = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    const auto = markLcuSlotManual(first.auto, lcuSlotKey('ally', 0), 'champion');
    const fields: LcuDraftFields = { ...first.fields, bans: [...first.fields.bans, 111] };

    const reset = startLcuSession(fields, auto);

    expect(reset.changed).toBe(true);
    expect(reset.fields.allies[0]?.championId).toBe(64); // manual champion kept
    expect(reset.fields.allies[0]?.role).toBeUndefined(); // auto role removed
    expect(reset.fields.allies[2]).toEqual({ championId: null });
    expect(reset.fields.user).toEqual({ championId: null });
    expect(reset.fields.enemies.every((slot) => slot.championId === null)).toBe(true);
    expect(reset.fields.bans).toEqual([111]);
    expect(reset.auto.slots).toEqual({});
    expect(reset.auto.autoBans).toEqual([]);
    expect(reset.auto.removedBans).toEqual([]);
    expect(fields.bans).toEqual([777, 360, 111]); // inputs not mutated
  });

  it('a second lobby does not inherit the first', () => {
    const a = applyLcuSnapshot(emptyFields(), EMPTY_LCU_AUTO_STATE, snapshot());
    const reset = startLcuSession(a.fields, a.auto);
    const nullPick = (slot: { role?: Role }) => ({ ...slot, championId: null });
    const b = applyLcuSnapshot(
      reset.fields,
      reset.auto,
      snapshot({
        userChampionId: null,
        allies: snapshot().allies.map(nullPick),
        enemies: snapshot().enemies.map((slot) => ({ championId: null, role: slot.role })),
        bans: [901, 902],
      }),
    );
    expect(b.fields.enemies.every((slot) => slot.championId === null)).toBe(true);
    expect(b.fields.bans).toEqual([901, 902]);
  });

  it('a reset on the empty state changes nothing', () => {
    expect(startLcuSession(emptyFields(), EMPTY_LCU_AUTO_STATE).changed).toBe(false);
  });

  it('starts a session on a snapshot after idle or disabled only', () => {
    const run = (kinds: Array<'idle' | 'disabled' | 'snapshot' | 'error' | 'unavailable'>) => {
      let tracker = INITIAL_LCU_SESSION_TRACKER;
      const starts: boolean[] = [];
      for (const kind of kinds) {
        const step = trackLcuSession(tracker, kind);
        tracker = step.tracker;
        if (kind === 'snapshot') starts.push(step.sessionStart);
      }
      return starts;
    };
    expect(run(['idle', 'snapshot'])).toEqual([true]);
    expect(run(['disabled', 'snapshot'])).toEqual([true]);
    expect(run(['snapshot'])).toEqual([false]);
    expect(run(['snapshot', 'error', 'snapshot'])).toEqual([false, false]);
    expect(run(['snapshot', 'unavailable', 'snapshot'])).toEqual([false, false]);
    expect(run(['snapshot', 'idle', 'error', 'snapshot', 'snapshot'])).toEqual([
      false,
      true,
      false,
    ]);
  });
});
