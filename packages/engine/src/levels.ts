/**
 * @draftorb/engine — Shrinkage, level mapping, and baseline gate.
 *
 * Pure, deterministic. Implements the log-odds scoring chain from SPECS §5
 * and the D-021 layered shrinkage model: every layer is shrunk toward the
 * prediction of the layer below it, not toward a fixed prior (except the
 * baseline, which shrinks toward 0.5).
 *
 * Functions operate on equivalent counts (`gamesE`, `winsE`) — already
 * converted from weighted counts via T-020's `toEquivalentCounts`, so the
 * prior strengths `k` are in raw-game units.
 */

import { BASELINE_PRIOR_WINRATE, DEFAULT_CONFIG, LEVEL_THRESHOLDS_PP } from './config.js';
import type { RankWeightingConfig } from './config.js';
import { sigmoid, shrink } from './weighting.js';

/**
 * Shrink a win-rate estimate toward a prior probability `q` using `k`
 * equivalent-game prior strength (SPECS §5, D-021):
 *
 *   `pL = (winsE + k * q) / (gamesE + k)`
 *
 * This is a thin semantic wrapper around `shrink` for readability at call
 * sites in the scoring chain.
 */
export function layerWinRate(winsE: number, gamesE: number, k: number, q: number): number {
  return shrink(winsE, gamesE, k, q);
}

/**
 * The log-odds correction a single layer contributes to the running score
 * (SPECS §5, D-021):
 *
 *   `term = logit(pL) - logit(q)`
 *
 * where `pL` is the layer's shrunk win rate and `q` is the prior prediction
 * (the layer below). A positive term means the layer improves the prediction.
 *
 * `eps` clamps both probabilities to `[eps, 1 - eps]` so a perfect or empty
 * record never produces ±Infinity.
 */
export function layerTerm(pL: number, q: number, eps: number): number {
  return clampedLogit(pL, eps) - clampedLogit(q, eps);
}

/**
 * The pair term for a champion `c` against a known slot `s` (SPECS §5):
 *
 *   `pairTerm = logit((winsE + k*p0)/(gamesE + k)) - logit(p0)`
 *
 * where `p0` is the baseline win probability (the layer below the pairs).
 * Returns 0 when the pair is lowData (`gamesE < minGames`, SPECS §5) or empty.
 */
export function pairTerm(
  winsE: number,
  gamesE: number,
  k: number,
  p0: number,
  eps: number,
  minGames: number = DEFAULT_CONFIG.minGames,
): number {
  if (isLowData(gamesE, minGames)) {
    return 0;
  }
  const pL = layerWinRate(winsE, gamesE, k, p0);
  return layerTerm(pL, p0, eps);
}

/**
 * The lane term for an exact lane context, shrunk toward the running
 * prediction `q` (SPECS §5):
 *
 *   `laneTerm = logit((winsE + kLane*q)/(gamesE + kLane)) - logit(q)`
 *
 * Returns 0 when the context is lowData (`gamesE < minGames`) or empty.
 */
export function laneTerm(
  winsE: number,
  gamesE: number,
  kLane: number,
  q: number,
  eps: number,
  minGames: number = DEFAULT_CONFIG.minGames,
): number {
  if (isLowData(gamesE, minGames)) {
    return 0;
  }
  const pL = layerWinRate(winsE, gamesE, kLane, q);
  return layerTerm(pL, q, eps);
}

/**
 * Low-data rule (SPECS §5): a term whose `n_eff < minGames` contributes 0
 * and its reason is flagged `lowData`. Empty samples are always lowData.
 */
export function isLowData(nEff: number, minGames: number): boolean {
  // Written as a negated positive check so NaN counts as lowData.
  return !(nEff > 0 && nEff >= minGames);
}

/**
 * D-102/D-103 evidence gate for a single expert pick (rune page, spell
 * pair, starter bundle): the pick is usable evidence only when its
 * effective sample clears `minGames` AND its distinct-player count meets
 * `evidenceMinDistinctPlayers`. A missing `players` count fails closed —
 * exports that predate the field cannot prove the rule. Thin picks are
 * still returned (flagged `lowData`, surfaced as `insufficientData` by
 * the setup adapters) but must never outrank sufficient ones when the
 * display slots are filled (BL-031b review).
 */
export function meetsEvidenceGate(
  gamesE: number,
  players: number | undefined,
  config: RankWeightingConfig,
): boolean {
  return (
    !isLowData(gamesE, config.minGames) &&
    players !== undefined &&
    players >= config.evidenceMinDistinctPlayers
  );
}

/**
 * A layer's log-odds term plus its lowData flag (SPECS §5): a lowData term is
 * 0 and its reason must be flagged `lowData`.
 */
export interface LayerTermResult {
  term: number;
  lowData: boolean;
}

/**
 * `pairTerm` with the lowData flag and all parameters taken from `config`,
 * so callers cannot mix a tuned config with default thresholds.
 */
