/**
 * Role tag for the pick-screen dataset (B-113): `PickData` is role-specific
 * (baselines and pair/lane tables of one role), so data loaded for another
 * role must read as "still loading" instead of being ranked as the new role.
 */

import type { Role } from '@draftorb/shared';

import type { PickData } from '../data/export-data';

export interface LoadedPickData {
  readonly role: Role;
  readonly data: PickData;
}

/** The loaded dataset when it belongs to `role`, otherwise null (loading). */
export function pickDataForRole(loaded: LoadedPickData | null, role: Role): PickData | null {
  return loaded !== null && loaded.role === role ? loaded.data : null;
}
