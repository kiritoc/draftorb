/**
 * Role captions of the pick-screen avatars (BL-066, mockup A): a role the
 * player forced or the client assigned reads "Mid", an engine inference
 * reads "likely Mid". Pure view model over the engine's role resolution.
 */

import type { Role } from '@draftorb/shared';

import { PICK_TARGETS } from './draft-entry';
import type { TeamRoleView } from './enemy-roles';

export interface SlotRole {
  readonly role: Role;
  readonly confirmed: boolean;
}

export interface SlotRolesInput {
  /** Roles stored on the ally slots (manual or client-supplied). */
  readonly allyStoredRoles: readonly (Role | undefined)[];
  /** Resolver output per ally slot (empty before the data is loaded). */
  readonly allyViews: readonly (TeamRoleView | null)[];
  readonly enemyViews: readonly (TeamRoleView | null)[];
  /** Live roles per PICK_TARGETS index (0 = you), or null outside a live draft. */
  readonly liveRoleByTarget: readonly (Role | null)[] | null;
}

/** One entry per PICK_TARGETS index; the user slot has no caption. */
export function buildSlotRoles(input: SlotRolesInput): (SlotRole | null)[] {
  return PICK_TARGETS.map((target, index) => {
    if (target.kind === 'user') return null;
    if (target.kind === 'ally') {
      const liveRole = input.liveRoleByTarget?.[index] ?? null;
      if (liveRole !== null) return { role: liveRole, confirmed: true };
      const view = input.allyViews[target.index];
      if (view?.role == null) {
        // No resolver output (data not loaded): fall back to a stored role.
        const stored = input.allyStoredRoles[target.index];
        return stored === undefined ? null : { role: stored, confirmed: true };
      }
      return { role: view.role, confirmed: view.source === 'manual' || view.source === 'auto' };
    }
    // Enemies: only a role the player forced is confirmed; the client never
    // reports enemy roles, so everything else is a guess.
    const view = input.enemyViews[target.index];
    if (view?.role == null) return null;
    return { role: view.role, confirmed: view.source === 'manual' };
  });
}
