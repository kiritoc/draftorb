/**
 * Fast draft entry helpers (BL-022, SPECS §2/§10).
 *
 * The pick screen's entry bar targets one slot at a time: the ten pick
 * slots (you, four allies, five enemies) plus a ban pseudo-target. This
 * module owns the target ordering, the digit-key mapping and the ban-list
 * rules so the component stays a thin view. Pure: no DOM, no I/O.
 */

import type { ChampionId, Role } from '@draftorb/shared';

/** A pick slot that can receive a champion through the entry bar. */
export type PickTarget =
  | { readonly kind: 'user' }
  | { readonly kind: 'ally'; readonly index: number }
  | { readonly kind: 'enemy'; readonly index: number };

/** Entry order: your pick first, then allies, then enemies. */
export const PICK_TARGETS: readonly PickTarget[] = [
  { kind: 'user' },
  { kind: 'ally', index: 0 },
  { kind: 'ally', index: 1 },
  { kind: 'ally', index: 2 },
  { kind: 'ally', index: 3 },
  { kind: 'enemy', index: 0 },
  { kind: 'enemy', index: 1 },
  { kind: 'enemy', index: 2 },
  { kind: 'enemy', index: 3 },
  { kind: 'enemy', index: 4 },
];

export const PICK_TARGET_COUNT = PICK_TARGETS.length;

/** Entry-bar index of the ban pseudo-target (one past the last pick slot). */
export const BAN_TARGET = PICK_TARGET_COUNT;

/** Total entry-bar targets: ten picks plus the ban target. */
export const ENTRY_TARGET_COUNT = PICK_TARGET_COUNT + 1;

/** Maximum bans per draft — mirrors `draftInputSchema`'s `.max(10)` (SPECS §2). */
export const BAN_LIMIT = 10;

/**
 * Maps a digit key to a pick-target index: '1'..'9' -> 0..8, '0' -> 9.
 * Returns null for anything else (the key stays a normal search character).
 */
export function targetIndexForDigit(key: string): number | null {
  if (key.length !== 1) return null;
  const code = key.charCodeAt(0);
  if (code >= 49 && code <= 57) return code - 49; // '1'..'9' -> 0..8
  if (code === 48) return 9; // '0' -> 9
  return null;
}

/** True for an entry-bar index that names one of the ten pick slots (not the ban target). */
export function isPickTargetIndex(index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < PICK_TARGET_COUNT;
}

/**
 * Index of the next pick target without a champion, scanning forward from
 * `from` (exclusive) and wrapping once. Returns `from` when every slot is
 * filled, so re-picking the active slot stays possible.
 */
export function nextEmptyTarget(filled: ReadonlySet<number>, from: number): number {
  for (let step = 1; step <= PICK_TARGET_COUNT; step += 1) {
    const index = (from + step) % PICK_TARGET_COUNT;
    if (!filled.has(index)) return index;
  }
  return from;
}

/** A ban is allowed while the list is under the limit and the champion is neither banned nor picked. */
export function canBan(
  bans: readonly ChampionId[],
  championId: ChampionId,
  pickedIds: ReadonlySet<ChampionId>,
): boolean {
  return bans.length < BAN_LIMIT && !bans.includes(championId) && !pickedIds.has(championId);
}

/** Appends `championId` to the ban list; returns null when `canBan` fails. */
export function addBan(
  bans: readonly ChampionId[],
  championId: ChampionId,
  pickedIds: ReadonlySet<ChampionId>,
): ChampionId[] | null {
  if (!canBan(bans, championId, pickedIds)) return null;
  return [...bans, championId];
}

/** Returns the ban list without `championId` (unchanged when absent). */
export function removeBan(bans: readonly ChampionId[], championId: ChampionId): ChampionId[] {
  return bans.filter((id) => id !== championId);
}

/**
 * Backspace with an empty query on the ban target removes the last ban,
 * once per key press: an auto-repeated keydown never removes more (B-148).
 */
export function removesLastBanOnKey(
  key: string,
  repeat: boolean,
  query: string,
  activeIndex: number,
): boolean {
  return key === 'Backspace' && !repeat && query === '' && activeIndex === BAN_TARGET;
}

/** Most recently added ban, or undefined when the list is empty. */
export function lastBan(bans: readonly ChampionId[]): ChampionId | undefined {
  return bans[bans.length - 1];
}

