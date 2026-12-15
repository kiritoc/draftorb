/**
 * @draftorb/etl — Item harness decision record (one JSONL line per record).
 *
 * A decision record is one completed-item purchase replayed from a stored
 * ranked game: the game state at the moment the player stood in the shop
 * deciding on that item, and the item actually bought. The record carries
 * no puuid, match id, Riot id or summoner name: `m` and `player` are run
 * indices, never derived from identifier text (public repository rules).
 */

// `z` comes through @draftorb/shared: zod is not a direct etl dependency.
import { championIdSchema, gameStateSchema, itemIdSchema, roleSchema, z } from '@draftorb/shared';

export const laneEntrySchema = z
  .object({
    role: roleSchema,
    championId: championIdSchema,
  })
  .strict();
export type LaneEntry = z.infer<typeof laneEntrySchema>;

export const decisionRecordSchema = z
  .object({
    /** Rank of the match id in the sorted `matches` table (0-based). */
    m: z.number().int().nonnegative(),
    patch: z.string().min(1),
    role: roleSchema,
    champ: championIdSchema,
    /** Player index, assigned in order of first appearance within one run. */
    player: z.number().int().nonnegative(),
    expert: z.boolean(),
    win: z.boolean(),
    /** Completed-item slot, `aggregate-items.ts` semantics (1..6). */
    slot: z.number().int().min(1).max(6),
    bought: itemIdSchema,
    boughtAt: z.number().nonnegative(),
    decisionAt: z.number().nonnegative(),
    /**
     * Total gold earned so far (timeline `totalGold`, not gold in hand),
     * interpolated between 5-minute snapshots; null without snapshots. Used to
     * check the engine's income estimate; the live game does not expose it.
     */
    goldEarned: z.number().int().nullable(),
    rankScore: z.number(),
    state: gameStateSchema,
    lane: z
      .object({
        allies: z.array(laneEntrySchema).max(4),
        enemies: z.array(laneEntrySchema).max(5),
      })
      .strict(),
  })
  .strict();
export type DecisionRecord = z.infer<typeof decisionRecordSchema>;
