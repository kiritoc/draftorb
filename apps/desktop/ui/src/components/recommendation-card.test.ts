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

describe('RecommendationCard layout (BL-066)', () => {
  const base: Recommendation = {
    championId: 16,
    rank: 3,
    score: 0.5174,
    poolRank: 1,
    reasons: [{ type: 'lane', with: [89], level: 1, deltaPp: 1.2, lowData: false }],
    reliability: { nEff: 4529.4, lowData: false },
    warnings: ['offRole'],
  };
  function render(recommendation: Recommendation, extra: Record<string, unknown> = {}): string {
    return renderToStaticMarkup(
      createElement(RecommendationCard, {
        recommendation,
        champions,
        rankBucket: 'DIAMOND',
        pickShare: { kind: 'rate', share: 0.035, nEff: 5376 },
        ...extra,
      }),
    );
  }

  it('formats numbers en-US with no space before the percent sign', () => {
    const html = render(base);
    expect(html).toContain('51.7% win');
    expect(html).toContain('>4,529<');
    expect(html).toContain('>5,376<');
    expect(html).toContain('>3.5%<');
    expect(html).not.toMatch(/\d %/);
    expect(html).not.toMatch(/\d,\d(?!\d{2})/);
  });

  it('names each mini-grid cell after what it is and lays them out in two columns', () => {
    const html = render(base);
    expect(html).toContain('grid grid-cols-2');
    expect(html).not.toContain('sm:grid-cols-4');
    expect(html).toContain('>Diamond effective games<');
    expect(html).toContain('>Pick share<');
    expect(html).toContain('>All-rank effective games<');
    expect(html).toContain('>Data scope<');
    expect(html).toContain('>all ranks<');
  });

  it('shows the pool badge on its own line, tinted, with the overall rank in the header', () => {
    const html = render(base);
    expect(html).toContain('In your pool · #1');
    expect(html).toContain('bg-indigo-100');
    expect(html).toContain('#3');
  });

  it('keeps the low-data warning next to the sample value', () => {
    const html = render({ ...base, reliability: { nEff: 12, lowData: true } });
    expect(html).toMatch(/>12<span[^>]*>⚠ low data/);
  });

  it('puts reasons and warnings in rows the density CSS can hide, without truncation', () => {
    const html = render(base);
    expect(html).toContain('reco-reasons');
    expect(html).toContain('reco-warnings');
    expect(html).not.toContain('truncate');
    expect(html).toContain('min-w-0 break-words');
  });

  it('omits the pick-share cells when there is no pick-share data', () => {
    const html = render(base, { pickShare: undefined });
    expect(html).not.toContain('Pick share');
    expect(html).not.toContain('Data scope');
    expect(html).toContain('Diamond effective games');
  });

  it('shows no pool badge for a champion outside the pool', () => {
    const { poolRank: _poolRank, ...outside } = base;
    expect(render(outside)).not.toContain('In your pool');
  });

  it('shows the pre-filled note only on the card of the suggested champion', () => {
    expect(render(base, { prefilledInYou: true })).toContain('★ Pre-filled in “You”');
    expect(render(base)).not.toContain('Pre-filled');
  });

  it('puts the note between the header and the pool badge', () => {
    const html = render(base, { prefilledInYou: true });
    expect(html.indexOf('Pre-filled')).toBeGreaterThan(html.indexOf('51.7% win'));
    expect(html.indexOf('Pre-filled')).toBeLessThan(html.indexOf('In your pool'));
  });
});
