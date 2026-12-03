/**
 * Pure engine call for the pick screen (refactor R4): the screen derives
 * its lists with `useMemo(() => runRecommend(...))` instead of copying an
 * effect's result into state, so lists, reset key and pool ids always come
 * from the same render.
 */

import { DEFAULT_CONFIG, recommend } from '@draftorb/engine';
import type {
  DraftInput,
  InsufficientDataEntry,
  PoolUnavailableEntry,
  Recommendation,
  RecommendData,
} from '@draftorb/shared';

import type { MatchupConfig } from '../data/backtest-report';

export interface RecommendOutput {
  readonly recommendations: readonly Recommendation[];
  readonly poolRecommendations: readonly Recommendation[];
  readonly poolUnavailable: readonly PoolUnavailableEntry[];
  readonly insufficientData: readonly InsufficientDataEntry[];
  /** Engine error message; the lists are empty when set. */
  readonly error: string | null;
}

const EMPTY: RecommendOutput = {
  recommendations: [],
  poolRecommendations: [],
  poolUnavailable: [],
  insufficientData: [],
  error: null,
};

/**
 * Runs `recommend` for the loaded role data. Null data (still loading, or
 * another role's data, B-113) yields empty lists. D-133: the matchup layers
 * run only when the archived backtest report validates them for this role
 * on the loaded patch; a null config keeps the champion-baseline ranking.
 */
export function runRecommend(
  draftInput: DraftInput,
  data: RecommendData | null,
  matchupConfig: MatchupConfig | null,
): RecommendOutput {
  if (data === null) return EMPTY;
  try {
    const result = recommend(draftInput, data, {
      ...DEFAULT_CONFIG,
      matchupEnabled: matchupConfig?.enabled ?? false,
      matchupShrinkK: matchupConfig?.shrinkK ?? 0,
    });
    return {
      recommendations: result.recommendations,
      poolRecommendations: result.poolRecommendations ?? [],
      poolUnavailable: result.poolUnavailable ?? [],
      insufficientData: result.insufficientData,
      error: null,
    };
  } catch (err) {
    return { ...EMPTY, error: err instanceof Error ? err.message : String(err) };
  }
}
