import { describe, expect, it } from 'vitest';

import { pickLoadView, type PickLoadState } from './pick-load-view';

const base: PickLoadState = {
  noEligibleRole: false,
  loadError: null,
  noCache: false,
  hasData: false,
  dataReadyNonce: 1,
};

describe('pickLoadView (B-150)', () => {
  it('shows downloading while the launch download has not settled', () => {
    expect(pickLoadView({ ...base, noCache: true, dataReadyNonce: 0 })).toBe('downloading');
  });

  it('shows a neutral no-data state once the download settled without data', () => {
    expect(pickLoadView({ ...base, noCache: true, dataReadyNonce: 1 })).toBe('noData');
  });

  it('keeps real failures as errors', () => {
    expect(pickLoadView({ ...base, loadError: 'x', noCache: true })).toBe('error');
  });

  it('lets noEligibleRole win over everything', () => {
    expect(
      pickLoadView({
        noEligibleRole: true,
        loadError: 'x',
        noCache: true,
        hasData: true,
        dataReadyNonce: 0,
      }),
    ).toBe('noEligibleRole');
  });

  it('is ready with data and loading otherwise', () => {
    expect(pickLoadView({ ...base, hasData: true })).toBe('ready');
    expect(pickLoadView(base)).toBe('loading');
  });
});
