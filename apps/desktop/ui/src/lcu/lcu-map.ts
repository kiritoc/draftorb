/**
 * Pure mapping from a raw LCU champ-select session to draft fields
 * (BL-041a / issue #97, SPECS §2/§9).
 *
 * The output deliberately mirrors the pick screen's slot shape
 * (`{ championId, role? }`, championId nullable) so BL-041b (#98) can
 * merge it into `DraftInput`/`DraftSlotState` without another adapter.
 * No I/O, no Tauri, no React — fully unit-testable with fixtures.
 *
 * Mapping assumptions (recorded in D-144):
 * - `championId > 0` is the locked/queued pick; `0` means "not picked yet".
 *   `championPickIntent` (hover) is ignored: only committed picks feed the
 *   draft so the fields do not flicker while browsing champions.
 * - Positions come from `assignedPosition`, then `selectedPosition`, then
 *   `position` (first valid wins). `NONE`/unknown values yield no role and
 *   the engine's role inference takes over, exactly like a manual slot.
 * - Enemy roles are filled when the client reports them: they are the real
 *   assigned positions, better than inference. The player can still
 *   override any field (AC of #98).
 * - The local player is the `myTeam` participant with `isPlayer: true`;
 *   its position becomes `userRole`. Without one, every `myTeam`
 *   participant is treated as an ally and `userRole` stays null.
 * - Bans are the session `actions` with `type: 'ban'` and
 *   `completed: true`, deduplicated, capped at the `DraftInput` limit of
 *   10 (SPECS §2).
 */

import { type ChampionId, type Role } from '@draftorb/shared';

import { lcuSessionSchema, type LcuParticipant, type LcuSession } from './lcu-types';

/** Slot shape shared with the pick screen's `DraftSlotState`. */
export interface LcuDraftSlot {
  championId: ChampionId | null;
  role?: Role;
}

export interface LcuDraftSnapshot {
  /** Raw session `status` (e.g. `CHOOSING`, `FINISHED`), or null. */
  sessionStatus: string | null;
  /** LCU gameflow phase that produced this snapshot (always `ChampSelect`). */
  phase: string;
  /** Drafted role of the local player, or null when unknown. */
  userRole: Role | null;
  /** Locked pick of the local player, or null while undecided. */
  userChampionId: ChampionId | null;
  /** Up to 4 allied picks (myTeam minus the local player). */
  allies: LcuDraftSlot[];
  /** Up to 5 enemy picks. */
  enemies: LcuDraftSlot[];
  /** Completed bans, deduplicated, at most 10. */
  bans: ChampionId[];
}

const ALLY_LIMIT = 4;
const ENEMY_LIMIT = 5;
const BAN_LIMIT = 10;

/** LCU position strings -> shared roles (SPECS §2 role enum). */
const POSITION_TO_ROLE: Readonly<Record<string, Role>> = {
  TOP: 'TOP',
  JUNGLE: 'JUNGLE',
  MIDDLE: 'MID',
  BOTTOM: 'ADC',
  UTILITY: 'SUPPORT',
};

function participantRole(participant: LcuParticipant): Role | undefined {
  for (const key of ['assignedPosition', 'selectedPosition', 'position'] as const) {
    const role = POSITION_TO_ROLE[participant[key] ?? ''];
    if (role !== undefined) return role;
  }
  return undefined;
}

function participantChampionId(participant: LcuParticipant): ChampionId | null {
  const id = participant.championId;
  return id !== undefined && id > 0 ? id : null;
}

function toSlot(participant: LcuParticipant): LcuDraftSlot {
  const slot: LcuDraftSlot = { championId: participantChampionId(participant) };
  const role = participantRole(participant);
  if (role !== undefined) slot.role = role;
  return slot;
}

/**
 * Maps a validated LCU session to draft fields. Returns `null` when the
 * payload does not match `lcuSessionSchema` at all (missing teams are fine
 * — they simply yield empty lists).
 */
export function mapLcuSession(session: LcuSession, phase = 'ChampSelect'): LcuDraftSnapshot {
  const myTeam = session.myTeam ?? [];
  const enemyTeam = session.enemyTeam ?? [];

  const userIndex = myTeam.findIndex((p) => p.isPlayer === true);
  const user = userIndex >= 0 ? myTeam[userIndex] : undefined;
  const allies = myTeam.filter((_, i) => i !== userIndex).slice(0, ALLY_LIMIT);

  const bans: ChampionId[] = [];
  const seenBans = new Set<ChampionId>();
  for (const action of session.actions ?? []) {
    if (action.type !== 'ban' || action.completed !== true) continue;
    const id = action.championId;
    if (id === undefined || id <= 0 || seenBans.has(id) || bans.length >= BAN_LIMIT) continue;
    seenBans.add(id);
    bans.push(id);
  }

  return {
    sessionStatus: session.status ?? null,
    phase,
    userRole: user === undefined ? null : (participantRole(user) ?? null),
    userChampionId: user === undefined ? null : participantChampionId(user),
    allies: allies.map(toSlot),
    enemies: enemyTeam.slice(0, ENEMY_LIMIT).map(toSlot),
    bans,
  };
}

/**
 * Validates raw session JSON and maps it. Returns `null` on schema
 * mismatch so callers can surface an error state instead of half data.
 */
export function mapLcuSessionJson(raw: unknown, phase = 'ChampSelect'): LcuDraftSnapshot | null {
  const parsed = lcuSessionSchema.safeParse(raw);
  if (!parsed.success) return null;
  return mapLcuSession(parsed.data, phase);
}
