import { describe, expect, it, vi } from 'vitest';

import { closePickerOnEscape } from './ChampionPicker';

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
