/**
 * Which rankings the pick screen shows (D-133, D-157). The general ranking is
 * always the champion-baseline one (no allies or enemies). The matchup ranking
 * runs the matchup layers with the validated backtest config when there is
 * one, and otherwise with the full experimental model, labelled as such.
 * Minimal roles (D-097: ADC, Mid) never use allies or enemies, so for them a
 * matchup ranking would equal the general one and is not shown.
 */

import { MINIMAL_ROLES } from '@draftorb/engine';
import type { Role } from '@draftorb/shared';

import type { MatchupConfig } from '../data/backtest-report';

/**
 * Full matchup model (no shrinkage), used while no backtest validates the
 * layers. A module constant so memo dependencies stay stable across renders.
 */
export const EXPERIMENTAL_MATCHUP_CONFIG: MatchupConfig = Object.freeze({
  enabled: true,
  shrinkK: 0,
});

export type RankingView = 'general' | 'matchup' | 'both';

/**
 * View the pick screen opens on (D-157 update, 2026-12-09): the general
 * ranking, because the default must show what is validated. The matchup and
 * "both" views stay one click away; the choice is session-only.
 */
export const DEFAULT_RANKING_VIEW: RankingView = 'general';

export interface MatchupMode {
  /** Config for the matchup ranking: the validated one, else the experimental one. */
  readonly config: MatchupConfig;
  /** True when the backtest validated the matchup layers for this role and patch. */
  readonly validated: boolean;
  /** The role is ranked on champion statistics only (D-097). */
  readonly minimalRole: boolean;
}

export function resolveMatchupMode(validated: MatchupConfig | null, role: Role): MatchupMode {
  return {
    config: validated ?? EXPERIMENTAL_MATCHUP_CONFIG,
    validated: validated !== null,
    minimalRole: MINIMAL_ROLES.includes(role),
  };
}

/** Which of the two rankings to compute and render for the selected view. */
export function visibleRankings(
  view: RankingView,
  minimalRole: boolean,
): { readonly general: boolean; readonly matchup: boolean } {
  if (minimalRole) return { general: true, matchup: false };
  return { general: view !== 'matchup', matchup: view !== 'general' };
}
