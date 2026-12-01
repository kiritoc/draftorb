import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UsageError } from '../cli-args';
import { classifyItemsCommand } from './classify-items';

describe('classify-items arguments (B-172)', () => {
  const fetchMock = vi.fn(() => Promise.reject(new Error('network must not be used')));
  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('rejects an unknown flag such as --chek before doing anything', async () => {
    await expect(classifyItemsCommand.run(['--chek'])).rejects.toBeInstanceOf(UsageError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a malformed version argument', async () => {
    await expect(classifyItemsCommand.run(['latest'])).rejects.toBeInstanceOf(UsageError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
