/**
 * @draftorb/etl — Sealed holdout membership (D-161 item 2, D-169 item 4).
 *
 * A fixed share of matches is set aside, chosen by a hash of the match id so
 * nothing needs to be stored: any run, on any machine, reaches the same
 * answer. Only matches created from the adoption date on are eligible, because
 * older ones were already used by `tune-priors` and the D-133 experiment.
 *
 * This module only defines membership. Excluding sealed matches from every
 * training and tuning step, and evaluating on them once per model version,
 * belong to the evaluation harness (D-161, roadmap step 3).
 */
import { HASH_SALT, matchHash } from './match-hash';

/**
 * First instant (UTC, milliseconds as in Riot's `gameCreation`) from which a
 * match can be sealed: 2026-12-11T00:00:00Z, after the last evaluation that
 * looked at patch 16.24 (2026-12-10). Changing it changes which matches are
 * sealed, so it is a decision, not a tuning knob.
 */
export const SEALED_HOLDOUT_FROM_MS = Date.UTC(2026, 11, 11);

/** Share of eligible matches that are sealed, in percent (D-161 item 2). */
export const SEALED_HOLDOUT_PERCENT = 10;

/** True when the match is in the sealed holdout. `createdAtMs` is `gameCreation`. */
export function isSealedHoldout(matchId: string, createdAtMs: number): boolean {
  if (createdAtMs < SEALED_HOLDOUT_FROM_MS) return false;
  return matchHash(HASH_SALT.holdout, matchId) % 100 < SEALED_HOLDOUT_PERCENT;
}