// --- Draft transitions (refactor R4): pure patches `commitDraft` applies. ---
// Slots are declared structurally so DraftSlotState and the LCU slot shapes
// fit without a fourth slot type.

/**
 * A slot receiving `championId`: the role survives only when the champion
 * is unchanged (a new champion clears a role set for the previous one).
 */
export function assignChampion(
  slot: { championId: ChampionId | null; role?: Role },
  championId: ChampionId | null,
): { championId: ChampionId | null; role?: Role } {
  return { ...slot, championId, role: slot.championId === championId ? slot.role : undefined };
}

type Slot = { championId: ChampionId | null; role?: Role };

/** Patch assigning `championId` to the pick target at `targetIndex`; other slots keep identity. */
export function pickPatch(
  fields: { user: Slot; allies: readonly Slot[]; enemies: readonly Slot[] },
  targetIndex: number,
  championId: ChampionId,
): { user?: Slot; allies?: Slot[]; enemies?: Slot[] } {
  const target = PICK_TARGETS[targetIndex];
  if (target === undefined) return {};
  if (target.kind === 'user') return { user: assignChampion(fields.user, championId) };
  const assign = (slots: readonly Slot[]): Slot[] =>
    slots.map((slot, index) => (index === target.index ? assignChampion(slot, championId) : slot));
  return target.kind === 'ally'
    ? { allies: assign(fields.allies) }
    : { enemies: assign(fields.enemies) };
}

/** Patch setting the role of the ally/enemy target at `targetIndex`; the user slot has no role. */
export function rolePatch(
  fields: { allies: readonly Slot[]; enemies: readonly Slot[] },
  targetIndex: number,
  role: Role | undefined,
): { allies?: Slot[]; enemies?: Slot[] } {
  const target = PICK_TARGETS[targetIndex];
  if (target === undefined || target.kind === 'user') return {};
  const withRole = (slots: readonly Slot[]): Slot[] =>
    slots.map((slot, index) => (index === target.index ? { ...slot, role } : slot));
  return target.kind === 'ally'
    ? { allies: withRole(fields.allies) }
    : { enemies: withRole(fields.enemies) };
}

export interface RoleAssignment {
  readonly patch: { allies?: Slot[]; enemies?: Slot[] };
  /** Pick-target indexes (1-9) whose manual role was removed to keep roles unique. */
  readonly displaced: readonly number[];
}

/**
 * Sets the role of an ally/enemy target and keeps roles unique inside the
 * team: a teammate that held the same role loses it (back to inferred), so
 * forcing a role updates the others. Returns `null` when the change is not
 * allowed: the user slot has no role, and an ally cannot take the user's own
 * role (`reservedRole`). Clearing a role (`undefined`) never displaces.
 */
export function rolePatchUnique(
  fields: { allies: readonly Slot[]; enemies: readonly Slot[] },
  targetIndex: number,
  role: Role | undefined,
  reservedRole?: Role,
): RoleAssignment | null {
  const target = PICK_TARGETS[targetIndex];
  if (target === undefined || target.kind === 'user') return null;
  if (role !== undefined && target.kind === 'ally' && role === reservedRole) return null;
  const displaced: number[] = [];
  const offset = target.kind === 'ally' ? 1 : 5;
  const apply = (slots: readonly Slot[]): Slot[] =>
    slots.map((slot, index) => {
      if (index === target.index) return { ...slot, role };
      if (role !== undefined && slot.role === role) {
        displaced.push(index + offset);
        return { ...slot, role: undefined };
      }
      return slot;
    });
  return target.kind === 'ally'
    ? { patch: { allies: apply(fields.allies) }, displaced }
    : { patch: { enemies: apply(fields.enemies) }, displaced };
}

/**
 * Removes the manual role `reservedRole` (the user's own role) from every
 * ally: the user already holds it, so a teammate cannot. `null` when no ally
 * holds it.
 */
export function clearReservedAllyRole(
  allies: readonly Slot[],
  reservedRole: Role,
): { allies: Slot[]; displaced: readonly number[] } | null {
  const displaced: number[] = [];
  const next = allies.map((slot, index) => {
    if (slot.role !== reservedRole) return slot;
    displaced.push(index + 1);
    return { ...slot, role: undefined };
  });
  return displaced.length === 0 ? null : { allies: next, displaced };
}
