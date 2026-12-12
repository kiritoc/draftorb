import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ItemAdvice } from './ItemAdvice';

describe('ItemAdvice evidence and fallback display', () => {
  it('renders a thin-data rule badge and structured evidence label', () => {
    const html = renderToStaticMarkup(
      createElement(ItemAdvice, {
        iconVersion: null,
        advice: {
          kind: 'options',
          role: 'SUPPORT',
          options: [
            {
              itemId: 3047,
              name: 'Plated Steelcaps',
              icon: 'steelcaps.png',
              highlighted: true,
              source: 'analytic',
              statsLine: 'Rule fallback: thin data',
              reasons: ['behind -> durability'],
              fallbackLabel: 'Rule fallback: thin data',
              evidence: {
                ruleId: 'analytic-item-power',
                label: 'Rule fallback: analytic item power',
                strength: 'thin',
                conditions: ['state behind'],
              },
            },
          ],
          skip: [],
          scenarios: [
            {
              scenario: 'win',
              stateBucket: 'ahead',
              topItemNames: ['Plated Steelcaps'],
              fallback: true,
            },
          ],
        },
      }),
    );

    expect(html).toContain('Rule fallback: thin data');
    expect(html).toContain('behind');
  });

  it('renders like-for-like evidence for data-backed options', () => {
    const html = renderToStaticMarkup(
      createElement(ItemAdvice, {
        iconVersion: null,
        advice: {
          kind: 'options',
          role: 'TOP',
          options: [
            {
              itemId: 3131,
              name: 'Divine Sunderer',
              icon: 'sunderer.png',
              highlighted: false,
              source: 'data',
              statsLine: 'Players who bought it here won 55.0% (n≈50)',
              reasons: ['players who bought Divine Sunderer in this context won more often'],
              evidence: {
                ruleId: 'like-for-like:championSlot',
                label: 'Like-for-like evidence: championSlot',
                strength: 'strong',
                sampleCount: 50,
                conditions: ['slot 2', 'state ahead'],
              },
            },
          ],
          skip: [],
          scenarios: [],
        },
      }),
    );

    expect(html).toContain('Like-for-like evidence: championSlot');
  });
});
