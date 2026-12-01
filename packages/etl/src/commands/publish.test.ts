import { beforeEach, describe, expect, it, vi } from 'vitest';

const execGh = vi.fn();
const fetchRepoVisibility = vi.fn((_repo: string) => 'PUBLIC');

vi.mock('../state-release', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../state-release')>()),
  ghReady: () => ({ ok: true }),
  listStateReleases: () => [],
  resolveStateRepo: () => 'owner/state',
  parseOriginOwner: () => 'owner',
  fetchRepoVisibility: (repo: string) => fetchRepoVisibility(repo),
}));

vi.mock('./shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./shared')>()),
  execGh: (...args: unknown[]) => execGh(...args),
  originRemoteUrl: () => 'git@github.com:owner/draftorb.git',
}));

import { UsageError } from '../cli-args';
import { publishCommand } from './publish';

describe('publish (B-171)', () => {
  beforeEach(() => {
    execGh.mockReset();
    fetchRepoVisibility.mockClear();
  });

  it('rejects a non-numeric --keep such as 8x', async () => {
    await expect(publishCommand.run(['--keep=8x'])).rejects.toBeInstanceOf(UsageError);
  });

  it('refuses to upload the database to a repository that is not private', async () => {
    await expect(publishCommand.run(['--db'])).rejects.toThrow(/visibility is "PUBLIC"/);
    expect(fetchRepoVisibility).toHaveBeenCalledWith('owner/state');
    expect(execGh).not.toHaveBeenCalled();
  });
});
