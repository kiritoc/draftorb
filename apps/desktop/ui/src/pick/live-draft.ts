/**
 * Live draft view (BL-066): a pure read model derived from the LCU poll
 * state. It never writes the draft — the snapshot -> draft merge stays in
 * `lcu-autofill` (`applyLcuSnapshot`), the only sync path (D-146).
 *
 * Limitations of the real snapshot (`LcuDraftSnapshot`, not editable here):
 * - It carries no cell ids, so the user's pick position and which team
 *   picks first CANNOT be derived: both stay `null` and the manual
 *   controls remain editable. (Planned derivation once the mapper exposes
 *   cell ids: position = cellId % 5 + 1, first team = cells 0-4.)
 * - It cannot tell a hovered champion from a locked-in one: the mapper
 *   treats any non-zero `championId` as picked (D-144), so a hovered pick
 *   counts as locked until the mapper exposes the difference.
 * - Allies arrive as "myTeam minus the local player" in myTeam order,
 *   which is exactly the ordinal layout of `PICK_TARGETS` (1-4).
 */

import type { ChampionId, Role } from '@draftorb/shared';

import type { LcuDraftSlot } from '../lcu/lcu-map';
import type { LcuPollState } from '../lcu/lcu-client';
import type { UserPosition } from './draft-order';

const ALLY_COUNT = 4;
const ENEMY_COUNT = 5;

export interface LiveSlot {
  readonly championId: ChampionId | null;
  readonly role: Role | null;
}

export interface LiveDraft {
  /** Local player's pick position in the ally team; `null` when not derivable (see above). */
  readonly userPosition: UserPosition | null;
  /** Whether the local player's team picks first; `null` when not derivable. */
  readonly playerTeamFirst: boolean | null;
  readonly user: LiveSlot;
  /** The 4 other allies in ordinal order (PICK_TARGETS 1-4), padded with empty slots. */
  readonly allies: readonly LiveSlot[];
  /** The 5 enemies; the role is always `null` (enemy roles are never confirmed). */
  readonly enemies: readonly LiveSlot[];
}

export interface LiveTargets {
  readonly userChampionId: ChampionId | null;
  readonly allyChampionIds: readonly (ChampionId | null)[];
  readonly enemyChampionIds: readonly (ChampionId | null)[];
  /** One entry per PICK_TARGETS index (0 = you, 1-4 allies, 5-9 enemies). */
  readonly roleByTarget: readonly (Role | null)[];
}

const EMPTY_SLOT: LiveSlot = { championId: null, role: null };

function toLiveSlot(slot: LcuDraftSlot | undefined, withRole: boolean): LiveSlot {
  if (slot === undefined) return EMPTY_SLOT;
  return { championId: slot.championId, role: withRole ? (slot.role ?? null) : null };
}

function padded(slots: readonly LiveSlot[], length: number): LiveSlot[] {
  return Array.from({ length }, (_, index) => slots[index] ?? EMPTY_SLOT);
}

/**
 * Live draft of the current poll, or `null` when there is no usable
 * champ-select snapshot or the local player is not identified (a degraded
 * snapshot cannot tell the player apart from allies).
 */
export function deriveLiveDraft(state: LcuPollState | null): LiveDraft | null {
  if (state === null || state.kind !== 'snapshot') return null;
  const draft = state.draft;
  if (!draft.userIdentified) return null;
  return {
    userPosition: null,
    playerTeamFirst: null,
    user: { championId: draft.userChampionId, role: draft.userRole },
    allies: padded(
      draft.allies.map((slot) => toLiveSlot(slot, true)),
      ALLY_COUNT,
    ),
    enemies: padded(
      draft.enemies.map((slot) => toLiveSlot(slot, false)),
      ENEMY_COUNT,
    ),
  };
}

/** Flattens a live draft into the pick screen's target layout (ordinal allies, enemies). */
export function liveDraftToTargets(live: LiveDraft): LiveTargets {
  return {
    userChampionId: live.user.championId,
    allyChampionIds: live.allies.map((slot) => slot.championId),
    enemyChampionIds: live.enemies.map((slot) => slot.championId),
    roleByTarget: [
      live.user.role,
      ...live.allies.map((slot) => slot.role),
      ...live.enemies.map(() => null),
    ],
  };
}

/**
 * Stable text key of what the live draft contains (champions and roles).
 * The poller emits a fresh object every 2 s; effects key on this string so
 * they only re-run when the draft actually changed.
 */
export function liveDraftKey(live: LiveDraft | null): string {
  if (live === null) return '';
  const targets = liveDraftToTargets(live);
  return JSON.stringify([
    targets.userChampionId,
    targets.allyChampionIds,
    targets.enemyChampionIds,
    targets.roleByTarget,
    live.userPosition,
    live.playerTeamFirst,
  ]);
}
