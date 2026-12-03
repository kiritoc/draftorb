import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeCommand = vi.fn();
vi.mock('../tauri', () => ({
  isTauri: () => true,
  invokeCommand: (...a: unknown[]) => invokeCommand(...a),
}));

import { emptyPool, setChampionRoles, serializePoolConfig } from './pool-model';
import { exportPoolToRepo, readRepoPool } from './repo-pool';
import { loadPool, savePool } from './pool-store';
import { strings } from '../strings';

describe('pool store', () => {
  beforeEach(() => invokeCommand.mockReset());

  it('treats an empty stored file as a first launch (no notice)', async () => {
    invokeCommand.mockResolvedValueOnce('');
    expect(await loadPool()).toEqual({ pool: emptyPool() });
    expect(invokeCommand).toHaveBeenCalledWith('load_app_file', { name: 'pool.json' });
  });

  it('saves the serialized pool to pool.json and reloads it', async () => {
    const pool = setChampionRoles(emptyPool(), 1, ['SUPPORT'], 'Annie').pool;
    invokeCommand.mockResolvedValueOnce(undefined);
    await savePool(pool);
    const args = invokeCommand.mock.calls[0]?.[1] as { name: string; json: string };
    expect(args.name).toBe('pool.json');
    invokeCommand.mockResolvedValueOnce(args.json);
    expect(await loadPool()).toEqual({ pool });
  });

  it('gives an empty pool and a notice for a corrupt file or an IPC error', async () => {
    invokeCommand.mockResolvedValueOnce('{oops');
    expect((await loadPool()).notice).toBeTruthy();
    invokeCommand.mockRejectedValueOnce('boom');
    expect((await loadPool()).notice).toBeTruthy();
  });
});

describe('unreadable pool file (B-175)', () => {
  beforeEach(() => invokeCommand.mockReset());

  it('reports an unreadable file and refuses to overwrite it until a read succeeds', async () => {
    invokeCommand.mockRejectedValueOnce('locked by another process');
    expect(await loadPool()).toEqual({
      pool: emptyPool(),
      notice: strings.poolUnreadable,
      unreadable: true,
    });
    await expect(savePool(emptyPool())).rejects.toThrow();
    expect(invokeCommand).not.toHaveBeenCalledWith('save_app_file', expect.anything());

    invokeCommand.mockResolvedValueOnce('');
    expect(await loadPool()).toEqual({ pool: emptyPool() });
    invokeCommand.mockResolvedValueOnce(undefined);
    await savePool(emptyPool());
    expect(invokeCommand).toHaveBeenCalledWith('save_app_file', expect.anything());
  });
});

describe('pool save guard ownership (B-175 review)', () => {
  beforeEach(() => invokeCommand.mockReset());

  it('a probe read never lifts the guard set by the editor read', async () => {
    invokeCommand.mockRejectedValueOnce('locked by another process');
    expect((await loadPool()).unreadable).toBe(true);
    invokeCommand.mockResolvedValueOnce('');
    expect(await loadPool({ probe: true })).toEqual({ pool: emptyPool() });
    await expect(savePool(emptyPool())).rejects.toThrow();
    expect(invokeCommand).not.toHaveBeenCalledWith('save_app_file', expect.anything());
  });

  it('treats undecodable content as corrupt, not unreadable: saves stay allowed', async () => {
    invokeCommand.mockRejectedValueOnce(
      'invalid content: cannot read pool.json: stream did not contain valid UTF-8',
    );
    const loaded = await loadPool();
    expect(loaded.unreadable).toBeUndefined();
    expect(loaded.notice).toBe(strings.poolReset);
    invokeCommand.mockResolvedValueOnce(undefined);
    await savePool(emptyPool());
    expect(invokeCommand).toHaveBeenCalledWith('save_app_file', expect.anything());
  });
});

describe('repo pool', () => {
  beforeEach(() => invokeCommand.mockReset());
  const pool = setChampionRoles(emptyPool(), 7, ['TOP']).pool;

  it('reports a missing file without a notice', async () => {
    invokeCommand.mockResolvedValueOnce(null);
    expect(await readRepoPool('/r')).toEqual({ pool: emptyPool(), missing: true });
    expect(invokeCommand).toHaveBeenCalledWith('read_repo_pool', { repoFolder: '/r' });
  });

  it('parses an existing file', async () => {
    invokeCommand.mockResolvedValueOnce(serializePoolConfig(pool));
    expect(await readRepoPool('/r')).toEqual({ pool, missing: false });
  });

  it('ignores an invalid file with a notice, and turns Err into a notice', async () => {
    invokeCommand.mockResolvedValueOnce('nope');
    const invalid = await readRepoPool('/r');
    expect(invalid.pool).toEqual(emptyPool());
    expect(invalid.notice).toContain('invalid');
    invokeCommand.mockRejectedValueOnce('not a DraftOrb repo folder: data/ missing');
    expect((await readRepoPool('/r')).notice).toBe('not a DraftOrb repo folder: data/ missing');
  });

  it('exports the serialized pool', async () => {
    invokeCommand.mockResolvedValueOnce(undefined);
    await exportPoolToRepo('/r', pool);
    expect(invokeCommand).toHaveBeenCalledWith('write_repo_pool', {
      repoFolder: '/r',
      json: serializePoolConfig(pool),
    });
  });
});
