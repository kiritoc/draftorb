/**
 * @draftorb/etl — Stable hash of a match id (D-169).
 *
 * Several pipeline decisions must look random yet be reproducible from the
 * match id alone: which pending timelines to fetch first, and (later) which
 * matches belong to the sealed holdout (D-161 item 2). Nothing is stored for
 * them, so the rule lives here and never changes silently.
 *
 * Each purpose has its own salt, so the orders are independent: a match that
 * sorts early for timelines is no more likely to be in the holdout.
 */
import { createHash } from 'node:crypto';

/** Salts are part of the rule: changing one reshuffles that purpose. */
export const HASH_SALT = {
  timeline: 'draftorb:timeline-sample:v1',
  holdout: 'draftorb:sealed-holdout:v1',
  /** Which matches of a patch the rolling evaluation keeps when it is capped (D-161). */
  rollingSample: 'draftorb:rolling-sample:v1',
  /** Seed of the masked drafts of the rolling evaluation (D-161 item 3). */
  rollingMask: 'draftorb:rolling-mask:v1',
} as const;

/** Unsigned 32-bit hash of `salt` and the match id (first 4 bytes of SHA-256). */
export function matchHash(salt: string, matchId: string): number {
  return createHash('sha256').update(`${salt}|${matchId}`).digest().readUInt32BE(0);
}
