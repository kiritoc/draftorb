import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG } from '../src/config.js';
import { scoreContextChain, type ChainContext, type ChainPickAgg } from '../src/context-chain.js';
import { shrink } from '../src/weighting.js';

function ctx(
  contextKey: string,
  contextLevel: number,
  picks: Record<string, ChainPickAgg>,
): ChainContext<ChainPickAgg> {
  const map = new Map(Object.entries(picks));
  let totalWinsE = 0;
  let totalGamesE = 0;
  for (const agg of map.values()) {
    totalWinsE += agg.winsE;
    totalGamesE += agg.gamesE;
  }
  return { contextKey, contextLevel, picks: map, totalWinsE, totalGamesE };
}

describe('scoreContextChain (B-118)', () => {
  it('returns picks in first-sighting order across the chain', () => {
    const scored = scoreContextChain(
      [
        ctx('lane', 3, { b: { winsE: 6, gamesE: 10, pickShare: 0.5 } }),
        ctx('global', 5, {
          a: { winsE: 30, gamesE: 50, pickShare: 0.4 },
          b: { winsE: 20, gamesE: 40, pickShare: 0.6 },
        }),
      ],
      40,
      DEFAULT_CONFIG,
    );
    expect(scored.map((s) => s.key)).toEqual(['b', 'a']);
  });

  it('shrinks a pick toward its own estimate in the next broader context', () => {
    const k = 40;
    const scored = scoreContextChain(
      [
        ctx('lane', 3, { x: { winsE: 6, gamesE: 10, pickShare: 1 } }),
        ctx('global', 5, { x: { winsE: 30, gamesE: 50, pickShare: 1 } }),
      ],
      k,
      DEFAULT_CONFIG,
    );
    const broad = shrink(30, 50, k, 0.5);
    expect(scored[0]?.score).toBeCloseTo(shrink(6, 10, k, broad), 12);
    expect(scored[0]?.ctx.contextKey).toBe('lane');
  });

  it('shrinks a pick absent from broader contexts toward the next pooled estimate', () => {
    const k = 40;
    const scored = scoreContextChain(
      [
        ctx('lane', 3, { y: { winsE: 6, gamesE: 10, pickShare: 1 } }),
        ctx('global', 5, { z: { winsE: 30, gamesE: 50, pickShare: 1 } }),
      ],
      k,
      DEFAULT_CONFIG,
    );
    const pooled = shrink(30, 50, k, 0.5);
    expect(scored.find((s) => s.key === 'y')?.score).toBeCloseTo(shrink(6, 10, k, pooled), 12);
  });

  it('scores a pick at the most specific context where it passes the evidence gate', () => {
    const scored = scoreContextChain(
      [
        ctx('lane', 3, { a: { winsE: 7, gamesE: 12, players: 5, pickShare: 0.3 } }),
        ctx('mix', 4, { a: { winsE: 60, gamesE: 100, players: 30, pickShare: 0.4 } }),
        ctx('global', 5, { a: { winsE: 160, gamesE: 300, players: 60, pickShare: 0.5 } }),
      ],
      40,
      DEFAULT_CONFIG,
    );
    expect(scored).toHaveLength(1);
    expect(scored[0]?.ctx.contextKey).toBe('mix');
    expect(scored[0]?.sufficient).toBe(true);
  });
});
