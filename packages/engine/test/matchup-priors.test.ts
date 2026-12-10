import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, MATCHUP_LANE_K, MATCHUP_PAIR_K } from '../src/config.js';
import { deltaPp, scoreLane, scorePair } from '../src/levels.js';

// D-172: the matchup persistence test (D-161 item 10) measured that pair
// cells need a prior strength of about 640 equivalent games and lane cells
// about 160, not the former 40 for both.
describe('matchup prior strengths', () => {
  it('default to the measured values', () => {
    expect(MATCHUP_PAIR_K).toBe(640);
    expect(MATCHUP_LANE_K).toBe(160);
    expect(DEFAULT_CONFIG.k).toBe(MATCHUP_PAIR_K);
    expect(DEFAULT_CONFIG.kLane).toBe(MATCHUP_LANE_K);
  });

  it('keeps a 100-game 60% pair cell within a few points of the baseline', () => {
    // (60 + 640 * 0.5) / (100 + 640) = 0.5135: +1.35 pp, where k = 40 gave +7.1 pp.
    const { term } = scorePair(60, 100, 0.5, DEFAULT_CONFIG);
    expect(deltaPp(0, term)).toBeCloseTo(1.35, 2);
    const weak = scorePair(60, 100, 0.5, { ...DEFAULT_CONFIG, k: 40 });
    expect(deltaPp(0, weak.term)).toBeCloseTo(7.14, 2);
  });

  it('shrinks a 100-game 60% lane cell toward the running prediction with kLane', () => {
    // (60 + 160 * 0.5) / (100 + 160) = 0.5385: +3.85 pp, where kLane = 40 gave +7.1 pp.
    const { term } = scoreLane(60, 100, 0.5, DEFAULT_CONFIG);
    expect(deltaPp(0, term)).toBeCloseTo(3.85, 2);
  });
});
