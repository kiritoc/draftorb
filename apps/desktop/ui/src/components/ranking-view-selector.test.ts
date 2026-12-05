import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { RankingView } from '../pick/matchup-mode';
import { RankingViewSelector } from './RankingViewSelector';

function render(value: RankingView, minimalRole = false): string {
  return renderToStaticMarkup(
    createElement(RankingViewSelector, { value, minimalRole, onChange: () => {} }),
  );
}

function pressed(html: string): string[] {
  return [...html.matchAll(/aria-pressed="true"[^>]*>([^<]+)</g)].map((match) => match[1] ?? '');
}

describe('RankingViewSelector', () => {
  it('offers General, Matchup and Both and marks the selected one', () => {
    const html = render('both');
    for (const label of ['General', 'Matchup', 'Both']) expect(html).toContain(`>${label}<`);
    expect(pressed(html)).toEqual(['Both']);
    expect(pressed(render('matchup'))).toEqual(['Matchup']);
    expect(pressed(render('general'))).toEqual(['General']);
  });

  it('is enabled for roles that use allies and enemies', () => {
    expect(render('both')).not.toContain('disabled=""');
  });

  it('locks to General with an explanation for Mid and ADC, whatever was selected', () => {
    const html = render('matchup', true);
    expect(pressed(html)).toEqual(['General']);
    expect(html.match(/disabled=""/g)?.length).toBe(3);
    expect(html).toContain('Mid and ADC are ranked on champion statistics only');
  });
});
