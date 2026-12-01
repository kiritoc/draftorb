import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { Champion, Reason, Recommendation } from '@draftorb/shared';

import { RecommendationCard, warningText } from './RecommendationCard';

const champions: Champion[] = [
  { id: 89, name: 'Leona', icon: 'Leona.png', roles: ['SUPPORT'] },
  { id: 99, name: 'Lux', icon: 'Lux.png', roles: ['MID', 'SUPPORT'] },
  { id: 16, name: 'Soraka', icon: 'Soraka.png', roles: ['SUPPORT'] },
];

function card(reason: Reason): string {
  const recommendation: Recommendation = {
    championId: 16,
    rank: 1,
    score: 0.55,
    reasons: [reason],
    reliability: { nEff: 120, lowData: false },
    warnings: [],
  };
  return renderToStaticMarkup(createElement(RecommendationCard, { recommendation, champions }));
}

describe('RecommendationCard reason badges (B-166)', () => {
  it('words an ally synergy reason with "with", even when its level is negative', () => {
    const html = card({ type: 'synergy', with: [89], level: -2, deltaPp: -2.6, lowData: false });
    expect(html).toContain('with Leona');
    expect(html).not.toContain('vs Leona');
    expect(html).not.toContain('counter');
  });

  it('words a favourable enemy counter reason with "vs", never "synergy"', () => {
    const html = card({ type: 'counter', with: [99], level: 2, deltaPp: 2.7, lowData: false });
    expect(html).toContain('vs Lux');
    expect(html).not.toContain('synergy');
  });

  it('does not name a single champion on a lane reason', () => {
    const html = card({ type: 'lane', with: [89, 99], level: 1, deltaPp: 1.2, lowData: false });
    expect(html).not.toContain('Leona');
    expect(html).toContain('lane');
  });

  it('maps the countered-by role code to its display name', () => {
    expect(warningText('counteredBy:MID:89', champions)).toContain('(Mid)');
  });
});
