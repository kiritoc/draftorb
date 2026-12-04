/**
 * Draft pick order (BL-066): which of the ten pick slots acts when, for
 * both draft orders, and how that order maps onto the pick screen's
 * `PICK_TARGETS` layout (0 = you, 1-4 = the other allies, 5-9 = enemies).
 *
 * Pure: no DOM, no I/O. Slots are described by TEAM position, so the
 * user's own position inside the ally team is a parameter, not a constant.
 */

/** The user's pick position inside the ally team (1 = first to pick on that team). */
export type UserPosition = 1 | 2 | 3 | 4 | 5;

export interface DraftOrderConfig {
  /** True when the player's team picks first in the draft. */
  readonly playerTeamFirst: boolean;
  /** The user's pick position inside the ally team; default 5. */
  readonly userPosition: UserPosition;
}

export interface DraftOrderSlot {
  readonly team: 'ally' | 'enemy';
  /** 0-4: TEAM position - 1, for both teams. */
  readonly teamIndex: number;
  /** Ally slot with `teamIndex === userPosition - 1`. */
  readonly isUser: boolean;
}

export const DEFAULT_USER_POSITION: UserPosition = 5;

const TEAM_SIZE = 5;

/** Sequence by team position when the player's team picks first (A = ally, E = enemy). */
const PLAYER_FIRST_SEQUENCE = [
  ['ally', 0],
  ['enemy', 0],
  ['enemy', 1],
  ['ally', 1],
  ['ally', 2],
  ['enemy', 2],
  ['enemy', 3],
  ['ally', 3],
  ['ally', 4],
  ['enemy', 4],
] as const;

/** Sequence by team position when the enemy team picks first. */
const ENEMY_FIRST_SEQUENCE = [
  ['enemy', 0],
  ['ally', 0],
  ['ally', 1],
  ['enemy', 1],
  ['enemy', 2],
  ['ally', 2],
  ['ally', 3],
  ['enemy', 3],
  ['enemy', 4],
  ['ally', 4],
] as const;

/** Rounds to an integer and clamps to 1..5; NaN falls back to the default (5). */
export function clampUserPosition(n: number): UserPosition {
  if (Number.isNaN(n)) return DEFAULT_USER_POSITION;
  return Math.min(TEAM_SIZE, Math.max(1, Math.round(n))) as UserPosition;
}

/** The ten slots in pick order, with `isUser` set on the user's ally slot. */
export function generateDraftOrder(config: DraftOrderConfig): DraftOrderSlot[] {
  const sequence = config.playerTeamFirst ? PLAYER_FIRST_SEQUENCE : ENEMY_FIRST_SEQUENCE;
  return sequence.map(([team, teamIndex]) => ({
    team,
    teamIndex,
    isUser: team === 'ally' && teamIndex === config.userPosition - 1,
  }));
}

/** Stable key of a slot: 'user', or `ally-<teamIndex>` / `enemy-<teamIndex>`. */
export function getSlotKey(slot: DraftOrderSlot): string {
  return slot.isUser ? 'user' : `${slot.team}-${slot.teamIndex}`;
}

/**
 * Index in `order` of the next slot whose key is not in `filledSlots`,
 * scanning forward from `currentIndex` (exclusive) and wrapping once.
 * `currentIndex = -1` starts at 0. Returns -1 when every slot is filled.
 */
export function findNextEmptySlot(
  order: readonly DraftOrderSlot[],
  filledSlots: ReadonlySet<string>,
  currentIndex: number,
): number {
  for (let i = 1; i <= order.length; i += 1) {
    const idx = (currentIndex + i) % order.length;
    const slot = order[idx];
    if (slot !== undefined && !filledSlots.has(getSlotKey(slot))) return idx;
  }
  return -1;
}

/**
 * `PICK_TARGETS` index of a draft-order slot: user 0, other allies 1-4 in
 * team-position order (skipping the user), enemies 5-9.
 */
export function draftOrderToTargetIndex(slot: DraftOrderSlot, userPosition: UserPosition): number {
  if (slot.isUser) return 0;
  if (slot.team === 'enemy') return slot.teamIndex + 5;
  const ordinal = slot.teamIndex < userPosition - 1 ? slot.teamIndex : slot.teamIndex - 1;
  return ordinal + 1;
}

/**
 * Inverse of `draftOrderToTargetIndex`. Throws `RangeError` for an index
 * outside 0-9 (e.g. the ban pseudo-target): callers guard with
 * `isPickTargetIndex`.
 */
export function targetIndexToDraftOrderSlot(
  targetIndex: number,
  userPosition: UserPosition,
): DraftOrderSlot {
  if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex > 9) {
    throw new RangeError(`Not a pick target index: ${targetIndex}`);
  }
  if (targetIndex === 0) return { team: 'ally', teamIndex: userPosition - 1, isUser: true };
  if (targetIndex >= 5) return { team: 'enemy', teamIndex: targetIndex - 5, isUser: false };
  const ordinal = targetIndex - 1;
  const teamIndex = ordinal < userPosition - 1 ? ordinal : ordinal + 1;
  return { team: 'ally', teamIndex, isUser: false };
}

/** 1-based pick number of `slot` in `order`; 0 when the slot is not part of it. */
export function getDraftPosition(order: readonly DraftOrderSlot[], slot: DraftOrderSlot): number {
  const key = getSlotKey(slot);
  return order.findIndex((candidate) => getSlotKey(candidate) === key) + 1;
}
