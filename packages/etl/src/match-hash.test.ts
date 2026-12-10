import { describe, expect, it } from 'vitest';
import { HASH_SALT, matchHash } from './match-hash';

const ids = Array.from({ length: 2000 }, (_, index) => `EUW1_${7_100_000_000 + index * 37}`);

describe('matchHash (D-169)', () => {
  it('is deterministic and a 32-bit unsigned integer', () => {
    const value = matchHash(HASH_SALT.timeline, 'EUW1_7100000001');
    expect(matchHash(HASH_SALT.timeline, 'EUW1_7100000001')).toBe(value);
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThan(2 ** 32);
  });

  it('spreads sequential match ids evenly over ten buckets', () => {
    const counts = new Array<number>(10).fill(0);
    for (const id of ids) {
      const bucket = matchHash(HASH_SALT.timeline, id) % 10;
      counts[bucket] = (counts[bucket] ?? 0) + 1;
    }
    for (const count of counts) {
      // 200 expected per bucket; a loose band keeps the test stable.
      expect(count).toBeGreaterThan(140);
      expect(count).toBeLessThan(260);
    }
  });

  it('gives each purpose its own, uncorrelated order', () => {
    const both = ids.filter(
      (id) =>
        matchHash(HASH_SALT.timeline, id) % 10 === 0 && matchHash(HASH_SALT.holdout, id) % 10 === 0,
    ).length;
    // Independent salts: about 1% of ids (20 of 2000) fall in both buckets;
    // a shared hash would put every one of the 200 in both.
    expect(both).toBeLessThan(60);
  });

  it('uses different salts for the timeline sample and the sealed holdout', () => {
    expect(HASH_SALT.timeline).not.toBe(HASH_SALT.holdout);
  });
});
