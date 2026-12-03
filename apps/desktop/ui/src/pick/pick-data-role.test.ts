import { describe, expect, it } from 'vitest';

import type { PickData } from '../data/export-data';
import { pickDataForRole } from './pick-data-role';

const data = { patch: '16.22' } as unknown as PickData;

describe('pickDataForRole (B-113)', () => {
  it('returns null when nothing is loaded', () => {
    expect(pickDataForRole(null, 'TOP')).toBeNull();
  });

  it("returns null while the previous role's data is still loaded", () => {
    expect(pickDataForRole({ role: 'SUPPORT', data }, 'TOP')).toBeNull();
  });

  it('returns the loaded data for the matching role', () => {
    expect(pickDataForRole({ role: 'TOP', data }, 'TOP')).toBe(data);
  });
});
