/**
 * LCU auto-fill merge/override logic (BL-041b / issue #98, SPECS §2/§9).
 *
 * Pure state machine that folds one `LcuDraftSnapshot` (from `lcu-map`)
 * into the pick screen's draft fields. It owns two things:
 *
 * 1. `LcuAutoFillState` — which fields currently hold client-supplied
 *    values, so the UI can badge them "auto" and so user edits can win.
 * 2. `applyLcuSnapshot` — the merge itself.
 *
 * Merge/override semantics (D-146, PROPOSED):
 * - Auto-fill writes a slot aspect (champion or role) only while the slot
 *   aspect is empty OR still flagged auto. Once the user edits an aspect
 *   the flag clears and the client never writes that aspect again —
 *   manual edits always win, permanently, until "New game" remounts.
 * - Per-aspect tracking: editing a champion does not freeze the role and
 *   vice versa. The client's `assignedPosition` is independent of which
 *   champion sits in the slot, so an auto role keeps mirroring it.
 * - Absence never erases inside one champ select: a snapshot that stops
 *   reporting a champion or role leaves the last auto value in place
 *   (champ-select picks and positions are stable once committed; clearing
 *   would flicker). A NEW champ select (`trackLcuSession`: a snapshot after
 *   an idle/disabled poll) first drops every client-owned value with
 *   `startLcuSession`; manual edits survive (B-117, D-146 Update).
 * - `userIdentified === false` (degraded snapshot, D-144): the user slot
 *   and ally slots are NOT touched — the mapper cannot tell the local
 *   player apart from allies, so filling them could silently mis-fill.
 *   Enemy picks and bans are unambiguous and still auto-fill.
 * - Bans: client bans are unioned into the ban list (cap `BAN_LIMIT`,
 *   deduplicated, order preserved). A ban the user removes while it is
 *   auto-supplied goes into `removedBans` and is never re-added; a ban
 *   the user adds manually stays manual even if the client also reports
 *   it (it only counts as auto when it came from the client).
 * - `confirmed` is the one-click confirm: it freezes every auto flag
 *   (current values become the user's own) and stops all further
 *   auto writes until `resumeLcuAutoFill`. Still-empty slots fill again
 *   after resume; confirmed slots never get overwritten because they
 *   are now manual.
 */

import { type ChampionId, type Role } from '@draftorb/shared';

import { BAN_LIMIT } from '../pick/draft-entry';
import type { LcuDraftSlot, LcuDraftSnapshot } from './lcu-map';

/** Slot value shape — identical to the pick screen's `DraftSlotState`. */
export interface LcuSlotValue {
  championId: ChampionId | null;
  role?: Role;
}

/** The draft fields auto-fill may write. */
export interface LcuDraftFields {
  user: LcuSlotValue;
  allies: readonly LcuSlotValue[];
  enemies: readonly LcuSlotValue[];
  bans: readonly ChampionId[];
}

/** Which aspects of one slot currently hold client-supplied values. */
export interface AutoSlotFlags {
  champion: boolean;
  role: boolean;
}

export interface LcuAutoFillState {
  /**
   * Per pick slot, keyed `'user'`, `'ally-<i>'`, `'enemy-<i>'` (see
   * `lcuSlotKey`). A missing key means the slot is fully manual/empty.
   */
  readonly slots: Readonly<Record<string, AutoSlotFlags>>;
  /** Ban ids currently supplied by the client (drives the "auto" badge). */
  readonly autoBans: readonly ChampionId[];
  /** Ban ids the user removed while auto-supplied; never re-added. */
  readonly removedBans: readonly ChampionId[];
  /** One-click confirm: freezes auto-fill until `resumeLcuAutoFill`. */
  readonly confirmed: boolean;
}

export const EMPTY_LCU_AUTO_STATE: LcuAutoFillState = {
  slots: {},
  autoBans: [],
  removedBans: [],
  confirmed: false,
};

export type LcuSlotKind = 'user' | 'ally' | 'enemy';

/** Stable auto-state key for a pick slot (`'user'`, `'ally-0'`, `'enemy-4'`). */
export function lcuSlotKey(kind: LcuSlotKind, index = 0): string {
  return kind === 'user' ? 'user' : `${kind}-${index}`;
}

/** Auto flags of one slot; both false when the key is absent. */
export function lcuSlotAutoFlags(auto: LcuAutoFillState, key: string): AutoSlotFlags {
  return auto.slots[key] ?? { champion: false, role: false };
}

/** True while at least one field still carries a visible "auto" state. */
export function hasLcuAutoFields(auto: LcuAutoFillState): boolean {
  return Object.keys(auto.slots).length > 0 || auto.autoBans.length > 0;
}

interface SlotMerge {
  slot: LcuSlotValue;
  flags: AutoSlotFlags;
  changed: boolean;
}

