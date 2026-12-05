/**
 * Team role inference view model (BL-015, SPECS §4; allies since BL-066).
 *
 * Wraps the engine's `resolveKnownSlots` — the same resolver `recommend`
 * uses — so the pick screen shows the role and confidence that actually
 * affect scoring. A manually chosen role is an override with confidence 1.
 * On the ally side the user's own role is reserved (D-050): no ally can be
 * inferred into it, so a team never holds the same role twice.
 */

import { resolveKnownSlots } from '@draftorb/engine';
import type { ChampionId, ChampionRoleProbabilities, Role, Slot } from '@draftorb/shared';

/** A draft slot that may still be empty (`championId: null`). */
export type EnemyRoleSlot = Omit<Slot, 'championId'> & {
  readonly championId: ChampionId | null;
};

export type EnemyRoleSource = 'manual' | 'auto' | 'inferred' | 'unresolved';

/** The same view model serves both teams. */
export type TeamRoleView = EnemyRoleView;

export interface EnemyRoleView {
  readonly championId: ChampionId;
  readonly source: EnemyRoleSource;
  readonly role: Role | null;
  readonly confidence: number | null;
}

/**
 * Returns one view per input slot (`null` for empty slots), aligned by index.
 * Manual roles are reported with confidence 1 only when the engine keeps them;
 * slots the engine drops (missing probabilities, ambiguous fixed roles) stay
 * `unresolved`. `autoRoleIndexes` marks slots whose role came from the LCU
 * auto-fill (BL-041b): they behave like manual fixed roles for the engine but
 * display as client-supplied, and a user role edit simply removes the index.
 */
export function teamRoleViews(
  slots: readonly EnemyRoleSlot[],
  roleProb: ChampionRoleProbabilities,
  options: {
    readonly side: 'ally' | 'enemy';
    /** Roles another member of the team already holds (ally side: the user's role). */
    readonly reservedRoles?: readonly Role[];
    readonly autoRoleIndexes?: ReadonlySet<number>;
  },
): readonly (EnemyRoleView | null)[] {
  const { side, reservedRoles = [], autoRoleIndexes } = options;
  const filled = slots.filter(
    (slot): slot is EnemyRoleSlot & { championId: ChampionId } => slot.championId !== null,
  );
  const resolved = resolveKnownSlots(
    filled.map((slot) =>
      slot.role === undefined ? { championId: slot.championId } : { ...slot, role: slot.role },
    ),
    side,
    roleProb,
    reservedRoles,
  );
  const byChampion = new Map(resolved.map((slot) => [slot.championId, slot]));

  return slots.map((slot, index) => {
    if (slot.championId === null) return null;
    const unresolved: EnemyRoleView = {
      championId: slot.championId,
      source: 'unresolved',
      role: null,
      confidence: null,
    };
    const known = byChampion.get(slot.championId);
    if (known === undefined) return unresolved;
    if (slot.role !== undefined) {
      if (!known.fixed || known.role !== slot.role) return unresolved;
      return {
        championId: slot.championId,
        source: autoRoleIndexes?.has(index) === true ? 'auto' : 'manual',
        role: known.role,
        confidence: known.confidence,
      };
    }
    return {
      championId: slot.championId,
      source: 'inferred',
      role: known.role,
      confidence: known.confidence,
    };
  });
}

/** Enemy-side view of `teamRoleViews` (no reserved roles). */
export function enemyRoleViews(
  slots: readonly EnemyRoleSlot[],
  roleProb: ChampionRoleProbabilities,
  autoRoleIndexes?: ReadonlySet<number>,
): readonly (EnemyRoleView | null)[] {
  return teamRoleViews(
    slots,
    roleProb,
    autoRoleIndexes === undefined ? { side: 'enemy' } : { side: 'enemy', autoRoleIndexes },
  );
}

/** Formats an engine confidence fraction for display (0.705 -> "71%"). */
export function formatRoleConfidence(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}
