/**
 * Fast draft entry helpers (BL-022): pick-target ordering, digit-key
 * jumps, next-empty advancement and the ban list rules (SPECS §2, §10).
 */

import { describe, expect, it } from 'vitest';

import {
  addBan,
  assignChampion,
  BAN_LIMIT,
  clearReservedAllyRole,
  BAN_TARGET,
  canBan,
  ENTRY_TARGET_COUNT,
  isPickTargetIndex,
  lastBan,
  nextEmptyTarget,
  PICK_TARGETS,
  pickPatch,
  removeBan,
  removesLastBanOnKey,
  rolePatch,
  rolePatchUnique,
  targetIndexForDigit,
} from './draft-entry';

describe('PICK_TARGETS', () => {
  it('lists the ten pick slots in entry order: you, four allies, five enemies', () => {
    expect(PICK_TARGETS).toHaveLength(10);
    expect(PICK_TARGETS[0]).toEqual({ kind: 'user' });
    expect(PICK_TARGETS.slice(1, 5)).toEqual([
      { kind: 'ally', index: 0 },
      { kind: 'ally', index: 1 },
      { kind: 'ally', index: 2 },
      { kind: 'ally', index: 3 },
    ]);
    expect(PICK_TARGETS.slice(5)).toEqual([
      { kind: 'enemy', index: 0 },
      { kind: 'enemy', index: 1 },
      { kind: 'enemy', index: 2 },
      { kind: 'enemy', index: 3 },
      { kind: 'enemy', index: 4 },
    ]);
  });
});

describe('targetIndexForDigit', () => {
  it('maps 1-9 and 0 to the ten pick targets in order', () => {
    expect(targetIndexForDigit('1')).toBe(0);
    expect(targetIndexForDigit('5')).toBe(4);
    expect(targetIndexForDigit('9')).toBe(8);
    expect(targetIndexForDigit('0')).toBe(9);
  });

  it('rejects non-digit keys', () => {
    expect(targetIndexForDigit('a')).toBeNull();
    expect(targetIndexForDigit('')).toBeNull();
    expect(targetIndexForDigit('12')).toBeNull();
  });
});

describe('isPickTargetIndex / BAN_TARGET', () => {
  it('accepts 0-9 as pick targets and reserves 10 for bans', () => {
    expect(isPickTargetIndex(0)).toBe(true);
    expect(isPickTargetIndex(9)).toBe(true);
    expect(isPickTargetIndex(BAN_TARGET)).toBe(false);
    expect(isPickTargetIndex(ENTRY_TARGET_COUNT)).toBe(false);
    expect(BAN_TARGET).toBe(10);
    expect(ENTRY_TARGET_COUNT).toBe(11);
  });
});

describe('nextEmptyTarget', () => {
  it('advances to the next unfilled slot', () => {
    expect(nextEmptyTarget(new Set([0]), 0)).toBe(1);
    expect(nextEmptyTarget(new Set([0, 1]), 0)).toBe(2);
  });

  it('skips filled slots and wraps around the end', () => {
    expect(nextEmptyTarget(new Set([1, 2, 3]), 0)).toBe(4);
    expect(nextEmptyTarget(new Set([8, 9]), 7)).toBe(0);
  });

  it('stays on the current target when every slot is filled', () => {
    const all = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(nextEmptyTarget(all, 4)).toBe(4);
  });
});

describe('bans', () => {
  it('allows a ban under the limit for an unpicked champion', () => {
    expect(canBan([1, 2], 3, new Set([9]))).toBe(true);
  });

  it('rejects duplicates, picked champions and a full list', () => {
    expect(canBan([1, 2], 2, new Set())).toBe(false);
    expect(canBan([1, 2], 3, new Set([3]))).toBe(false);
    const full = Array.from({ length: BAN_LIMIT }, (_, i) => i + 1);
    expect(canBan(full, 99, new Set())).toBe(false);
  });

  it('appends a valid ban and returns null otherwise', () => {
    expect(addBan([1, 2], 3, new Set())).toEqual([1, 2, 3]);
    expect(addBan([1, 2], 2, new Set())).toBeNull();
    expect(addBan([1, 2], 3, new Set([3]))).toBeNull();
    const full = Array.from({ length: BAN_LIMIT }, (_, i) => i + 1);
    expect(addBan(full, 99, new Set())).toBeNull();
  });

  it('removes a ban and reports the last one', () => {
    expect(removeBan([1, 2, 3], 2)).toEqual([1, 3]);
    expect(removeBan([1, 2], 9)).toEqual([1, 2]);
    expect(lastBan([1, 2, 3])).toBe(3);
    expect(lastBan([])).toBeUndefined();
  });
});

describe('removesLastBanOnKey (B-148)', () => {
  it('removes the last ban only on a non-repeated Backspace', () => {
    expect(removesLastBanOnKey('Backspace', false, '', BAN_TARGET)).toBe(true);
    expect(removesLastBanOnKey('Backspace', true, '', BAN_TARGET)).toBe(false);
    expect(removesLastBanOnKey('Backspace', false, 'a', BAN_TARGET)).toBe(false);
    expect(removesLastBanOnKey('Backspace', false, '', 0)).toBe(false);
  });
});

