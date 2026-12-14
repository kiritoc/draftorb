/**
 * Data Dragon importer for champions, items, and runes.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { defaultDataDir, defaultPublicDataDir } from './config/paths';
import { PATCH_LABEL_PATTERN, resolvePatchVersions } from './patches';
import { invalidateManifest } from './public-data';
import { itemsMapSchema, type ChampionsMap, type ItemsMap, type RuneTrees } from '@draftorb/shared';

import {
  getPatchFromVersion,
  transformChampions,
  transformItems,
  transformRunes,
} from './ddragon-transform';

// Pure transforms live in ddragon-transform.ts; re-exported so existing
// imports keep working.
export {
  getPatchFromVersion,
  mapChampionTagsToRoles,
  transformChampions,
  transformItems,
  transformRunes,
} from './ddragon-transform';

import { buildChampionProfiles, type RawProfileChampion } from './champion-profiles';
import { buildItemShop, fetchWikiItemModule } from './wiki/item-shop';

const DDRAGON_BASE = 'https://ddragon.leagueoflegends.com';

export interface RawDDragonChampion {
  id: string;
  key: string;
  name: string;
  image?: { full?: string };
  tags?: string[];
}

export interface RawDDragonItem {
  name: string;
  image?: { full?: string };
  gold?: { total?: number; purchasable?: boolean };
  tags?: string[];
  from?: string[];
  into?: string[];
  stats?: Record<string, number>;
  /** Raw classification fields used by `etl classify-items` (D-082). */
  maps?: Record<string, boolean>;
  inStore?: boolean;
  specialRecipe?: number;
  consumed?: boolean;
  hideFromAll?: boolean;
  depth?: number;
  requiredChampion?: string;
}

export interface RawDDragonRunePerk {
  id: number;
  key?: string;
  name: string;
  icon: string;
  shortDesc?: string;
}

export interface RawDDragonRuneTree {
  id: number;
  key: string;
  icon: string;
  name: string;
  slots: { runes: RawDDragonRunePerk[] }[];
}

export interface ImportOptions {
  version?: string;
  outputDir?: string;
  fetchFn?: typeof fetch;
}

export interface ImportResult {
  version: string;
  patch: string;
  championsCount: number;
  itemsCount: number;
  runeTreesCount: number;
  outputPaths: { champions: string; items: string; runes: string };
}

/**
 * Fetches the latest game version string from Data Dragon (or returns customVersion if provided).
 */
export function fetchLatestVersion(customVersion?: string, fetchFn = fetch): Promise<string> {
  if (customVersion && customVersion.trim()) {
    return Promise.resolve(customVersion.trim());
  }
  return fetchFn(`${DDRAGON_BASE}/api/versions.json`)
    .then((res) => {
      if (!res.ok) {
        throw new Error(
          `Failed to fetch Data Dragon versions: HTTP ${res.status} ${res.statusText}`,
        );
      }
      return res.json() as Promise<string[]>;
    })
    .then((versions) => {
      const latest = versions[0];
      if (!latest) {
        throw new Error('Data Dragon returned empty versions array.');
      }
      return latest;
    });
}

/**
 * Fetches and transforms Data Dragon champion.json for a given version.
 */
