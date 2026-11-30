import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { Champion } from '@draftorb/shared';
import type { EnemyRoleView } from '../pick/enemy-roles';
import { DraftSlot, type DraftSlotAutoFields, type DraftSlotState } from './DraftSlot';

const champion: Champion = { id: 200, name: 'Ashe', icon: 'Ashe.png', roles: ['ADC'] };

function render(
  slot: DraftSlotState,
  roleView?: EnemyRoleView | null,
  autoFields?: DraftSlotAutoFields | null,
) {
  return renderToStaticMarkup(
    createElement(DraftSlot, {
      label: 'Enemy 1',
      slot,
      onChange: () => {},
      champions: [champion],
      roleView,
      autoFields,
    }),
  );
}

describe('DraftSlot enemy role view', () => {
  it('shows the inferred role with confidence and keeps the role select labelled', () => {
    const html = render(
      { championId: 200 },
      { championId: 200, source: 'inferred', role: 'ADC', confidence: 0.7 },
    );

    expect(html).toContain('Inferred ADC · 70%');
    expect(html).toContain('aria-label="Enemy 1 role"');
    expect(html).toContain('<select');
    expect(html).not.toContain('disabled=""');
  });

  it('keeps the select on Auto while the role is only inferred, so choosing it pins it', () => {
    const html = render(
      { championId: 200 },
      { championId: 200, source: 'inferred', role: 'ADC', confidence: 0.7 },
    );

    expect(html).toContain('<option value="" selected="">');
    expect(html).not.toContain('<option value="ADC" selected="">');
  });

  it('shows a manual override without an inferred-confidence badge', () => {
    const html = render(
      { championId: 200, role: 'SUPPORT' },
      { championId: 200, source: 'manual', role: 'SUPPORT', confidence: 1 },
    );

    expect(html).toContain('Manual Support');
    expect(html).not.toContain('Inferred');
    expect(html).toContain('aria-label="Enemy 1 role"');
  });

  it('shows an unresolved state when the engine cannot infer a role', () => {
    const html = render(
      { championId: 200 },
      { championId: 200, source: 'unresolved', role: null, confidence: null },
    );

    expect(html).toContain('No role inferred');
    expect(html).not.toContain('Inferred ADC');
  });
});

describe('DraftSlot LCU auto-fill badge (BL-041b)', () => {
  it('shows the auto badge when a slot aspect is client-filled', () => {
    const html = render({ championId: 200, role: 'ADC' }, null, {
      champion: true,
      role: true,
    });

    expect(html).toContain('>auto</span>');
    expect(html).toContain('Champion and role filled from the League client');
  });

  it('shows no badge for a fully manual slot', () => {
    const html = render({ championId: 200, role: 'ADC' }, null, null);
    expect(html).not.toContain('>auto</span>');
  });

  it('labels a client-filled enemy role as auto, not manual', () => {
    const html = render(
      { championId: 200, role: 'SUPPORT' },
      { championId: 200, source: 'auto', role: 'SUPPORT', confidence: 1 },
    );

    expect(html).toContain('Auto Support (client)');
    expect(html).not.toContain('Manual Support');
  });

  it('labels an auto-filled ally role under the select', () => {
    const html = render({ championId: 200, role: 'TOP' }, null, { role: true });

    expect(html).toContain('Auto Top (client)');
  });
});