describe('draft transitions (B-154, refactor R4)', () => {
  const fields = {
    user: { championId: null },
    allies: [{ championId: 10, role: 'TOP' as const }, { championId: null }],
    enemies: [{ championId: 20, role: 'MID' as const }],
  };

  it('assigning a different champion clears the role, the same champion keeps it', () => {
    expect(assignChampion({ championId: 10, role: 'TOP' }, 11)).toEqual({
      championId: 11,
      role: undefined,
    });
    expect(assignChampion({ championId: 10, role: 'TOP' }, 10)).toEqual({
      championId: 10,
      role: 'TOP',
    });
  });

  it('pickPatch touches only the targeted slot', () => {
    expect(pickPatch(fields, 0, 5)).toEqual({ user: { championId: 5, role: undefined } });
    const allyPatch = pickPatch(fields, 2, 7);
    expect(allyPatch).toEqual({
      allies: [fields.allies[0], { championId: 7, role: undefined }],
    });
    expect(allyPatch.allies?.[0]).toBe(fields.allies[0]);
    expect(pickPatch(fields, 5, 20)).toEqual({ enemies: [{ championId: 20, role: 'MID' }] });
    expect(pickPatch(fields, BAN_TARGET, 5)).toEqual({});
  });

  it('rolePatch edits ally and enemy roles only', () => {
    expect(rolePatch(fields, 1, 'JUNGLE')).toEqual({
      allies: [{ championId: 10, role: 'JUNGLE' }, fields.allies[1]],
    });
    expect(rolePatch(fields, 5, undefined)).toEqual({
      enemies: [{ championId: 20, role: undefined }],
    });
    expect(rolePatch(fields, 0, 'TOP')).toEqual({});
  });
});

describe('rolePatchUnique (BL-066)', () => {
  const slot = (championId: number | null, role?: 'TOP' | 'MID' | 'JUNGLE' | 'ADC' | 'SUPPORT') =>
    role === undefined ? { championId } : { championId, role };
  const fields = {
    allies: [slot(1, 'MID'), slot(2, 'TOP'), slot(3), slot(null)],
    enemies: [slot(11, 'MID'), slot(12), slot(13, 'ADC'), slot(null), slot(null)],
  };

  it('sets the role and takes it from the teammate that held it', () => {
    const result = rolePatchUnique(fields, 2, 'MID'); // ally index 1 (target 2) -> MID
    expect(result?.patch.allies?.map((s) => s.role)).toEqual([
      undefined,
      'MID',
      undefined,
      undefined,
    ]);
    expect(result?.displaced).toEqual([1]);
  });

  it('applies the same rule to the enemy team and leaves allies untouched', () => {
    const result = rolePatchUnique(fields, 6, 'MID'); // enemy index 1 (target 6) -> MID
    expect(result?.patch.enemies?.map((s) => s.role)).toEqual([
      undefined,
      'MID',
      'ADC',
      undefined,
      undefined,
    ]);
    expect(result?.patch.allies).toBeUndefined();
    expect(result?.displaced).toEqual([5]);
  });

  it('does not displace anyone when the role is free or being cleared', () => {
    expect(rolePatchUnique(fields, 3, 'JUNGLE')?.displaced).toEqual([]);
    expect(rolePatchUnique(fields, 1, undefined)?.displaced).toEqual([]);
  });

  it("refuses the user slot and an ally taking the user's own role", () => {
    expect(rolePatchUnique(fields, 0, 'TOP')).toBeNull();
    expect(rolePatchUnique(fields, 3, 'SUPPORT', 'SUPPORT')).toBeNull();
    // The reserved role only constrains the ally team.
    expect(rolePatchUnique(fields, 7, 'SUPPORT', 'SUPPORT')).not.toBeNull();
  });

  it('never leaves two slots of a team with the same role', () => {
    const result = rolePatchUnique(fields, 3, 'TOP');
    const roles = (result?.patch.allies ?? []).map((s) => s.role).filter((r) => r !== undefined);
    expect(new Set(roles).size).toBe(roles.length);
  });
});

describe('clearReservedAllyRole (BL-066)', () => {
  it("removes the user's role from allies and reports their target indexes", () => {
    const allies = [
      { championId: 1, role: 'SUPPORT' as const },
      { championId: 2 },
      { championId: 3, role: 'TOP' as const },
      { championId: null },
    ];
    const result = clearReservedAllyRole(allies, 'SUPPORT');
    expect(result?.displaced).toEqual([1]);
    expect(result?.allies.map((s) => s.role)).toEqual([undefined, undefined, 'TOP', undefined]);
  });

  it('returns null when no ally holds the role', () => {
    expect(clearReservedAllyRole([{ championId: 1 }], 'SUPPORT')).toBeNull();
  });
});
