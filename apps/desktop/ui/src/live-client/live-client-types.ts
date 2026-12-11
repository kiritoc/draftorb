/**
 * Live Client Data API contract (BL-042a / issue #99, SPECS §9, D-147).
 *
 * Two layers of schema:
 * - `lcdSnapshotResultSchema` validates the `lcd_game_state_snapshot`
 *   Tauri command payload (the Rust side in `src-tauri/src/live_client.rs`).
 * - `lcdPlayerSchema`/`lcdGameStatsSchema` leniently validate the raw
 *   `/liveclientdata/playerlist` and `/liveclientdata/gamestats` JSON;
 *   unknown fields are stripped so a client update cannot break the reader
 *   (fields we do not use — summoner names, Riot IDs, rune pages — are
 *   never declared, so they are never read: privacy by construction).
 */

import { z } from 'zod';

/** Payload returned by the `lcd_game_state_snapshot` Tauri command. */
export const lcdSnapshotResultSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('disabled') }),
  z.object({
    state: z.literal('unavailable'),
    reason: z.string(),
    message: z.string().optional(),
  }),
  z.object({
    state: z.literal('ok'),
    /** Scheme that answered (D-150: HTTPS first, HTTP fallback); absent from older shells. */
    transport: z.enum(['https', 'http']).optional(),
    gameStats: z.unknown(),
    players: z.unknown(),
  }),
]);
export type LcdSnapshotResult = z.infer<typeof lcdSnapshotResultSchema>;
export type LcdTransport = 'https' | 'http';

/** `scores` block of one playerlist entry (KDA + creep score). */
export const lcdScoresSchema = z.object({
  kills: z.number().nonnegative().optional(),
  deaths: z.number().nonnegative().optional(),
  assists: z.number().nonnegative().optional(),
  creepScore: z.number().nonnegative().optional(),
  wardScore: z.number().nonnegative().optional(),
});
export type LcdScores = z.infer<typeof lcdScoresSchema>;

/** One inventory slot of a playerlist entry. */
export const lcdItemSchema = z.object({
  itemID: z.number().int().nonnegative(),
  count: z.number().nonnegative().optional(),
  slot: z.number().int().nonnegative().optional(),
});
export type LcdItem = z.infer<typeof lcdItemSchema>;

/**
 * One `/liveclientdata/playerlist` entry. Only the fields the mapper needs
 * are declared; `summonerName`, `riotId*`, `runes`, `abilities`,
 * `championStats` and friends are ignored on purpose.
 */
export const lcdPlayerSchema = z.object({
  championName: z.string().optional(),
  team: z.string().optional(),
  position: z.string().optional(),
  level: z.number().nonnegative().optional(),
  isBot: z.boolean().optional(),
  isDead: z.boolean().optional(),
  scores: lcdScoresSchema.optional(),
  items: z.array(lcdItemSchema).optional(),
});
export type LcdPlayer = z.infer<typeof lcdPlayerSchema>;

export const lcdPlayerListSchema = z.array(lcdPlayerSchema);
export type LcdPlayerList = z.infer<typeof lcdPlayerListSchema>;

/** `/liveclientdata/gamestats` — only the clock fields are declared. */
export const lcdGameStatsSchema = z.object({
  /** Seconds elapsed when present (some builds expose it directly). */
  gameTime: z.number().nonnegative().optional(),
  /** Fallback clock: {hours, minutes, seconds} breakdown. */
  gameLength: z
    .object({
      hours: z.number().nonnegative().optional(),
      minutes: z.number().nonnegative().optional(),
      seconds: z.number().nonnegative().optional(),
    })
    .optional(),
});
export type LcdGameStats = z.infer<typeof lcdGameStatsSchema>;
