/**
 * @draftorb/engine — Shared scoring over a back-off context chain (B-118).
 *
 * Runes, summoner spells and starter bundles all score their picks over the
 * same chain of matched contexts (most specific first). Each pick's win rate
 * at a context is shrunk toward the same pick's estimate at the nearest
 * broader context where it has data; when the pick is absent from every
 * broader context, toward that context's pooled estimate; the broadest level
 * shrinks toward 0.5 (D-021 style, D-059 item 3).
 *
 * A pick is scored exactly once (D-059 item 4, amended 2026-11-30): at the
 * most specific matched context in which it passes the D-102 evidence gate;
 * when it passes in none, at its first (most specific) sighting. Every
 * reported number (win rate, n_eff, players, pick share, context) comes from
 * that one context. The three recommenders keep their own aggregation
 * types, final comparator, slice and output mapping.
 *
 * Pure and deterministic. Not re-exported from the package index.
 */

import type { RankWeightingConfig } from './config.js';
import { meetsEvidenceGate } from './levels.js';
import { shrink } from './weighting.js';

/** Prior win rate the broadest (global) context shrinks toward. */
const GLOBAL_PRIOR = 0.5;

export interface ChainPickAgg {
  readonly winsE: number;
  readonly gamesE: number;
  readonly players?: number;
  readonly pickShare: number;
}

export interface ChainContext<A extends ChainPickAgg> {
  readonly contextKey: string;
  readonly contextLevel: number;
  readonly picks: ReadonlyMap<string, A>;
  readonly totalWinsE: number;
  readonly totalGamesE: number;
}

export interface ScoredChainPick<A extends ChainPickAgg, C extends ChainContext<A>> {
  readonly key: string;
  /** The one context the pick is scored and reported at. */
  readonly ctx: C;
  readonly agg: A;
  readonly score: number;
  /** Whether `agg` passes the D-102 evidence gate (`meetsEvidenceGate`). */
  readonly sufficient: boolean;
}

/**
 * Scores every pick of `matched` (ordered most specific -> broadest) once.
 * `k` is the prior strength (`kRune`, `kSummoner` or `kStarter`). The
 * returned array is in first-sighting order.
 */
export function scoreContextChain<A extends ChainPickAgg, C extends ChainContext<A>>(
  matched: readonly C[],
  k: number,
  config: RankWeightingConfig,
): ScoredChainPick<A, C>[] {
  const m = matched.length;

  // Pooled estimate per context, broadest first: each context's total is
  // shrunk toward the pooled estimate of the next broader context.
  const ctxEst: number[] = new Array<number>(m).fill(GLOBAL_PRIOR);
  for (let j = m - 1; j >= 0; j--) {
    const ctx = matched[j];
    if (ctx === undefined) continue;
    const prior = j === m - 1 ? GLOBAL_PRIOR : ctxEst[j + 1];
    ctxEst[j] = shrink(ctx.totalWinsE, ctx.totalGamesE, k, prior ?? GLOBAL_PRIOR);
  }

  const memo = new Map<string, number>();
  const estimate = (key: string, j: number): number => {
    const memoKey = `${String(j)} ${key}`;
    const cached = memo.get(memoKey);
    if (cached !== undefined) return cached;
    const agg = matched[j]?.picks.get(key);
    if (agg === undefined) return GLOBAL_PRIOR;
    let prior = GLOBAL_PRIOR;
    let found = false;
    for (let kIdx = j + 1; kIdx < m; kIdx++) {
      if (matched[kIdx]?.picks.has(key)) {
        prior = estimate(key, kIdx);
        found = true;
        break;
      }
    }
    if (!found) {
      prior = j + 1 < m ? (ctxEst[j + 1] ?? GLOBAL_PRIOR) : GLOBAL_PRIOR;
    }
    const value = shrink(agg.winsE, agg.gamesE, k, prior);
    memo.set(memoKey, value);
    return value;
  };

  // Contexts are ordered specific -> broad: the first sighting is kept
  // unless it is thin and a broader context passes the evidence gate (B-118).
  // `Map.set` on an existing key keeps its position: the array stays in
  // first-sighting order.
  const scored = new Map<string, ScoredChainPick<A, C>>();
  for (let j = 0; j < m; j++) {
    const ctx = matched[j];
    if (ctx === undefined) continue;
    for (const [key, agg] of ctx.picks) {
      const sufficient = meetsEvidenceGate(agg.gamesE, agg.players, config);
      const existing = scored.get(key);
      if (existing !== undefined && (existing.sufficient || !sufficient)) continue;
      scored.set(key, { key, ctx, agg, score: estimate(key, j), sufficient });
    }
  }
  return [...scored.values()];
}
