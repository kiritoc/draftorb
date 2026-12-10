import { describe, expect, it } from 'vitest';

import { BASELINE_K0_BY_ROLE, indexBaselines } from '@draftorb/engine';
import type { BaselineTable } from '@draftorb/shared';

import { championMetaRecord } from './baseline-record';

// Rows: [championId, bucket, wins_w, games_w, games_w2, rawGames?].
// n_eff = games_w^2 / games_w2; gate is n_eff >= DEFAULT_CONFIG.minGames (25).
const table: BaselineTable = [
  // n_eff = 100^2/40 = 250 -> passes; p0 = (150 + k0/2) / (250 + k0), k0 per role.
  [1, 'DIAMOND', 60, 100, 40, 120],
  // n_eff = 50 -> passes on GOLD with a different win rate.
  [1, 'GOLD', 30, 50, 50, 60],
  // n_eff = 10 -> fails the baseline gate.
  [2, 'DIAMOND', 5, 10, 10, 12],
  // No weighted evidence (games_w = 0) -> gamesE = 0.
  [3, 'DIAMOND', 0, 0, 0, 0],
];

describe('championMetaRecord', () => {
  const index = indexBaselines(table, 'DIAMOND');

  it('returns the shrunk baseline win rate and n_eff for a passing row', () => {
    const k0 = BASELINE_K0_BY_ROLE.SUPPORT;
    const meta = championMetaRecord(index, 1, 'SUPPORT');
    expect(meta).not.toBeNull();
    expect(meta?.nEff).toBeCloseTo(250);
    expect(meta?.winRate).toBeCloseTo((150 + k0 / 2) / (250 + k0));
  });

  it('shrinks harder for a role whose champions differ less (D-168 item 1)', () => {
    const support = championMetaRecord(index, 1, 'SUPPORT')?.winRate ?? 0;
    const top = championMetaRecord(index, 1, 'TOP')?.winRate ?? 0;
    expect(BASELINE_K0_BY_ROLE.TOP).toBeGreaterThan(BASELINE_K0_BY_ROLE.SUPPORT);
    expect(top).toBeCloseTo((150 + BASELINE_K0_BY_ROLE.TOP / 2) / (250 + BASELINE_K0_BY_ROLE.TOP));
    // Both sit between the raw 60% and the 50% prior, TOP closer to 50%.
    expect(top).toBeGreaterThan(0.5);
    expect(top).toBeLessThan(support);
  });

  it('follows the rank bucket the index was built for', () => {
    const k0 = BASELINE_K0_BY_ROLE.SUPPORT;
    const gold = championMetaRecord(indexBaselines(table, 'GOLD'), 1, 'SUPPORT');
    // p0 = (30 + k0/2) / (50 + k0) on GOLD, a different row from DIAMOND.
    expect(gold?.winRate).toBeCloseTo((30 + k0 / 2) / (50 + k0));
  });

  it('returns null below the baseline gate, without evidence, or for an unknown champion', () => {
    expect(championMetaRecord(index, 2, 'SUPPORT')).toBeNull();
    expect(championMetaRecord(index, 3, 'SUPPORT')).toBeNull();
    expect(championMetaRecord(index, 999, 'SUPPORT')).toBeNull();
  });
});