export function scorePair(
  winsE: number,
  gamesE: number,
  p0: number,
  config: RankWeightingConfig,
): LayerTermResult {
  return {
    term: pairTerm(winsE, gamesE, config.k, p0, config.eps, config.minGames),
    lowData: isLowData(gamesE, config.minGames),
  };
}

/**
 * D-133 partial pooling: shrink a matchup term toward 0 in proportion to its
 * effective sample, `term * gamesE / (gamesE + matchupShrinkK)`. `gamesE` is
 * the context's equivalent game count (SPECS §5 shrinkage units). A `k` of 0
 * (or a zero term) returns the term unchanged.
 */
export function matchupShrink(term: number, gamesE: number, config: RankWeightingConfig): number {
  const k = config.matchupShrinkK;
  if (k <= 0 || term === 0) return term;
  return term * (gamesE / (gamesE + k));
}

/**
 * `laneTerm` with the lowData flag and all parameters taken from `config`.
 */
export function scoreLane(
  winsE: number,
  gamesE: number,
  q: number,
  config: RankWeightingConfig,
): LayerTermResult {
  return {
    term: laneTerm(winsE, gamesE, config.kLane, q, config.eps, config.minGames),
    lowData: isLowData(gamesE, config.minGames),
  };
}

/**
 * Convert a log-odds term into a percentage-point delta, given the running
 * log-odds `x` before the term is applied (SPECS §5):
 *
 *   `deltaPp = 100 * (sigmoid(x + term) - sigmoid(x))`
 */
export function deltaPp(x: number, term: number): number {
  return 100 * (sigmoid(x + term) - sigmoid(x));
}

/**
 * Map a `deltaPp` to a reason level (SPECS §5, "like Karakal"):
 *
 *   |deltaPp| >= 4.5 → ±3
 *   |deltaPp| >= 2.5 → ±2
 *   |deltaPp| >= 1.0 → ±1
 *   otherwise → 0
 *
 * Any lowData reason (`n_eff < minGames`) maps to 0, for both signs.
 * Positive L2/L3 additionally require `n_eff >= highLevelMinGames` (config,
 * default 100); when that fails, a qualifying delta falls back to L1 instead
 * of disappearing. Negative levels (being countered) are not subject to the
 * `highLevelMinGames` gate.
 */
export function mapDeltaPpToLevel(
  deltaPp: number,
  nEff: number,
  minGames: number = DEFAULT_CONFIG.minGames,
  highLevelMinGames: number = DEFAULT_CONFIG.highLevelMinGames,
): number {
  if (!Number.isFinite(deltaPp) || !Number.isFinite(nEff)) {
    return 0;
  }
  const abs = Math.abs(deltaPp);
  if (abs < LEVEL_THRESHOLDS_PP.l1 || isLowData(nEff, minGames)) {
    return 0;
  }
  const sign = deltaPp < 0 ? -1 : 1;
  const highLevelsAllowed = sign < 0 || nEff >= highLevelMinGames;

  if (abs >= LEVEL_THRESHOLDS_PP.l3 && highLevelsAllowed) {
    return sign * 3;
  }
  if (abs >= LEVEL_THRESHOLDS_PP.l2 && highLevelsAllowed) {
    return sign * 2;
  }
  return sign * 1;
}

/**
 * `mapDeltaPpToLevel` with both n_eff gates taken from `config`.
 */
export function levelFromConfig(
  deltaPp: number,
  nEff: number,
  config: RankWeightingConfig,
): number {
  return mapDeltaPpToLevel(deltaPp, nEff, config.minGames, config.highLevelMinGames);
}

/**
 * Baseline gate (SPECS §5): a candidate whose baseline `n_eff` is below
 * `minGames` gets no score and no rank — it goes to `insufficientData`.
 */
export function baselineGate(nEff: number, minGames: number): boolean {
  return nEff >= minGames;
}

/**
 * Compute the baseline log-odds for a champion (SPECS §5):
 *
 *   `p0 = (winsE + k0 * 0.5) / (gamesE + k0)`
 *   `x  = logit(p0)`
 *
 * Shrinks the baseline win rate toward 0.5 with prior strength `k0` (default
 * 20 equivalent games). When `gamesE + k0 == 0`, returns `logit(0.5) = 0`.
 * Clamped to `[eps, 1 - eps]` to avoid ±Infinity.
 */
export function baselineLogOdds(winsE: number, gamesE: number, k0: number, eps: number): number {
  return clampedLogit(baselinePrior(winsE, gamesE, k0), eps);
}

/**
 * Baseline win probability `p0 = (winsE + k0 * 0.5) / (gamesE + k0)` (SPECS §5),
 * the prior the pair layer shrinks toward. Single source for `p0`.
 */
export function baselinePrior(winsE: number, gamesE: number, k0: number): number {
  return shrink(winsE, gamesE, k0, BASELINE_PRIOR_WINRATE);
}

/**
 * Logit with clamping to `[eps, 1 - eps]` (SPECS §5, golden-rule safety).
 */
function clampedLogit(p: number, eps: number): number {
  const clamped = Math.min(Math.max(p, eps), 1 - eps);
  return Math.log(clamped / (1 - clamped));
}
