import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// B-178: the default window is 760 px tall (tauri.conf.json), so any rule that
// hides the "why" rows by window height hides them at the default size.
// Reasons and warnings are part of the default display (SPECS §7, D-164).
const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, 'index.css'), 'utf8');
const listSource = readFileSync(join(here, 'components', 'RecommendationsList.tsx'), 'utf8');

describe('recommendation density CSS (B-178)', () => {
  it('never hides reasons or warnings by window height', () => {
    expect(css).not.toMatch(/@media[^{]*height/);
  });

  it('hides reasons and warnings only for the explicit compact density', () => {
    const hidingRules = css.match(/[^{}]*\{\s*display:\s*none;?\s*\}/g) ?? [];
    for (const rule of hidingRules) {
      if (!/reco-(reasons|warnings)/.test(rule)) continue;
      expect(rule).toMatch(/data-density='compact'/);
      expect(rule).not.toMatch(/data-density='auto'/);
    }
  });

  it('renders the recommendation grid with the default density', () => {
    expect(listSource).toContain('data-density="auto"');
  });
});
