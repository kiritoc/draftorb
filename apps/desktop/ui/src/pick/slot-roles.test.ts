import { describe, expect, it } from 'vitest';

import type { ChampionRoleProbabilities, Role } from '@draftorb/shared';

import { teamRoleViews } from './enemy-roles';
import { buildSlotRoles } from './slot-roles';

const roleProb = {
  '10': { TOP: 0.9, MID: 0.1 },
  '11': { MID: 0.8, TOP: 0.2 },
  '12': { JUNGLE: 1 },
  '13': { SUPPORT: 0.7, ADC: 0.3 },
  '20': { MID: 1 },
} as ChampionRoleProbabilities;

const slot = (championId: number | null, role?: Role) =>
  role === undefined ? { championId } : { championId, role };

function roles(allies: ReturnType<typeof slot>[], userRole: Role = 'SUPPORT') {
  return buildSlotRoles({
    allyStoredRoles: allies.map((s) => s.role),
    allyViews: teamRoleViews(allies, roleProb, { side: 'ally', reservedRoles: [userRole] }),
    enemyViews: teamRoleViews(
      [slot(20), slot(null), slot(null), slot(null), slot(null)],
      roleProb,
      {
        side: 'enemy',
      },
    ),
    liveRoleByTarget: null,
  });
}

describe('buildSlotRoles', () => {
  it('shows "likely" captions on allies the engine inferred', () => {
    const result = roles([slot(10), slot(12), slot(null), slot(null)]);
    expect(result[1]).toEqual({ role: 'TOP', confirmed: false });
    expect(result[2]).toEqual({ role: 'JUNGLE', confirmed: false });
    expect(result[3]).toBeNull();
  });

  it('confirms a role the player forced and re-infers the other allies around it', () => {
    const result = roles([slot(10, 'MID'), slot(11), slot(null), slot(null)]);
    expect(result[1]).toEqual({ role: 'MID', confirmed: true });
    expect(result[2]).toEqual({ role: 'TOP', confirmed: false });
  });

  it('never gives two allies, or an ally and the user, the same role', () => {
    const result = roles([slot(13), slot(10), slot(11), slot(12)]);
    const allyRoles = result.slice(1, 5).map((entry) => entry?.role);
    expect(new Set(allyRoles).size).toBe(allyRoles.length);
    expect(allyRoles).not.toContain('SUPPORT');
  });

  it('keeps enemy inferences as "likely" and leaves empty slots blank', () => {
    const result = roles([slot(null), slot(null), slot(null), slot(null)]);
    expect(result[5]).toEqual({ role: 'MID', confirmed: false });
    expect(result[6]).toBeNull();
    expect(result[0]).toBeNull();
  });

  it('uses a live role as confirmed and falls back to a stored role without resolver data', () => {
    const live = buildSlotRoles({
      allyStoredRoles: [undefined, undefined, undefined, undefined],
      allyViews: [],
      enemyViews: [],
      liveRoleByTarget: [null, 'TOP', null, null, null, null, null, null, null, null],
    });
    expect(live[1]).toEqual({ role: 'TOP', confirmed: true });
    const stored = buildSlotRoles({
      allyStoredRoles: ['ADC', undefined, undefined, undefined],
      allyViews: [],
      enemyViews: [],
      liveRoleByTarget: null,
    });
    expect(stored[1]).toEqual({ role: 'ADC', confirmed: true });
  });
});
