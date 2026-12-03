import { describe, expect, it } from 'vitest';

import { compareCodeUnits } from '../src/compare.js';

describe('compareCodeUnits (B-160)', () => {
  it('orders by UTF-16 code units, independent of the host locale', () => {
    // ':' (U+003A) sorts after '1' (U+0031); ICU 'en' says the opposite, 'th' says equal.
    expect(compareCodeUnits('1:14', '11:4')).toBeGreaterThan(0);
    expect(compareCodeUnits('1054:1,2003:1', '1054:12,003:1')).toBeLessThan(0);
    expect(compareCodeUnits('champion', 'global')).toBeLessThan(0);
  });

  it('is antisymmetric and zero only for equal strings', () => {
    expect(compareCodeUnits('b', 'a')).toBe(-compareCodeUnits('a', 'b'));
    expect(compareCodeUnits('same', 'same')).toBe(0);
  });
});
