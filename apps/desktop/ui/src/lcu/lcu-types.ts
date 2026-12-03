/**
 * LCU champ-select contract (BL-041a / issue #97, SPECS §9).
 *
 * Two layers of schema:
 * - `lcuSnapshotResultSchema` validates the `lcu_champ_select_snapshot`
 *   Tauri command payload (the Rust side in `src-tauri/src/lcu.rs`).
 * - `lcuSessionSchema` leniently validates the raw
 *   `/lol-champ-select/v1/session` JSON; unknown fields are stripped so a
 *   client update cannot break the reader (fields we do not use, like
 *   summoner names, are never read — privacy by construction).
 */

import { z } from 'zod';

/** Payload returned by the `lcu_champ_select_snapshot` Tauri command. */
export const lcuSnapshotResultSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('disabled') }),
  z.object({
    state: z.literal('unavailable'),
    reason: z.string(),
    message: z.string().optional(),
  }),
  z.object({
    state: z.literal('ok'),
    phase: z.string(),
    session: z.unknown().nullable(),
  }),
]);
export type LcuSnapshotResult = z.infer<typeof lcuSnapshotResultSchema>;

/**
 * One champ-select participant. Only the fields the mapper needs are
 * declared; every other field (summoner names, spell ids...) is ignored on
 * purpose.
 */
export const lcuParticipantSchema = z.object({
  championId: z.number().int().nonnegative().optional(),
  /**
   * Participant cell id, matched against the session-level
   * `localPlayerCellId` (community-documented local-player strategy).
   * Optional: real payloads may omit it.
   */
  cellId: z.number().int().optional(),
  assignedPosition: z.string().optional(),
  selectedPosition: z.string().optional(),
  position: z.string().optional(),
  isPlayer: z.boolean().optional(),
  isBot: z.boolean().optional(),
});
export type LcuParticipant = z.infer<typeof lcuParticipantSchema>;

/** A completed/in-progress ban or pick action from the session. */
export const lcuActionSchema = z.object({
  type: z.string().optional(),
  completed: z.boolean().optional(),
  championId: z.number().int().nonnegative().optional(),
});
export type LcuAction = z.infer<typeof lcuActionSchema>;

/**
 * Session `actions`: public captures show an array of action groups (array
 * of arrays); the hand-made fixtures use a flat array. Both are accepted and
 * flattened (B-115, D-144 item 6 Update).
 */
const lcuActionsSchema = z
  .array(z.union([lcuActionSchema, z.array(lcuActionSchema)]))
  .transform((groups): LcuAction[] => groups.flat());

export const lcuSessionSchema = z.object({
  status: z.string().optional(),
  /**
   * Community-documented cell id of the local player; matched against
   * participant `cellId` before falling back to `isPlayer`. Optional:
   * absence is not an error, it just disables that strategy.
   */
  localPlayerCellId: z.number().int().optional(),
  myTeam: z.array(lcuParticipantSchema).optional(),
  /** The client's key for the enemy team (public captures). */
  theirTeam: z.array(lcuParticipantSchema).optional(),
  /** Fixture key kept for compatibility; `theirTeam` wins when both exist. */
  enemyTeam: z.array(lcuParticipantSchema).optional(),
  actions: lcuActionsSchema.optional(),
});
export type LcuSession = z.infer<typeof lcuSessionSchema>;