/** Returns `record` without `key` (eslint forbids dynamic `delete`). */
function withoutSlotKey(
  record: Readonly<Record<string, AutoSlotFlags>>,
  key: string,
): Record<string, AutoSlotFlags> {
  const { [key]: _dropped, ...rest } = record;
  return rest;
}

/**
 * Merges one incoming client slot into the current value. `includeRole`
 * is false for the user slot (its role is the screen-level role selector,
 * surfaced separately as a one-click hint, not a slot field).
 */
function mergeSlotValue(
  current: LcuSlotValue,
  incoming: LcuDraftSlot | undefined,
  flags: AutoSlotFlags,
  includeRole: boolean,
): SlotMerge {
  let slot = current;
  let nextFlags = flags;
  let changed = false;

  const championId = incoming?.championId ?? null;
  if (championId !== null && (current.championId === null || flags.champion)) {
    if (current.championId !== championId) {
      slot = { ...slot, championId };
      changed = true;
    }
    if (!flags.champion) {
      nextFlags = { ...nextFlags, champion: true };
      changed = true;
    }
  }

  if (includeRole) {
    const role = incoming?.role;
    if (role !== undefined && (current.role === undefined || flags.role)) {
      if (current.role !== role) {
        slot = { ...slot, role };
        changed = true;
      }
      if (!flags.role) {
        nextFlags = { ...nextFlags, role: true };
        changed = true;
      }
    }
  }

  return { slot, flags: nextFlags, changed };
}

