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
 * declared; every other field (summoner names, spell ids, cell ids...) is
 * ignored on purpose.
 */
export const lcuParticipantSchema = z.object({
  championId: z.number().int().nonnegative().optional(),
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

export const lcuSessionSchema = z.object({
  status: z.string().optional(),
  myTeam: z.array(lcuParticipantSchema).optional(),
  enemyTeam: z.array(lcuParticipantSchema).optional(),
  actions: z.array(lcuActionSchema).optional(),
});
export type LcuSession = z.infer<typeof lcuSessionSchema>;
