/**
 * Game-screen item data path: manifest-gated cache reads, optional files,
 * fail-closed parsing and the stale-build guard.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./aggregates', () => ({
  cacheRead: vi.fn(),
}));

import { cacheRead as readDataFile } from './aggregates';
import { adviseItems } from '../game/item-advice';
import { CLASSES, ITEMS, PRIORS, PROFILES, SHOP, snapshotOf } from '../game/test-fixtures';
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
    if (value === undefined) return null;
    return value instanceof RawText ? value.text : JSON.stringify(value);
  });
}

/** A cached file served as-is (e.g. truncated JSON). */
class RawText {
  constructor(readonly text: string) { }
}
const rawText = (text: string): RawText => new RawText(text);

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

describe('loadGameItemData: draft item model files (D-177)', () => {
  const REQUIRED = { 'items.json': ITEMS, 'item-classes.json': CLASSES };
  const PRIORS_PATH = 'roles/SUPPORT/item-priors.json';
  /** The first `item-shop.json` layout (flat traits), before schemaVersion 2. */
  const SHOP_V1 = {
    patch: PATCH,
    source: { url: 'u', license: 'l' },
    items: {
      '3190': {
        name: 'Locket of the Iron Solari',
        kind: 'legendary',
        cost: 2200,
        stats: { hp: 200 },
        groups: [],
        traits: ['allySupport'],
        unmodeled: false,
      },
    },
  };

  it('loads the shop, profiles and role priors when listed and valid', async () => {
    seedCache({
      ...REQUIRED,
      'item-shop.json': SHOP,
      'champion-profiles.json': PROFILES,
      [PRIORS_PATH]: PRIORS,
    });
    const data = await loadGameItemData('SUPPORT', 40);
    expect(data?.shop?.schemaVersion).toBe(3);
    expect(data?.profiles?.['40']?.class).toBe('enchanter');
    expect(data?.priors?.myRole).toBe('SUPPORT');
  });

  it('treats a version-1 item-shop.json as absent and keeps the previous advice', async () => {
    seedCache({ ...REQUIRED, 'item-shop.json': SHOP_V1, 'champion-profiles.json': PROFILES });
    const data = await loadGameItemData('SUPPORT', 40);
    if (data === null) throw new Error('expected item data');
    expect(data.shop).toBeUndefined();
    expect(data.profiles).toBeDefined();
    const me = { localChampionId: 40 };
    const view = adviseItems(snapshotOf(me), 'SUPPORT', data);
    expect(view?.kind).toBe('options');
    expect(view).toEqual(
      adviseItems(snapshotOf(me), 'SUPPORT', { patch: PATCH, items: ITEMS, itemClasses: CLASSES }),
    );
  });

  // Shop schema v3 (D-177): a release still serving a version-2 shop keeps the previous advice.
  it('treats a version-2 item-shop.json as absent and keeps the previous advice', async () => {
    seedCache({
      ...REQUIRED,
      'item-shop.json': { ...SHOP, schemaVersion: 2 },
      'champion-profiles.json': PROFILES,
    });
    const data = await loadGameItemData('SUPPORT', 40);
    if (data === null) throw new Error('expected item data');
    expect(data.shop).toBeUndefined();
    const me = { localChampionId: 40 };
    expect(adviseItems(snapshotOf(me), 'SUPPORT', data)).toEqual(
      adviseItems(snapshotOf(me), 'SUPPORT', { patch: PATCH, items: ITEMS, itemClasses: CLASSES }),
    );
  });

  it('never throws on an unlisted, missing, unreadable or invalid draft file', async () => {
    // Shop cached but not in the manifest; profiles listed but not cached;
    // priors unreadable JSON.
    seedCache(
      { ...REQUIRED, 'item-shop.json': SHOP, [PRIORS_PATH]: rawText('{"schemaVersion": 1,') },
      ['items.json', 'item-classes.json', 'champion-profiles.json', PRIORS_PATH],
    );
    const data = await loadGameItemData('SUPPORT', 40);
    expect(data).not.toBeNull();
    expect(data?.shop).toBeUndefined();
    expect(data?.profiles).toBeUndefined();
    expect(data?.priors).toBeUndefined();
  });

  it('treats schema-invalid profiles and priors as absent', async () => {
    seedCache({
      ...REQUIRED,
      'item-shop.json': SHOP,
      'champion-profiles.json': { '40': { class: 'enchanter' } },
      [PRIORS_PATH]: { ...PRIORS, schemaVersion: 2 },
    });
    const data = await loadGameItemData('SUPPORT', 40);
    expect(data?.shop).toBeDefined();
    expect(data?.profiles).toBeUndefined();
    expect(data?.priors).toBeUndefined();
  });

  it('loads priors only when the manifest lists them', async () => {
    seedCache({ ...REQUIRED, [PRIORS_PATH]: PRIORS }, ['items.json', 'item-classes.json']);
    expect((await loadGameItemData('SUPPORT', 40))?.priors).toBeUndefined();
  });

  it('never serves priors exported for another role', async () => {
    seedCache({ ...REQUIRED, [PRIORS_PATH]: { ...PRIORS, myRole: 'TOP' } });
    expect((await loadGameItemData('SUPPORT', 40))?.priors).toBeUndefined();
  });
});
