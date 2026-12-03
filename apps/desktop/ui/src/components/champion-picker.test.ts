import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { ChampionPicker, closePickerOnEscape, pickerOptions } from './ChampionPicker';

describe('closePickerOnEscape (B-147)', () => {
  it('cancels Escape and closes the list, so a surrounding dialog stays open', () => {
    const preventDefault = vi.fn();
    const close = vi.fn();
    expect(closePickerOnEscape({ key: 'Escape', preventDefault }, close)).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('ignores other keys', () => {
    const preventDefault = vi.fn();
    const close = vi.fn();
    expect(closePickerOnEscape({ key: 'a', preventDefault }, close)).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });
});

describe('ChampionPicker with an id missing from the catalog (B-152)', () => {
  it('labels the slot with the fallback name instead of the placeholder', () => {
    const html = renderToStaticMarkup(
      createElement(ChampionPicker, { value: 999, onChange: () => {}, champions: [] }),
    );
    expect(html).toContain('Champion 999');
    expect(html).not.toContain('Search champion…');
  });

  it('always offers Clear when a value is set', () => {
    expect(pickerOptions(true, [])[0]).toEqual({ key: 'clear', id: null });
    expect(pickerOptions(false, [])).toEqual([]);
  });
});
