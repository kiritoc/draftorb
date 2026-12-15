/**
 * @draftorb/shared — Observed finished-item order per role (D-177).
 *
 * `roles/<ROLE>/item-priors.json`: how often expert players bought each
 * finished item as their k-th finished item (k = finished items owned before
 * the purchase, plus one), at three levels: every champion of the role, one
 * champion class, one champion. Counts are per-player capped and each row
 * passes the D-102 distinct-player gate, so a thin champion simply has no
 * row and the engine backs off to its class, then to the role.
 *
 * These are purchase counts, not win rates: the engine uses them as the
 * prior of its ranking and the UI phrases them as "N % of players bought it
 * here", never as a cause or a win rate.
 */

import { z } from 'zod';

import { championClassSchema } from './shop.js';

/** `{ itemId: count }`, counts after the per-player cap. */
const countsSchema = z.record(z.string(), z.number().nonnegative());

/**
 * Context keys of a purchase, computed by the engine's `priorContextKeys`:
 * `profile:AD|AP|mixed` (enemy damage, threat and lane weighted), `team:` and
 * `me:` followed by `ahead|even|behind` (my team's lead, my own lead).
 */
export const itemPriorContextSchema = z
  .object({
    role: countsSchema,
    classes: z.partialRecord(championClassSchema, countsSchema),
  })
  .strict();
export type ItemPriorContext = z.infer<typeof itemPriorContextSchema>;

export const itemPriorSlotSchema = z
  .object({
    role: countsSchema,
    classes: z.partialRecord(championClassSchema, countsSchema),
    champions: z.record(z.string(), countsSchema),
    /** The same counts split by context (role and class levels only). */
    contexts: z.record(z.string(), itemPriorContextSchema),
    /** Distinct players behind the `role` counts. */
    players: z.number().int().nonnegative(),
    /** Distinct players behind each class's and champion's counts (D-102). */
    classPlayers: z.partialRecord(championClassSchema, z.number().int().nonnegative()),
    championPlayers: z.record(z.string(), z.number().int().nonnegative()),
  })
  .strict();
export type ItemPriorSlot = z.infer<typeof itemPriorSlotSchema>;

export const itemPriorsExportSchema = z
  .object({
    schemaVersion: z.literal(1),
    patch: z.string().min(1),
    myRole: z.enum(['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT']),
    /** Patches whose games were counted. */
    patches: z.array(z.string()),
    /** Keys "1".."5"; "5" also holds later slots. */
    slots: z.record(z.string(), itemPriorSlotSchema),
  })
  .strict();
export type ItemPriorsExport = z.infer<typeof itemPriorsExportSchema>;