function sameIdList(a: readonly ChampionId[], b: readonly ChampionId[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

export interface LcuMergeResult {
  readonly fields: LcuDraftFields;
  readonly auto: LcuAutoFillState;
  /** True when fields or auto flags changed — skip setState otherwise. */
  readonly changed: boolean;
}

/**
 * Folds one champ-select snapshot into the draft fields. Pure: returns
 * new objects, never mutates `fields`/`auto`. See the module comment for
 * the full merge/override contract.
 */
export function applyLcuSnapshot(
  fields: LcuDraftFields,
  auto: LcuAutoFillState,
  snapshot: LcuDraftSnapshot,
): LcuMergeResult {
  if (auto.confirmed) return { fields, auto, changed: false };

  let changed = false;
  let slots: Record<string, AutoSlotFlags> = { ...auto.slots };
  const writeSlot = (key: string, merge: SlotMerge): LcuSlotValue => {
    if (merge.flags.champion || merge.flags.role) slots[key] = merge.flags;
    else slots = withoutSlotKey(slots, key);
    if (merge.changed) changed = true;
    return merge.slot;
  };

  // The user slot takes the champion only; the detected role is handled
  // by the screen-level role hint, never written into the slot.
  let user = fields.user;
  if (snapshot.userIdentified) {
    const merge = mergeSlotValue(
      user,
      { championId: snapshot.userChampionId },
      lcuSlotAutoFlags(auto, lcuSlotKey('user')),
      false,
    );
    user = writeSlot(lcuSlotKey('user'), merge);
  }

  // Allies are positional (`myTeam` order minus the local player). When
  // the local player is unidentified the mapper cannot exclude them, so
  // ally slots stay untouched rather than risk mis-filling (D-144).
  let allies = fields.allies;
  if (snapshot.userIdentified) {
    allies = fields.allies.map((slot, index) => {
      const merge = mergeSlotValue(
        slot,
        snapshot.allies[index],
        lcuSlotAutoFlags(auto, lcuSlotKey('ally', index)),
        true,
      );
      return writeSlot(lcuSlotKey('ally', index), merge);
    });
  }

  const enemies = fields.enemies.map((slot, index) => {
    const merge = mergeSlotValue(
      slot,
      snapshot.enemies[index],
      lcuSlotAutoFlags(auto, lcuSlotKey('enemy', index)),
      true,
    );
    return writeSlot(lcuSlotKey('enemy', index), merge);
  });

  // Bans: union of current + client bans minus user-removed ids, capped.
  // Ownership (B-116): an id already listed stays auto only if it was auto
  // before (a manual ban the client also reports stays manual); an id this
  // call appends is auto; an id blocked by the cap is not listed, so not auto.
  const removed = new Set(auto.removedBans);
  const wasAuto = new Set(auto.autoBans);
  const wanted = snapshot.bans.filter((id) => !removed.has(id));
  let bans = fields.bans;
  const autoBans: ChampionId[] = [];
  for (const id of wanted) {
    if (bans.includes(id)) {
      if (wasAuto.has(id)) autoBans.push(id);
    } else if (bans.length < BAN_LIMIT) {
      bans = [...bans, id];
      autoBans.push(id);
      changed = true;
    }
  }

  const nextAuto: LcuAutoFillState = {
    slots,
    autoBans,
    removedBans: auto.removedBans,
    confirmed: false,
  };
  if (!sameIdList(auto.autoBans, autoBans)) changed = true;

  const nextFields: LcuDraftFields = { user, allies, enemies, bans };
  return { fields: nextFields, auto: nextAuto, changed };
}

/**
 * New champ select (B-117): drops every value the client still owns — auto
 * champions and roles, auto bans — and resets the auto memory. Manual edits
 * survive. A confirmed draft stays as it is (nothing is auto any more).
 * Pure: never mutates its inputs.
 */
export function startLcuSession(fields: LcuDraftFields, auto: LcuAutoFillState): LcuMergeResult {
  let changed = false;
  const clear = (slot: LcuSlotValue, key: string): LcuSlotValue => {
    const flags = auto.slots[key];
    if (flags === undefined) return slot;
    let next = slot;
    if (flags.champion && next.championId !== null) next = { ...next, championId: null };
    if (flags.role && next.role !== undefined) {
      const { role: _role, ...rest } = next;
      next = rest;
    }
    if (next !== slot) changed = true;
    return next;
  };
  const autoBans = new Set(auto.autoBans);
  const bans = fields.bans.filter((id) => !autoBans.has(id));
  if (bans.length !== fields.bans.length) changed = true;
  const nextFields: LcuDraftFields = {
    user: clear(fields.user, lcuSlotKey('user')),
    allies: fields.allies.map((slot, i) => clear(slot, lcuSlotKey('ally', i))),
    enemies: fields.enemies.map((slot, i) => clear(slot, lcuSlotKey('enemy', i))),
    bans,
  };
  if (
    Object.keys(auto.slots).length > 0 ||
    auto.autoBans.length > 0 ||
    auto.removedBans.length > 0
  ) {
    changed = true;
  }
  const nextAuto: LcuAutoFillState = {
    slots: {},
    autoBans: [],
    removedBans: [],
    confirmed: auto.confirmed,
  };
  return { fields: nextFields, auto: nextAuto, changed };
}

/** Champ-select session boundary tracking over the poll states (B-117). */
export interface LcuSessionTracker {
  /** An idle or disabled poll was seen since the last snapshot. */
  readonly gap: boolean;
}

export const INITIAL_LCU_SESSION_TRACKER: LcuSessionTracker = { gap: false };

export type LcuPollKind = 'disabled' | 'idle' | 'snapshot' | 'unavailable' | 'error';

/**
 * A snapshot starts a new session only after at least one `idle` or
 * `disabled` poll since the last snapshot. A transient `error` or
 * `unavailable` tick inside one champ select does not, so it cannot wipe
 * the removed-ban memory; the very first snapshot does not either.
 */
export function trackLcuSession(
  tracker: LcuSessionTracker,
  kind: LcuPollKind,
): { tracker: LcuSessionTracker; sessionStart: boolean } {
  if (kind === 'snapshot') return { tracker: { gap: false }, sessionStart: tracker.gap };
  if (kind === 'idle' || kind === 'disabled')
    return { tracker: { gap: true }, sessionStart: false };
  return { tracker, sessionStart: false };
}

/**
 * One-click confirm: every current auto value becomes the user's own
 * (flags and ban badges cleared) and auto-fill stops writing until
 * `resumeLcuAutoFill`. Removed-ban memory is dropped too — nothing is
 * auto anymore.
 */
export function confirmLcuAutoFill(): LcuAutoFillState {
  return { slots: {}, autoBans: [], removedBans: [], confirmed: true };
}

/** Resumes auto-fill after a confirm; previously confirmed slots stay manual. */
export function resumeLcuAutoFill(auto: LcuAutoFillState): LcuAutoFillState {
  return { ...auto, confirmed: false };
}

/**
 * Records a user edit on one slot aspect: the matching auto flag clears
 * and the client stops writing that aspect. `aspect` undefined (a caller
 * that cannot tell champion from role) clears the whole slot key — the
 * safest reading of "the user touched this slot".
 */
export function markLcuSlotManual(
  auto: LcuAutoFillState,
  key: string,
  aspect?: 'champion' | 'role',
): LcuAutoFillState {
  const flags = auto.slots[key];
  if (flags === undefined) return auto;
  if (aspect === undefined) {
    return { ...auto, slots: withoutSlotKey(auto.slots, key) };
  }
  const next: AutoSlotFlags = { ...flags, [aspect]: false };
  const slots =
    next.champion || next.role ? { ...auto.slots, [key]: next } : withoutSlotKey(auto.slots, key);
  return { ...auto, slots };
}

/**
 * Records a user ban removal. When the removed id was auto-supplied it is
 * remembered in `removedBans` so the next snapshot cannot re-add it; the
 * "auto" badge disappears with it. Manual bans are unaffected.
 */
export function markLcuBanRemoved(
  auto: LcuAutoFillState,
  championId: ChampionId,
): LcuAutoFillState {
  if (!auto.autoBans.includes(championId)) return auto;
  return {
    ...auto,
    autoBans: auto.autoBans.filter((id) => id !== championId),
    removedBans: auto.removedBans.includes(championId)
      ? auto.removedBans
      : [...auto.removedBans, championId],
  };
}