export async function fetchChampions(version: string, fetchFn = fetch): Promise<ChampionsMap> {
  const url = `${DDRAGON_BASE}/cdn/${version}/data/en_US/champion.json`;
  const res = await fetchFn(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch champions from ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as { data: Record<string, RawDDragonChampion> };
  return transformChampions(json.data ?? {});
}

/**
 * Fetches and transforms Data Dragon item.json for a given version.
 */
export async function fetchItems(version: string, fetchFn = fetch): Promise<ItemsMap> {
  const url = `${DDRAGON_BASE}/cdn/${version}/data/en_US/item.json`;
  const res = await fetchFn(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch items from ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as { data: Record<string, RawDDragonItem> };
  return transformItems(json.data ?? {});
}

/**
 * Fetches the RAW Data Dragon item.json (untransformed) for classification.
 * Unlike `fetchItems`, this keeps fields the transformed `ItemsMap` drops
 * (`maps`, `specialRecipe`, `inStore`, `consumed`, `hideFromAll`, `depth`,
 * `requiredChampion`) which `etl classify-items` needs (D-082).
 */
export async function fetchRawItems(
  version: string,
  fetchFn = fetch,
): Promise<Record<string, RawDDragonItem>> {
  const url = `${DDRAGON_BASE}/cdn/${version}/data/en_US/item.json`;
  const res = await fetchFn(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch items from ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as { data: Record<string, RawDDragonItem> };
  return json.data ?? {};
}

/**
 * Fetches and transforms Data Dragon runesReforged.json for a given version.
 */
export async function fetchRunes(version: string, fetchFn = fetch): Promise<RuneTrees> {
  const url = `${DDRAGON_BASE}/cdn/${version}/data/en_US/runesReforged.json`;
  const res = await fetchFn(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch runes from ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as RawDDragonRuneTree[];
  return transformRunes(json);
}

/**
 * Full Data Dragon version to import: a `major.minor` label resolves to the
 * newest matching versions.json entry (B-136); anything else goes through
 * `fetchLatestVersion`.
 */
/** Raw champion records, for the fields the profiles need. */
export async function fetchRawChampions(
  version: string,
  fetchFn = fetch,
): Promise<Record<string, RawProfileChampion>> {
  const url = `${DDRAGON_BASE}/cdn/${version}/data/en_US/champion.json`;
  const res = await fetchFn(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch champions from ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as { data: Record<string, RawProfileChampion> };
  return json.data ?? {};
}

export interface ItemModelDataOptions {
  /**
   * Where the wiki module a shop was built from is kept, as
   * `<rawWikiDir>/<patch>/item-data.lua`, so a parser change can be compared
   * on the same source. Default `data/raw/wiki` (gitignored).
   */
  readonly rawWikiDir?: string;
  /** Build from this saved module instead of fetching the wiki. */
  readonly wikiModule?: string;
  /**
   * Told when the module could not be kept. Not a warning: the shop is
   * written anyway, so the scheduled import does not fail over it.
   */
  readonly onNotice?: (message: string) => void;
}

/** Path of the kept wiki module of a patch. */
export function wikiModulePath(rawWikiDir: string, patch: string): string {
  return path.join(rawWikiDir, patch, 'item-data.lua');
}

/**
 * Writes the item model's two inputs beside the static catalogs. Each is
 * independent and non-fatal: on failure the previous file is kept.
 */
export async function importItemModelData(
  version: string,
  itemsPath: string,
  fetchFn = fetch,
  options: ItemModelDataOptions = {},
): Promise<string[]> {
  const patchDir = path.dirname(itemsPath);
  const warnings: string[] = [];
  const attempt = async (file: string, build: () => Promise<unknown>): Promise<boolean> => {
    try {
      await writeFile(path.join(patchDir, file), JSON.stringify(await build()), 'utf-8');
      return true;
    } catch (error) {
      warnings.push(
        `${file} not updated: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  };
  await attempt('champion-profiles.json', async () =>
    buildChampionProfiles(await fetchRawChampions(version, fetchFn)),
  );
  const patch = getPatchFromVersion(version);
  let fetched: string | undefined;
  const shopWritten = await attempt('item-shop.json', async () => {
    const source =
      options.wikiModule === undefined
        ? await fetchWikiItemModule(fetchFn)
        : await readFile(options.wikiModule, 'utf-8');
    const shop = buildItemShop(
      source,
      itemsMapSchema.parse(JSON.parse(await readFile(itemsPath, 'utf-8'))),
      patch,
    );
    if (options.wikiModule === undefined) fetched = source;
    return shop;
  });
  // Kept only once the shop is written: a broken page must not replace a good
  // copy, and a failed copy must not cost the shop.
  if (shopWritten && fetched !== undefined) {
    const kept = wikiModulePath(
      options.rawWikiDir ?? path.join(defaultDataDir(), 'raw', 'wiki'),
      patch,
    );
    try {
      await mkdir(path.dirname(kept), { recursive: true });
      await writeFile(kept, fetched, 'utf-8');
    } catch (error) {
      options.onNotice?.(
        `wiki module not kept: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return warnings;
}

async function resolveImportVersion(
  requested: string | undefined,
  fetchFn: typeof fetch,
): Promise<string> {
  const label = requested?.trim();
  if (label === undefined || !PATCH_LABEL_PATTERN.test(label)) {
    return fetchLatestVersion(requested, fetchFn);
  }
  const version = (await resolvePatchVersions(fetchFn)).get(label);
  if (version === undefined) {
    throw new Error(`No Data Dragon version matches patch ${label} in versions.json.`);
  }
  return version;
}

/**
 * Imports static Data Dragon data (champions, items, runes) and writes them to data/public/<patch>/.
 * `options.version` may be a full version or a `major.minor` label.
 */
export async function importStaticData(options: ImportOptions = {}): Promise<ImportResult> {
  const fetchFn = options.fetchFn ?? fetch;
  const version = await resolveImportVersion(options.version, fetchFn);
  const patch = getPatchFromVersion(version);

  const baseDir = options.outputDir ?? defaultPublicDataDir();
  const patchDir = path.join(baseDir, patch);

  const [champions, items, runes] = await Promise.all([
    fetchChampions(version, fetchFn),
    fetchItems(version, fetchFn),
    fetchRunes(version, fetchFn),
  ]);

  await mkdir(patchDir, { recursive: true });
  invalidateManifest(patchDir);

  const championsPath = path.join(patchDir, 'champions.json');
  const itemsPath = path.join(patchDir, 'items.json');
  const runesPath = path.join(patchDir, 'runes.json');

  await Promise.all([
    writeFile(championsPath, JSON.stringify(champions, null, 2), 'utf-8'),
    writeFile(itemsPath, JSON.stringify(items, null, 2), 'utf-8'),
    writeFile(runesPath, JSON.stringify(runes, null, 2), 'utf-8'),
  ]);

  return {
    version,
    patch,
    championsCount: Object.keys(champions).length,
    itemsCount: Object.keys(items).length,
    runeTreesCount: runes.length,
    outputPaths: {
      champions: championsPath,
      items: itemsPath,
      runes: runesPath,
    },
  };
}

/**
 * Item-model inputs only (D-177), for a patch whose static catalogs already
 * exist: the scheduled run calls it when `item-shop.json` is missing, so a
 * failed wiki fetch retries this step alone instead of the whole import.
 */
export async function importItemModelDataForPatch(
  label: string,
  fetchFn: typeof fetch = fetch,
  baseDir: string = defaultPublicDataDir(),
  options: ItemModelDataOptions = {},
): Promise<string[]> {
  const version = await resolveImportVersion(label, fetchFn);
  return importItemModelData(
    version,
    path.join(baseDir, getPatchFromVersion(version), 'items.json'),
    fetchFn,
    options,
  );
}
