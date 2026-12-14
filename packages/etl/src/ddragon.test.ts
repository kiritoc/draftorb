import { readFileSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { championsMapSchema, itemsMapSchema, runeTreesSchema } from '@draftorb/shared';

import {
  fetchLatestVersion,
  getPatchFromVersion,
  importItemModelData,
  importStaticData,
  mapChampionTagsToRoles,
  transformChampions,
  transformItems,
  transformRunes,
} from './ddragon';

describe('ddragon ETL utilities', () => {
  it('extracts patch correctly from Data Dragon version strings', () => {
    expect(getPatchFromVersion('14.23.1')).toBe('14.23');
    expect(getPatchFromVersion('16.21.1')).toBe('16.21');
    expect(getPatchFromVersion('13.1.2.3')).toBe('13.1');
    expect(() => getPatchFromVersion('14')).toThrow('Invalid version format');
    expect(() => getPatchFromVersion('')).toThrow('Invalid version format');
  });

  it('maps champion tags to valid draft roles with fallback and deduplication', () => {
    expect(mapChampionTagsToRoles(['Support'])).toEqual(['SUPPORT']);
    expect(mapChampionTagsToRoles(['Marksman'])).toEqual(['ADC']);
    expect(mapChampionTagsToRoles(['Support', 'Mage'])).toEqual(['SUPPORT', 'MID']);
    expect(mapChampionTagsToRoles(['Fighter', 'Tank'])).toEqual(['TOP']);
    expect(mapChampionTagsToRoles([])).toEqual(['MID']);
    expect(mapChampionTagsToRoles(undefined)).toEqual(['MID']);
    expect(mapChampionTagsToRoles(['UnknownRole'])).toEqual(['MID']);
  });

  // Committed copy of the exported patch 16.21 champion catalog (Data Dragon
  // derived). data/public is gitignored (D-079): tests read the fixture, never
  // the live export tree.
  const CHAMPIONS_16_21_FIXTURE = fileURLToPath(
    new URL('../test/fixtures/champions-16.21.json', import.meta.url),
  );

  it('documents that the patch 16.21 champion role hint has no jungle entries', () => {
    const champions = championsMapSchema.parse(
      JSON.parse(readFileSync(CHAMPIONS_16_21_FIXTURE, 'utf8')) as unknown,
    );
    const entries = Object.values(champions);

    expect(entries).toHaveLength(173);
    expect(entries.filter((champion) => champion.roles.includes('JUNGLE'))).toHaveLength(0);
  });

  it('transforms raw champion payloads and passes zod validation', () => {
    const raw = {
      Nami: {
        id: 'Nami',
        key: '267',
        name: 'Nami',
        image: { full: 'Nami.png' },
        tags: ['Support', 'Mage'],
      },
      InvalidChamp: {
        id: 'Invalid',
        key: '-1',
        name: 'Invalid',
      },
    };

    const transformed = transformChampions(raw);
    expect(championsMapSchema.parse(transformed)).toEqual({
      '267': {
        id: 267,
        name: 'Nami',
        icon: 'Nami.png',
        roles: ['SUPPORT', 'MID'],
      },
    });
  });

  it('derives champion roles from role-prob data when provided, keeping tag roles otherwise', () => {
    const raw = {
      Nami: {
        id: 'Nami',
        key: '267',
        name: 'Nami',
        image: { full: 'Nami.png' },
        tags: ['Support', 'Mage'],
      },
      Thresh: {
        id: 'Thresh',
        key: '412',
        name: 'Thresh',
        image: { full: 'Thresh.png' },
        tags: ['Support', 'Fighter'],
      },
    };
    const roleProb = {
      '267': { MID: 0.6, SUPPORT: 0.4 },
      '412': { SUPPORT: 1 },
    };
    const transformed = transformChampions(raw, roleProb);
    const nami = Object.values(transformed).find((champion) => champion.id === 267);
    const thresh = Object.values(transformed).find((champion) => champion.id === 412);
    expect(nami?.roles).toEqual(['MID', 'SUPPORT']);
    expect(thresh?.roles).toEqual(['SUPPORT']);
    expect(championsMapSchema.parse(transformed)).toEqual(transformed);
  });

  it('transforms raw item payloads, filters blank names, and passes zod validation', () => {
    const raw = {
      '1001': {
        name: 'Boots',
        image: { full: '1001.png' },
        gold: { total: 300, purchasable: true },
        tags: ['Boots'],
        into: ['3006', '3009'],
        stats: { FlatMovementSpeedMod: 25 },
      },
      '2008': {
        name: '',
        image: { full: '2008.png' },
        gold: { total: 0, purchasable: false },
      },
      '3006': {
        name: "Berserker's Greaves",
        image: { full: '3006.png' },
        gold: { total: 1100, purchasable: true },
        tags: ['AttackSpeed', 'Boots'],
        from: ['1001'],
        stats: { FlatMovementSpeedMod: 45, PercentAttackSpeedMod: 0.35 },
      },
    };

    const transformed = transformItems(raw);
    expect(Object.keys(transformed)).toEqual(['1001', '3006']);
    expect(itemsMapSchema.parse(transformed)).toEqual(transformed);
    expect(transformed['1001']?.into).toEqual([3006, 3009]);
    expect(transformed['3006']?.from).toEqual([1001]);
  });

  it('transforms raw rune tree payloads and passes zod validation', () => {
    const rawTrees = [
      {
        id: 8000,
        key: 'Precision',
        icon: 'perk-images/Styles/7201_Precision.png',
        name: 'Precision',
        slots: [
          {
            runes: [
              {
                id: 8005,
                key: 'PressTheAttack',
                icon: 'perk-images/Styles/Precision/PressTheAttack/PressTheAttack.png',
                name: 'Press the Attack',
                shortDesc: 'Basic attacks grant damage boost',
              },
            ],
          },
        ],
      },
    ];

    const transformed = transformRunes(rawTrees);
    expect(runeTreesSchema.parse(transformed)).toEqual(rawTrees);
  });

  it('fetches version directly if specified or queries version endpoint', async () => {
    const custom = await fetchLatestVersion('14.23.1');
    expect(custom).toBe('14.23.1');

    const mockFetch = async () =>
      new Response(JSON.stringify(['14.24.1', '14.23.1']), { status: 200 });

    const latest = await fetchLatestVersion(undefined, mockFetch as typeof fetch);
    expect(latest).toBe('14.24.1');
  });

  it('imports static data end-to-end and writes validated json files', async () => {
    const tempDir = await mkdtemp(path.join(tmpdir(), 'draftorb-test-'));

    try {
      const patchDir = path.join(tempDir, '14.23');
      await mkdir(patchDir, { recursive: true });
      await writeFile(path.join(patchDir, 'manifest.json'), '{"files":[]}', 'utf8');

      const mockFetch: typeof fetch = async (input) => {
        const url = String(input);
        if (url.endsWith('/api/versions.json')) {
          return new Response(JSON.stringify(['14.23.1']), { status: 200 });
        }
        if (url.includes('/champion.json')) {
          return new Response(
            JSON.stringify({
              data: {
                Nami: {
                  id: 'Nami',
                  key: '267',
                  name: 'Nami',
                  image: { full: 'Nami.png' },
                  tags: ['Support'],
                },
              },
            }),
            { status: 200 },
          );
        }
        if (url.includes('/item.json')) {
          return new Response(
            JSON.stringify({
              data: {
                '1001': {
                  name: 'Boots',
                  image: { full: '1001.png' },
                  gold: { total: 300, purchasable: true },
                  tags: ['Boots'],
                },
              },
            }),
            { status: 200 },
          );
        }
        if (url.includes('/runesReforged.json')) {
          return new Response(
            JSON.stringify([
              {
                id: 8000,
                key: 'Precision',
                icon: 'perk-images/Styles/7201_Precision.png',
                name: 'Precision',
                slots: [
                  {
                    runes: [
                      {
                        id: 8005,
                        name: 'Press the Attack',
                        icon: 'perk-images/Styles/Precision/PressTheAttack/PressTheAttack.png',
                      },
                    ],
                  },
                ],
              },
            ]),
            { status: 200 },
          );
        }
        return new Response('Not found', { status: 404 });
      };

      const result = await importStaticData({
        version: '14.23.1',
        outputDir: tempDir,
        fetchFn: mockFetch,
      });

      expect(result.patch).toBe('14.23');
      expect(result.version).toBe('14.23.1');
      expect(result.championsCount).toBe(1);
      expect(result.itemsCount).toBe(1);
      expect(result.runeTreesCount).toBe(1);

      // Verify written files on disk
      const champsFile = JSON.parse(await readFile(result.outputPaths.champions, 'utf-8'));
      const itemsFile = JSON.parse(await readFile(result.outputPaths.items, 'utf-8'));
      const runesFile = JSON.parse(await readFile(result.outputPaths.runes, 'utf-8'));

      expect(championsMapSchema.parse(champsFile)).toEqual(champsFile);
      expect(itemsMapSchema.parse(itemsFile)).toEqual(itemsFile);
      expect(runeTreesSchema.parse(runesFile)).toEqual(runesFile);
      await expect(readFile(path.join(patchDir, 'manifest.json'), 'utf8')).rejects.toMatchObject({
        code: 'ENOENT',
      });
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('resolves a major.minor label to the newest matching Data Dragon version (B-136)', async () => {
    const tempDir = await mkdtemp(path.join(tmpdir(), 'draftorb-test-'));
    const fetched: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      fetched.push(url);
      if (url.endsWith('/api/versions.json')) {
        return new Response(JSON.stringify(['16.23.1', '16.22.2', '16.22.1']), { status: 200 });
      }
      if (url.includes('/runesReforged.json')) return new Response('[]', { status: 200 });
      return new Response(JSON.stringify({ data: {} }), { status: 200 });
    };
    try {
      const result = await importStaticData({
        version: '16.22',
        outputDir: tempDir,
        fetchFn: mockFetch,
      });
      expect(result.version).toBe('16.22.2');
      expect(result.patch).toBe('16.22');
      const cdn = fetched.filter((url) => url.includes('/cdn/'));
      expect(cdn).toHaveLength(3);
      expect(cdn.every((url) => url.includes('/cdn/16.22.2/'))).toBe(true);
      expect(result.outputPaths.champions).toBe(path.join(tempDir, '16.22', 'champions.json'));
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('throws a clear error when no Data Dragon version matches the label (B-136)', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify(['16.23.1', '16.22.1']), { status: 200 });
    await expect(
      importStaticData({ version: '15.1', outputDir: tmpdir(), fetchFn: mockFetch }),
    ).rejects.toThrow(/No Data Dragon version matches patch 15\.1/);
  });
});

describe('importItemModelData keeps the wiki module it built from (D-177)', () => {
  const count = 80;
  const lua = `return {\n${Array.from(
    { length: count },
    (_, k) =>
      `  ["Item ${String(k)}"] = { ["id"] = ${String(1000 + k)}, ["type"] = {"Legendary"}, ["modes"] = { ["classic sr 5v5"] = true } },`,
  ).join('\n')}\n}\n`;
  const items = Object.fromEntries(
    Array.from({ length: count }, (_, k) => [
      String(1000 + k),
      {
        id: 1000 + k,
        name: `Item ${String(k)}`,
        icon: 'i.png',
        goldTotal: 3000,
        purchasable: true,
        tags: [],
        from: [],
        into: [],
        stats: {},
      },
    ]),
  );
  const wikiFetch =
    (served: string): typeof fetch =>
    async (input) => {
      const url = String(input);
      if (url.includes('Module:ItemData')) return new Response(served, { status: 200 });
      return new Response(JSON.stringify({ data: {} }), { status: 200 });
    };

  it('saves the fetched module under the raw directory, per patch', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'draftorb-wiki-'));
    try {
      const itemsPath = path.join(dir, 'public', '16.24', 'items.json');
      await mkdir(path.dirname(itemsPath), { recursive: true });
      await writeFile(itemsPath, JSON.stringify(items));
      const rawWikiDir = path.join(dir, 'raw', 'wiki');

      const warnings = await importItemModelData('16.24.1', itemsPath, wikiFetch(lua), {
        rawWikiDir,
      });

      expect(warnings).toEqual([]);
      expect(await readFile(path.join(rawWikiDir, '16.24', 'item-data.lua'), 'utf-8')).toBe(lua);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('still writes item-shop.json when the module cannot be kept, and says so', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'draftorb-wiki-'));
    try {
      const itemsPath = path.join(dir, 'public', '16.24', 'items.json');
      await mkdir(path.dirname(itemsPath), { recursive: true });
      await writeFile(itemsPath, JSON.stringify(items));
      // A file where the raw directory should be: the save fails on every OS.
      const rawWikiDir = path.join(dir, 'not-a-dir');
      await writeFile(rawWikiDir, '');
      const notices: string[] = [];

      const warnings = await importItemModelData('16.24.1', itemsPath, wikiFetch(lua), {
        rawWikiDir,
        onNotice: (message) => notices.push(message),
      });

      expect(warnings).toEqual([]);
      const shop = JSON.parse(
        await readFile(path.join(dir, 'public', '16.24', 'item-shop.json'), 'utf-8'),
      ) as { items: Record<string, unknown> };
      expect(Object.keys(shop.items)).toHaveLength(count);
      expect(notices).toEqual([expect.stringMatching(/^wiki module not kept: /)]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('keeps the previous module when the fetched page does not build', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'draftorb-wiki-'));
    try {
      const itemsPath = path.join(dir, 'public', '16.24', 'items.json');
      await mkdir(path.dirname(itemsPath), { recursive: true });
      await writeFile(itemsPath, JSON.stringify(items));
      const rawWikiDir = path.join(dir, 'raw', 'wiki');
      const kept = path.join(rawWikiDir, '16.24', 'item-data.lua');
      await mkdir(path.dirname(kept), { recursive: true });
      await writeFile(kept, lua);

      const warnings = await importItemModelData('16.24.1', itemsPath, wikiFetch('broken'), {
        rawWikiDir,
      });

      expect(warnings).toEqual([expect.stringMatching(/^item-shop\.json not updated: /)]);
      expect(await readFile(kept, 'utf-8')).toBe(lua);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rebuilds the shop from a saved module without fetching the wiki', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'draftorb-wiki-'));
    try {
      const itemsPath = path.join(dir, 'public', '16.24', 'items.json');
      await mkdir(path.dirname(itemsPath), { recursive: true });
      await writeFile(itemsPath, JSON.stringify(items));
      const saved = path.join(dir, 'saved.lua');
      await writeFile(saved, lua);

      const warnings = await importItemModelData('16.24.1', itemsPath, wikiFetch('broken'), {
        rawWikiDir: path.join(dir, 'raw', 'wiki'),
        wikiModule: saved,
      });

      expect(warnings).toEqual([]);
      const shop = JSON.parse(
        await readFile(path.join(dir, 'public', '16.24', 'item-shop.json'), 'utf-8'),
      ) as { items: Record<string, unknown> };
      expect(Object.keys(shop.items)).toHaveLength(count);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
