import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Champion, PersonalizedEntry } from '@draftorb/shared';
import type { PersonalList } from '../pick/personal-list';
import { strings } from '../strings';
import { PersonalPicksList } from './PersonalPicksList';

// SPECS §18.3, D-162: the list is titled "<gameName>'s picks" (never "For
// you"), shows the sample size and never a percentage when data is
// insufficient, and carries an "indicative" label until the priors are fitted.

const champions: Champion[] = [
  { id: 1, name: 'Leona', icon: 'Leona.png', roles: ['SUPPORT'] },
  { id: 2, name: 'Nami', icon: 'Nami.png', roles: ['SUPPORT'] },
  { id: 3, name: 'Soraka', icon: 'Soraka.png', roles: ['SUPPORT'] },
];

function entry(overrides: Partial<PersonalizedEntry>): PersonalizedEntry {
  return {
    championId: 2,
    rank: 1,
    overallRank: 3,
    metaScore: 0.51,
    personalizedScore: 0.56,
    profileWinRate: 0.62,
    nEff: 11.6,
    fallbackLevel: 4,
    deltaVsBaselinePp: 4,
    baselineWinRate: 0.58,
    baselineBucket: 'DIAMOND',
    insufficientData: false,
    ...overrides,
  };
}

function render(list: PersonalList, extra: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(
    createElement(PersonalPicksList, {
      list,
      champions,
      iconVersion: null,
      resetKey: 'draft-1',
      ...extra,
    }),
  );
}

const sufficient = entry({});
const thin = entry({
  championId: 3,
  rank: 2,
  overallRank: 1,
  profileWinRate: null,
  nEff: 1.2,
  fallbackLevel: null,
  deltaVsBaselinePp: null,
  baselineWinRate: null,
  baselineBucket: null,
  insufficientData: true,
});

describe('PersonalPicksList', () => {
  const html = render({ gameName: 'KiriToc', entries: [sufficient, thin], error: null });

  it("is titled with the profile owner's game name and labelled indicative", () => {
    expect(html).toContain('KiriToc&#x27;s picks');
    expect(html).not.toContain('For you');
    expect(html).toContain(strings.personalIndicative);
  });

  it('shows the blended win rate, the effective games, the level and the delta', () => {
    expect(html).toContain('Nami');
    expect(html).toContain('62% win');
    expect(html).toContain('11.6');
    expect(html).toContain(strings.personalLevel[4]);
    expect(html).toContain('+4 pp vs Diamond average');
    expect(html).toContain('#3');
  });

  it('shows the sample size and no percentage for a champion without enough games', () => {
    const card = render({ gameName: 'KiriToc', entries: [thin], error: null });
    expect(card).toContain('Soraka');
    expect(card).toContain(strings.personalInsufficient(1.2));
    expect(card).not.toContain('% win');
    expect(card).not.toContain(' pp vs ');
  });

  it('keeps the count label and paginates like the other lists', () => {
    const many = Array.from({ length: 7 }, (_, index) =>
      entry({ championId: index + 1, rank: index + 1 }),
    );
    const paged = render({ gameName: 'KiriToc', entries: many, error: null });
    expect(paged).toContain(strings.showingCount(5, 7));
    expect(paged).toContain(strings.showMore(2));
  });

  it('says so when the profile has nothing to rank', () => {
    expect(render({ gameName: 'KiriToc', entries: [], error: null })).toContain(
      strings.recommendationsEmpty,
    );
  });

  it('shows an engine failure instead of an empty list', () => {
    const failed = render({ gameName: 'KiriToc', entries: [], error: 'boom' });
    expect(failed).toContain(strings.loadFailed('boom'));
  });
});
