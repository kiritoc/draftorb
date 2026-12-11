/**
 * Game-screen item data path: manifest-gated cache reads, optional files,
 * fail-closed parsing and the stale-build guard.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./aggregates', () => ({
  cacheRead: vi.fn(),
}));

import { cacheRead as readDataFile } from './aggregates';
import { CLASSES, ITEMS } from '../game/test-fixtures';
import { loadGameItemData } from './game-items';

const mockRead = vi.mocked(readDataFile);

const PATCH = '16.22';
const BUILD = { championId: 40, myRole: 'SUPPORT', contexts: [] };
const SCALE = { patch: PATCH, buckets: [{ timeBucket: '10-15', sampleCount: 50, goldSd: 900 }] };

function seedCache(
  files: Record<string, unknown>,
  manifestPaths: string[] = Object.keys(files),
  rootFiles: Record<string, unknown> = {},
): void {
  const manifest = {
    patch: PATCH,
    generatedAt: '2026-11-21T00:00:00Z',
    schemaVersion: 8,
    region: 'euw',
    rankBuckets: ['DIAMOND'],
    roles: ['SUPPORT'],
    minimalRoles: [],
    files: manifestPaths.map((path) => ({ path })),
  };
  const latest = {
    schemaVersion: 1,
    patch: PATCH,
    manifest: `${PATCH}/manifest.json`,
    generatedAt: '2026-11-21T00:00:00Z',
  };
  const byPath: Record<string, unknown> = {
    'latest.json': latest,
    [`${PATCH}/manifest.json`]: manifest,
    ...rootFiles,
    ...Object.fromEntries(Object.entries(files).map(([p, v]) => [`${PATCH}/${p}`, v])),
  };
  mockRead.mockImplementation(async (name: string) => {
    const value = byPath[name];
    return value === undefined ? null : JSON.stringify(value);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('loadGameItemData', () => {
  it('returns null when nothing is cached', async () => {
    mockRead.mockResolvedValue(null);
    expect(await loadGameItemData('SUPPORT', 40)).toBeNull();
  });

  it('returns null without the item catalog or classes', async () => {
    seedCache({ 'items.json': ITEMS });
    expect(await loadGameItemData('SUPPORT', 40)).toBeNull();
    seedCache({ 'item-classes.json': CLASSES });
    expect(await loadGameItemData('SUPPORT', 40)).toBeNull();
  });

  it('loads every listed file, the champion tags included', async () => {
    seedCache(
      {
        'items.json': ITEMS,
        'item-classes.json': CLASSES,
        'state-scale.json': SCALE,
        'roles/SUPPORT/builds/40.json': BUILD,
      },
      undefined,
      { 'champion-tags.json': {} },
    );
    const data = await loadGameItemData('SUPPORT', 40);
    expect(data?.patch).toBe(PATCH);
    expect(Object.keys(data?.items ?? {})).toHaveLength(Object.keys(ITEMS).length);
    expect(data?.stateScale?.buckets).toHaveLength(1);
    expect(data?.build?.championId).toBe(40);
    expect(data?.championTags).toEqual({});
  });

  it('keeps optional files optional', async () => {
    seedCache({ 'items.json': ITEMS, 'item-classes.json': CLASSES });
    const data = await loadGameItemData('SUPPORT', 40);
    expect(data).not.toBeNull();
    expect(data?.build).toBeUndefined();
    expect(data?.stateScale).toBeUndefined();
    expect(data?.championTags).toBeUndefined();
  });

  it('ignores a cached build the manifest no longer lists', async () => {
    seedCache(
      { 'items.json': ITEMS, 'item-classes.json': CLASSES, 'roles/SUPPORT/builds/40.json': BUILD },
      ['items.json', 'item-classes.json'],
    );
    expect((await loadGameItemData('SUPPORT', 40))?.build).toBeUndefined();
  });

  it('never serves a build file for another champion', async () => {
    seedCache({
      'items.json': ITEMS,
      'item-classes.json': CLASSES,
      'roles/SUPPORT/builds/40.json': { ...BUILD, championId: 412 },
    });
    expect((await loadGameItemData('SUPPORT', 40))?.build).toBeUndefined();
  });

  it('fails closed on a corrupt file', async () => {
    seedCache({ 'items.json': ITEMS, 'item-classes.json': { patch: PATCH } });
    await expect(loadGameItemData('SUPPORT', 40)).rejects.toThrow();
  });
});
