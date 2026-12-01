import { describe, expect, it } from 'vitest';

import { rankSchema } from '@draftorb/shared';

import { strings } from './strings';

describe('strings (B-167)', () => {
  it('names every rank of the rank selector', () => {
    expect(Object.keys(strings.rankNames).sort()).toEqual([...rankSchema.options].sort());
    expect(strings.rankNames.GRANDMASTER).toBe('Grandmaster');
  });

  it('formats a signed percentage-point delta', () => {
    expect(strings.deltaPp('−', '2.6')).toBe('−2.6pp');
  });
});
