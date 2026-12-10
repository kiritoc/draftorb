/**
 * Personalized list for the pick screen (D-162 item 1, SPECS §18.2-18.3).
 *
 * Blends the unchanged overall list with the configured profile's own
 * results through the engine's `personalize`. It is a separate output: it
 * never changes `score(c)`, ranks or the other lists (D-072, D-024). Pure,
 * so the screen derives it with `useMemo` like the recommendation lists.
 */
import { personalize, personalizeContext, personalizeScopeRole } from '@draftorb/engine';
import type {
  ChampionId,
  DraftInput,
  PersonalizedEntry,
  Recommendation,
  RecommendData,
} from '@draftorb/shared';
import type { ProfileLoad } from '../profile/profile-export';

export interface PersonalList {
  /** Profile owner's game name: the list is titled "<gameName>'s picks" (D-072). */
  readonly gameName: string;
  /** Entries in list order, ranks renumbered after leaving the user's pick out. */
  readonly entries: readonly PersonalizedEntry[];
  /** Engine error message; `entries` is empty when set. */
  readonly error: string | null;
}

export interface PersonalListInput {
  profileLoad: ProfileLoad;
  draftInput: DraftInput;
  data: RecommendData | null;
  /** The unchanged overall list the personalization blends with. */
  recommendations: readonly Recommendation[];
  /** The user's own pick, left out like in the other lists. */
  userChampionId: ChampionId | null;
  /** Evaluation time; the profile's recency weights depend on it. */
  nowMs: number;
}

/**
 * Null when there is nothing to show: no loaded profile, no data, no overall
 * list, or a role without in-scope profile games (Mid and ADC, D-097/D-136,
 * where every entry would be "insufficient data").
 */
export function buildPersonalList(input: PersonalListInput): PersonalList | null {
  const { profileLoad, draftInput, data, recommendations } = input;
  if (profileLoad.kind !== 'loaded' || data === null || recommendations.length === 0) return null;
  if (personalizeScopeRole(draftInput.userRole) === null) return null;

  const gameName = profileLoad.profile.riotId.gameName;
  try {
    const context = personalizeContext(draftInput, data);
    const result = personalize(recommendations, profileLoad.profile, context, data, input.nowMs);
    const entries = result.entries
      .filter((entry) => entry.championId !== input.userChampionId)
      .map((entry, index) => ({ ...entry, rank: index + 1 }));
    return { gameName, entries, error: null };
  } catch (error) {
    return {
      gameName,
      entries: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
