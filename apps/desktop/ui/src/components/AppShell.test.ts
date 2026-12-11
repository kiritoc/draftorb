import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { AppShell, type AppShellProps } from './AppShell';

const base: AppShellProps = {
  screen: 'pick',
  onScreenChange: () => {},
  dataStatus: { kind: 'none' },
  dataReadyNonce: 0,
  theme: 'system',
  resolvedTheme: 'light',
  onThemeChange: () => {},
  onToggleTheme: () => {},
  role: 'SUPPORT',
  onRoleChange: () => {},
  gameResetNonce: 0,
  newGameOpen: false,
  onNewGameOpenChange: () => {},
  onNewGameConfirm: () => {},
};

const DISABLED = /\sdisabled=""/;

const render = (overrides: Partial<AppShellProps> = {}): string =>
  renderToStaticMarkup(createElement(AppShell, { ...base, ...overrides }));

/** Opening tag of the first button whose label is `label`. */
function buttonTag(html: string, label: string): string {
  const match = new RegExp(`<button[^>]*>${label}</button>`).exec(html);
  if (!match) throw new Error(`button ${label} not found`);
  return match[0];
}

describe('AppShell', () => {
  const html = render();

  it('shows the baseline-ranking label and the empty data status', () => {
    expect(html).toContain('Baseline ranking');
    expect(html).toContain('No data loaded yet');
    expect(html).toContain('Patch');
  });

  it('labels the nav from the strings module (B-167)', () => {
    expect(html).toContain(`aria-label="${strings.navLabel}"`);
  });

  it('renders the nav with every screen enabled (v3 enables Game)', () => {
    for (const label of ['Pick', 'Setup', 'Game', 'Settings']) {
      expect(buttonTag(html, label)).not.toMatch(DISABLED);
    }
  });

  it('keeps the game screen mounted but hidden on other screens', () => {
    const section = /<section hidden=""[^>]*><section aria-label="Game"/;
    expect(html).toMatch(section);
    expect(render({ screen: 'game' })).not.toMatch(section);
    expect(render({ screen: 'game' })).toContain('aria-label="Game"');
  });

  it('enables only SUPPORT in the role selector', () => {
    expect(buttonTag(html, 'Support')).not.toMatch(DISABLED);
    for (const label of ['Top', 'Jungle', 'ADC', 'Mid']) {
      expect(buttonTag(html, label)).toMatch(DISABLED);
    }
  });

  it('hides recommendations but keeps Edit pool when no role is eligible', () => {
    const empty = render({ role: null, enabledRoles: [] });
    expect(empty).toContain(strings.noEligibleRole);
    expect(empty).not.toContain(strings.loading);
    expect(buttonTag(empty, strings.editPool)).not.toMatch(DISABLED);
    for (const label of ['Support', 'Top', 'Jungle', 'ADC', 'Mid']) {
      expect(buttonTag(empty, label)).toMatch(DISABLED);
    }
  });

  it('hides the baseline-ranking pill only when matchup layers are enabled (B-089)', () => {
    expect(render({ matchupEnabled: true })).not.toContain('Baseline ranking');
    expect(render({ matchupEnabled: false })).toContain('Baseline ranking');
    expect(render()).toContain('Baseline ranking');
  });

  it('renders the settings screen with the theme choice and a notice', () => {
    const settings = render({
      screen: 'settings',
      notice: 'Settings were reset: the file was unreadable',
    });
    expect(settings).toContain('Follow Windows');
    expect(settings).toContain('Settings were reset');
  });

  it('shows the Riot non-endorsement notice on every screen (D-165)', () => {
    expect(strings.legalNotice).toContain('DraftOrb is not endorsed by Riot Games');
    for (const screen of ['pick', 'setup', 'game', 'settings'] as const) {
      expect(render({ screen })).toContain(strings.legalNotice);
    }
  });

  it('has an About section with the data sources on the settings screen (D-165)', () => {
    const settings = render({ screen: 'settings' });
    expect(settings).toContain(`>${strings.aboutTitle}<`);
    expect(settings).toContain(strings.aboutDescription);
    expect(settings).toContain(strings.aboutDataSources);
  });

  it('renders the LCU auto-fill toggle on the settings screen (BL-041b)', () => {
    const settings = render({
      screen: 'settings',
      lcuEnabled: true,
      onLcuEnabledChange: () => {},
    });
    expect(settings).toContain(strings.lcuSettingLabel);
    expect(settings).toContain('type="checkbox"');
  });

  it('renders the in-game reading toggle on the settings screen, checked by default (D-147 update)', () => {
    const on = render({
      screen: 'settings',
      liveClientEnabled: true,
      onLiveClientEnabledChange: () => {},
    });
    expect(on).toContain(strings.liveClientSettingLabel);
    expect(on).toContain(strings.liveClientSettingHelp);
    expect(on).toMatch(/<input type="checkbox"[^>]*checked=""[^>]*\/>In-game reading/);
    const off = render({
      screen: 'settings',
      liveClientEnabled: false,
      onLiveClientEnabledChange: () => {},
    });
    expect(off).not.toMatch(/<input type="checkbox"[^>]*checked=""[^>]*\/>In-game reading/);
  });
});
