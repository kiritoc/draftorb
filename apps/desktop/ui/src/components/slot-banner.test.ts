import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { Champion } from '@draftorb/shared';
import { popoverLeft, SlotBanner, targetLabel, type SlotBannerProps } from './SlotBanner';

const champions: Champion[] = [
  { id: 1, name: 'Ahri', icon: 'Ahri.png', roles: ['MID'] },
  { id: 2, name: 'Blitzcrank', icon: 'Blitzcrank.png', roles: ['SUPPORT'] },
  { id: 3, name: 'Leona', icon: 'Leona.png', roles: ['SUPPORT'] },
];

function render(overrides: Partial<SlotBannerProps> = {}): string {
  return renderToStaticMarkup(
    createElement(SlotBanner, {
      championIds: Array.from({ length: 10 }, () => null),
      champions,
      activeIndex: 1,
      onActiveIndex: () => {},
      renderEditor: () => null,
      bans: [],
      onRemoveBan: () => {},
      onBansClick: () => {},
      playerTeamFirst: true,
      onPlayerTeamFirstChange: () => {},
      userPosition: 5,
      onUserPositionChange: () => {},
      draftOrder: { playerTeamFirst: true, userPosition: 5 },
      ...overrides,
    }),
  );
}

describe('targetLabel', () => {
  it('labels allies by team position and skips the user (position 3: 1, 2, 4, 5)', () => {
    expect([1, 2, 3, 4].map((i) => targetLabel(i, 3))).toEqual([
      'Ally 1',
      'Ally 2',
      'Ally 4',
      'Ally 5',
    ]);
    expect(targetLabel(0, 3)).toBe('You');
    expect(targetLabel(5, 3)).toBe('Enemy 1');
    expect(targetLabel(9, 3)).toBe('Enemy 5');
  });

  it('is empty for the ban target', () => {
    expect(targetLabel(10, 5)).toBe('');
  });
});

describe('popoverLeft', () => {
  it('centres under the avatar and clamps to both edges', () => {
    expect(popoverLeft(500, 40, 1200)).toBe(500 + 20 - 144);
    expect(popoverLeft(0, 40, 1200)).toBe(16);
    expect(popoverLeft(1180, 40, 1200)).toBe(1200 - 304);
  });
});

describe('SlotBanner', () => {
  it('shows pick-number badges 1-10 for player-first order with the user at position 5', () => {
    const html = render();
    for (let n = 1; n <= 10; n += 1) expect(html).toContain(`title="Pick ${n}"`);
    // The user (A4) is pick 9; Ally 1 (A0) is pick 1.
    expect(html).toMatch(/title="Pick 9"[^>]*>9</);
  });

  it('numbers the user as pick 5 with position 3 and player team first', () => {
    const html = render({
      userPosition: 3,
      draftOrder: { playerTeamFirst: true, userPosition: 3 },
    });
    expect(html).toContain('Ally 4');
    expect(html).not.toContain('Ally 3');
  });

  it('renders the ban count with the 10 limit and a plus button below it', () => {
    expect(render({ bans: [1, 2] })).toContain('Bans (2 of 10)');
    expect(render({ bans: [1, 2] })).toContain('aria-label="Add ban"');
  });

  it('hides the plus button at the ban limit and allows zero bans', () => {
    const ten = Array.from({ length: 10 }, (_, i) => i + 1);
    expect(render({ bans: ten })).not.toContain('aria-label="Add ban"');
    expect(render({ bans: [] })).toContain('Bans (0 of 10)');
  });

  it('shows the suggestion with a dashed accent border and the (suggested) caption', () => {
    const html = render({ userSuggestion: { championId: 2, name: 'Blitzcrank' } });
    expect(html).toContain('Blitzcrank (suggested)');
    expect(html).toContain('border-dashed border-indigo-600');
    // The pick badge turns accent-coloured while a suggestion is shown.
    expect(html).toMatch(/bg-indigo-600[^>]*>9</);
  });

  it('shows the locked champion plainly, without the suggestion', () => {
    const ids = Array.from({ length: 10 }, (_, i) => (i === 0 ? 3 : null));
    const html = render({
      championIds: ids,
      userSuggestion: { championId: 2, name: 'Blitzcrank' },
    });
    expect(html).not.toContain('(suggested)');
    expect(html).toContain('Leona');
    expect(html).toContain('border-solid');
  });

  it('shows the empty state when there is neither a pick nor a suggestion', () => {
    expect(render()).toContain('No suggestion yet');
  });

  it('writes "likely" only on guessed roles, never on confirmed ones', () => {
    const roles = Array.from({ length: 10 }, () => null) as SlotBannerProps['slotRoles'] &
      unknown[];
    roles[1] = { role: 'MID', confirmed: true };
    roles[5] = { role: 'TOP', confirmed: false };
    const html = render({ slotRoles: roles });
    expect(html).toContain('>Mid<');
    expect(html).toContain('likely Top');
    expect(html).not.toContain('likely Mid');
  });

  it('locks the order controls and shows the auto hint', () => {
    const html = render({ playerTeamFirstLocked: true, userPositionLocked: true });
    expect(html.match(/disabled=""/g)?.length).toBe(2);
    expect(html).toContain('auto');
  });

  it('renders the position pill as a bounded number input', () => {
    const html = render();
    expect(html).toContain('type="number"');
    expect(html).toContain('min="1"');
    expect(html).toContain('max="5"');
    expect(html).toContain('/ 5');
  });

  it('keeps the ten slots on one line at 900px and swaps "vs" for team labels below', () => {
    const html = render();
    expect(html).toContain('min-[900px]:flex-nowrap');
    expect(html).toContain('min-[900px]:inline-flex');
    expect(html).toContain('Your team');
    expect(html).toContain('Enemy team');
  });

  it('omits the new controls when their props are not provided', () => {
    const html = render({
      playerTeamFirst: undefined,
      onPlayerTeamFirstChange: undefined,
      onUserPositionChange: undefined,
      draftOrder: undefined,
    });
    expect(html).not.toContain('My team first');
    expect(html).not.toContain('type="number"');
    expect(html).not.toContain('title="Pick ');
  });

  it('lays the You block out as a centred 124px column: avatar, label, position pill, caption', () => {
    const html = render({ userSuggestion: { championId: 2, name: 'Blitzcrank' } });
    expect(html).toContain('w-[124px] flex-col items-center');
    const order = ['h-[52px] w-[52px]', '>You<', 'Position', 'Blitzcrank (suggested)'].map((part) =>
      html.indexOf(part),
    );
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('uses 44px ally and enemy avatars on 62px columns with the 70px separator', () => {
    const html = render();
    expect(html).toContain('h-11 w-11');
    expect(html).toContain('w-[62px]');
    expect(html).toContain('h-[70px] w-px');
  });

  it('abbreviates role names like the mockup (Jgl, Supp)', () => {
    const roles = Array.from({ length: 10 }, () => null) as SlotBannerProps['slotRoles'] &
      unknown[];
    roles[2] = { role: 'JUNGLE', confirmed: false };
    roles[9] = { role: 'SUPPORT', confirmed: false };
    const html = render({ slotRoles: roles });
    expect(html).toContain('likely Jgl');
    expect(html).toContain('likely Supp');
  });

  it('has no card border around the banner (mockup A is flat)', () => {
    expect(render()).not.toMatch(/^<div class="[^"]*border/);
  });
});
