import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { strings } from '../strings';
import { LcuStatusBar, type LcuStatusBarProps } from './LcuStatusBar';

const base: LcuStatusBarProps = {
  status: { kind: 'connected', text: 'x' },
  detectedRole: 'MID',
  currentRole: 'SUPPORT',
  onUseRole: () => {},
  autoActive: false,
  confirmed: false,
  onConfirm: () => {},
  onResume: () => {},
};

const render = (props: Partial<LcuStatusBarProps>): string =>
  renderToStaticMarkup(createElement(LcuStatusBar, { ...base, ...props }));

describe('LcuStatusBar detected role (B-153)', () => {
  it('explains a detected role that is not selectable instead of a dead button', () => {
    const html = render({ roleSelectable: false });
    expect(html).toContain('Detected role: Mid');
    expect(html).toContain(strings.roleNeedsData);
    expect(html).not.toContain('Use Mid');
  });

  it('offers the button for a selectable role', () => {
    expect(render({ roleSelectable: true })).toContain('Use Mid');
  });
});
