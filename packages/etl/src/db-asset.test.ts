import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { joinDbAsset, splitDbAsset } from './db-asset';
import { DB_ASSET_NAME, pickNewestStateTagWithAssets } from './state-release';

describe('split database asset', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'draftorb-asset-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('round-trips an archive larger than one part', async () => {
    const gzPath = join(dir, DB_ASSET_NAME);
    writeFileSync(gzPath, '0123456789');
    const parts = await splitDbAsset(gzPath, dir, 4);
    expect(parts.map((part) => basename(part))).toEqual([
      `${DB_ASSET_NAME}.part-000`,
      `${DB_ASSET_NAME}.part-001`,
      `${DB_ASSET_NAME}.part-002`,
    ]);
    expect(readFileSync((await joinDbAsset(dir)) ?? '', 'utf8')).toBe('0123456789');
  });

  it('keeps a small archive as one file', async () => {
    const gzPath = join(dir, DB_ASSET_NAME);
    writeFileSync(gzPath, 'abc');
    expect(await splitDbAsset(gzPath, dir, 4)).toEqual([gzPath]);
  });

  it('rejects a set with a missing part', async () => {
    writeFileSync(join(dir, `${DB_ASSET_NAME}.part-001`), 'x');
    await expect(joinDbAsset(dir)).rejects.toThrow('part-000');
  });

  it('treats a split release as carrying the database', () => {
    const releases = [
      { tag: 'state-20261201T0000Z', assets: [DB_ASSET_NAME] },
      { tag: 'state-20261202T0000Z', assets: [`${DB_ASSET_NAME}.part-000`] },
    ];
    expect(pickNewestStateTagWithAssets(releases, DB_ASSET_NAME)).toBe('state-20261202T0000Z');
  });
});
