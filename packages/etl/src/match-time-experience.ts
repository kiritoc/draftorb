/**
 * @draftorb/etl — Experience at the time of the match (D-169 item 2).
 *
 * `participants.champion_games` is the player's total number of stored games
 * on the champion, written to every row, so for an old match it includes
 * games played afterwards; `mastery_points` is the value when the match was
 * enriched. Neither says what the player knew at match time, and a model fed
 * with them would use the future. Experience is therefore recomputed here
 * from stored matches: the number of games the same player has on the same
 * champion strictly earlier in (created_at, match_id) order. No API call.
 *
 * It is a lower bound of the real experience: only matches that collection
 * stored are counted, and `prune` removes old ones. Use it as a relative
 * measure (for example log(1 + games_before)), never as an exact count.
 */
import type Database from 'better-sqlite3';

export interface MatchTimeExperienceRow {
  match_id: string;
  puuid: string;
  /** Stored games of this player on this champion before this match. */
  games_before: number;
}

/**
 * Streams one row per stored participant. Iterating (not loading all rows)
 * keeps memory flat on a database of a million participants (B-176).
 */
export function loadMatchTimeExperience(
  db: Database.Database,
): IterableIterator<MatchTimeExperienceRow> {
  return db
    .prepare(
      `SELECT p.match_id AS match_id,
              p.puuid AS puuid,
              ROW_NUMBER() OVER (
                PARTITION BY p.puuid, p.champion_id
                ORDER BY m.created_at, m.match_id
              ) - 1 AS games_before
       FROM participants p
       JOIN matches m ON m.match_id = p.match_id`,
    )
    .iterate() as IterableIterator<MatchTimeExperienceRow>;
}
