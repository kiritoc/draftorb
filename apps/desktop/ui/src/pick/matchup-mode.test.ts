import { describe, expect, it } from 'vitest';

import {
  DEFAULT_RANKING_VIEW,
  EXPERIMENTAL_MATCHUP_CONFIG,
  resolveMatchupMode,
  visibleRankings,
} from './matchup-mode';

describe('DEFAULT_RANKING_VIEW (D-157 update, 2026-12-09)', () => {
  it('opens on the general ranking only, so the default shows what is validated', () => {
    expect(DEFAULT_RANKING_VIEW).toBe('general');
    expect(visibleRankings(DEFAULT_RANKING_VIEW, false)).toEqual({
      general: true,
      matchup: false,
    });
  });
});

const validated = { enabled: true as const, shrinkK: 12 };

describe('resolveMatchupMode', () => {
  it('uses the experimental model, flagged as not validated, without a backtest config', () => {
    const mode = resolveMatchupMode(null, 'SUPPORT');
    expect(mode.config).toBe(EXPERIMENTAL_MATCHUP_CONFIG);
    expect(mode.validated).toBe(false);
    expect(mode.minimalRole).toBe(false);
    // Same object on every call, so useMemo dependencies do not change per render.
    expect(resolveMatchupMode(null, 'JUNGLE').config).toBe(mode.config);
  });

  it('lets a validated backtest config win', () => {
    const mode = resolveMatchupMode(validated, 'SUPPORT');
    expect(mode.config).toBe(validated);
    expect(mode.validated).toBe(true);
  });

  it('flags Mid and ADC as minimal roles', () => {
    expect(resolveMatchupMode(null, 'ADC').minimalRole).toBe(true);
    expect(resolveMatchupMode(null, 'MID').minimalRole).toBe(true);
    expect(resolveMatchupMode(null, 'TOP').minimalRole).toBe(false);
  });
});

describe('visibleRankings', () => {
  it('shows what the view asks for', () => {
    expect(visibleRankings('general', false)).toEqual({ general: true, matchup: false });
    expect(visibleRankings('matchup', false)).toEqual({ general: false, matchup: true });
    expect(visibleRankings('both', false)).toEqual({ general: true, matchup: true });
  });

  it('never shows a separate matchup ranking for the minimal roles', () => {
    for (const view of ['general', 'matchup', 'both'] as const) {
      expect(visibleRankings(view, true)).toEqual({ general: true, matchup: false });
    }
  });
});
