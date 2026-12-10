import { describe, expect, it } from 'vitest';
import { SEALED_HOLDOUT_FROM_MS, SEALED_HOLDOUT_PERCENT, isSealedHoldout } from './sealed-holdout';

// D-161 item 2 and D-169 item 4: membership is a fixed function of the match
// id and its creation time. Nothing is stored for it.

const AFTER = SEALED_HOLDOUT_FROM_MS + 3_600_000;
const ids = Array.from({ length: 10_000 }, (_, index) => `EUW1_${7_200_000_000 + index * 53}`);

describe('isSealedHoldout', () => {
  it('is deterministic', () => {
    for (const id of ids.slice(0, 50)) {
      expect(isSealedHoldout(id, AFTER)).toBe(isSealedHoldout(id, AFTER));
    }
  });

  it('never seals a match created before the adoption date', () => {
    const before = SEALED_HOLDOUT_FROM_MS - 1;
    expect(ids.some((id) => isSealedHoldout(id, before))).toBe(false);
  });

  it('seals the adoption instant itself, so the boundary is inclusive', () => {
    const sealedAtBoundary = ids.filter((id) => isSealedHoldout(id, SEALED_HOLDOUT_FROM_MS));
    const sealedAfter = ids.filter((id) => isSealedHoldout(id, AFTER));
    expect(sealedAtBoundary).toEqual(sealedAfter);
  });

  it('seals about the configured share of matches', () => {
    expect(SEALED_HOLDOUT_PERCENT).toBe(10);
    const share = ids.filter((id) => isSealedHoldout(id, AFTER)).length / ids.length;
    expect(share).toBeGreaterThan(0.09);
    expect(share).toBeLessThan(0.11);
  });

  it('does not depend on the time of the match once it is after the adoption date', () => {
    for (const id of ids.slice(0, 200)) {
      expect(isSealedHoldout(id, AFTER)).toBe(isSealedHoldout(id, AFTER + 86_400_000 * 30));
    }
  });

  it('uses match times in milliseconds, as the Riot API reports them', () => {
    // 2026-12-11T00:00:00Z in milliseconds; a value in seconds is far below it.
    expect(SEALED_HOLDOUT_FROM_MS).toBe(1_796_947_200_000);
    expect(ids.some((id) => isSealedHoldout(id, 1_796_947_200))).toBe(false);
  });
});
