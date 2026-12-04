import { describe, expect, it } from 'vitest';

import { PICK_TARGETS } from './draft-entry';
import {
  clampUserPosition,
  DEFAULT_USER_POSITION,
  draftOrderToTargetIndex,
  findNextEmptySlot,
  generateDraftOrder,
  getDraftPosition,
  getSlotKey,
  targetIndexToDraftOrderSlot,
  type DraftOrderSlot,
  type UserPosition,
} from './draft-order';

const POSITIONS: readonly UserPosition[] = [1, 2, 3, 4, 5];
const ORDERS = [true, false] as const;

/** Compact form of a raw sequence: 'A0 E0 ...' (team letter + team index, user ignored). */
function sequence(order: readonly DraftOrderSlot[]): string {
  return order.map((slot) => `${slot.team === 'ally' ? 'A' : 'E'}${slot.teamIndex}`).join(' ');
}

describe('generateDraftOrder', () => {
  it('produces the two base sequences by team position', () => {
    expect(sequence(generateDraftOrder({ playerTeamFirst: true, userPosition: 5 }))).toBe(
      'A0 E0 E1 A1 A2 E2 E3 A3 A4 E4',
    );
    expect(sequence(generateDraftOrder({ playerTeamFirst: false, userPosition: 5 }))).toBe(
      'E0 A0 A1 E1 E2 A2 A3 E3 E4 A4',
    );
  });

  for (const playerTeamFirst of ORDERS) {
    for (const userPosition of POSITIONS) {
      it(`has 10 unique keys and exactly one user (first=${playerTeamFirst}, position=${userPosition})`, () => {
        const order = generateDraftOrder({ playerTeamFirst, userPosition });
        expect(order).toHaveLength(10);
        expect(new Set(order.map(getSlotKey)).size).toBe(10);
        const users = order.filter((slot) => slot.isUser);
        expect(users).toHaveLength(1);
        expect(users[0]).toMatchObject({ team: 'ally', teamIndex: userPosition - 1 });
      });
    }
  }

  it('places the user at pick 9, 10 and 5 for the documented examples', () => {
    const userPick = (playerTeamFirst: boolean, userPosition: UserPosition): number => {
      const order = generateDraftOrder({ playerTeamFirst, userPosition });
      const user = order.find((slot) => slot.isUser);
      return user === undefined ? 0 : getDraftPosition(order, user);
    };
    expect(userPick(true, 5)).toBe(9);
    expect(userPick(false, 5)).toBe(10);
    expect(userPick(true, 3)).toBe(5);
  });
});

describe('getSlotKey', () => {
  it("is 'user' for the user and team-index based otherwise", () => {
    expect(getSlotKey({ team: 'ally', teamIndex: 2, isUser: true })).toBe('user');
    expect(getSlotKey({ team: 'ally', teamIndex: 2, isUser: false })).toBe('ally-2');
    expect(getSlotKey({ team: 'enemy', teamIndex: 4, isUser: false })).toBe('enemy-4');
  });
});

describe('getDraftPosition', () => {
  it('returns 1..10 in order and 0 for a slot outside the order', () => {
    const order = generateDraftOrder({ playerTeamFirst: true, userPosition: 5 });
    expect(order.map((slot) => getDraftPosition(order, slot))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(getDraftPosition([], { team: 'enemy', teamIndex: 0, isUser: false })).toBe(0);
  });
});

describe('target index mapping', () => {
  for (const playerTeamFirst of ORDERS) {
    for (const userPosition of POSITIONS) {
      it(`round-trips every slot (first=${playerTeamFirst}, position=${userPosition})`, () => {
        const order = generateDraftOrder({ playerTeamFirst, userPosition });
        for (const slot of order) {
          const index = draftOrderToTargetIndex(slot, userPosition);
          expect(targetIndexToDraftOrderSlot(index, userPosition)).toEqual(slot);
        }
      });
    }
  }

  it('maps the ten target indexes to ten distinct slots', () => {
    for (const userPosition of POSITIONS) {
      const keys = PICK_TARGETS.map((_, index) =>
        getSlotKey(targetIndexToDraftOrderSlot(index, userPosition)),
      );
      expect(new Set(keys).size).toBe(10);
    }
  });

  it('matches PICK_TARGETS kinds: 0 user, 1-4 allies, 5-9 enemies', () => {
    for (const userPosition of POSITIONS) {
      PICK_TARGETS.forEach((target, index) => {
        const slot = targetIndexToDraftOrderSlot(index, userPosition);
        expect(target.kind === 'user' ? slot.isUser : !slot.isUser).toBe(true);
        expect(target.kind === 'enemy' ? slot.team === 'enemy' : slot.team === 'ally').toBe(true);
      });
    }
  });

  it('skips the user ordinal with userPosition 3 (targets 1->A0, 2->A1, 3->A3, 4->A4, 0->A2)', () => {
    const at = (index: number) => {
      const slot = targetIndexToDraftOrderSlot(index, 3);
      return `${slot.team === 'ally' ? 'A' : 'E'}${slot.teamIndex}${slot.isUser ? '*' : ''}`;
    };
    expect([1, 2, 3, 4, 0].map(at)).toEqual(['A0', 'A1', 'A3', 'A4', 'A2*']);
    expect([5, 9].map(at)).toEqual(['E0', 'E4']);
  });

  it('rejects indexes outside the ten pick targets (e.g. the ban target)', () => {
    expect(() => targetIndexToDraftOrderSlot(10, 5)).toThrow(RangeError);
    expect(() => targetIndexToDraftOrderSlot(-1, 5)).toThrow(RangeError);
    expect(() => targetIndexToDraftOrderSlot(1.5, 5)).toThrow(RangeError);
  });
});

describe('findNextEmptySlot', () => {
  const order = generateDraftOrder({ playerTeamFirst: true, userPosition: 5 });
  const keyAt = (index: number): string => getSlotKey(order[index] as DraftOrderSlot);

  it('starts at index 0 when currentIndex is -1', () => {
    expect(findNextEmptySlot(order, new Set(), -1)).toBe(0);
  });

  it('skips filled slots', () => {
    expect(findNextEmptySlot(order, new Set([keyAt(1), keyAt(2)]), 0)).toBe(3);
    expect(findNextEmptySlot(order, new Set([keyAt(0)]), -1)).toBe(1);
  });

  it('wraps around the end of the order', () => {
    expect(findNextEmptySlot(order, new Set([keyAt(9)]), 8)).toBe(0);
    expect(findNextEmptySlot(order, new Set([keyAt(0), keyAt(1)]), 9)).toBe(2);
  });

  it('returns the current slot when it is the only empty one', () => {
    const filled = new Set(order.map(getSlotKey));
    filled.delete(keyAt(4));
    expect(findNextEmptySlot(order, filled, 4)).toBe(4);
  });

  it('returns -1 when every slot is filled', () => {
    expect(findNextEmptySlot(order, new Set(order.map(getSlotKey)), 3)).toBe(-1);
    expect(findNextEmptySlot(order, new Set(order.map(getSlotKey)), -1)).toBe(-1);
  });
});

describe('clampUserPosition', () => {
  it('rounds, clamps to 1..5 and falls back to 5 for NaN', () => {
    expect(clampUserPosition(0)).toBe(1);
    expect(clampUserPosition(6)).toBe(5);
    expect(clampUserPosition(2.4)).toBe(2);
    expect(clampUserPosition(Number.NaN)).toBe(DEFAULT_USER_POSITION);
    expect(clampUserPosition(3)).toBe(3);
  });
});
