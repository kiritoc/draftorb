/**
 * Game-screen item data path (v3, SPECS §8.2).
 *
 * Reads what the engine's `recommendItems` needs from the aggregate cache:
 * the item catalog (`items.json`) and classes (`item-classes.json`), both
 * required; the optional gold scale (`state-scale.json`), the per-champion
 * build export (`roles/<ROLE>/builds/<championId>.json`) and the manual
 * champion tags (`champion-tags.json`, archive root). A file absent from
 * the current manifest is treated as missing even when a stale cache copy
 * survives a same-patch refresh (same rule as the setup loaders). Corrupt
 * files fail closed, like every manifest file.
 */

import {
  championTagsMapSchema,
  itemBuildExportSchema,
  itemClassesExportSchema,
  itemsMapSchema,
  stateScaleExportSchema,
  championProfilesSchema,
  itemShopSchema,
  type ChampionId,
  type Role,
} from '@draftorb/shared';

import type { GameItemData } from '../game/item-advice';
import { cacheRead } from './aggregates';
import { loadCachedRelease, manifestListsFile } from './export-data';

async function readListed(
  manifest: { readonly files: readonly { readonly path: string }[] },
  patch: string,
  path: string,
): Promise<unknown> {
  if (!manifestListsFile(manifest, path)) return undefined;
  const raw = await cacheRead(`${patch}/${path}`);
  return raw === null ? undefined : (JSON.parse(raw) as unknown);
}

/**
 * Loads the item data for `championId` in `role`. Returns null when nothing
 * is cached or the release lacks the item catalog or classes (no
 * suggestion is possible without them); throws on a corrupt file.
 */
export async function loadGameItemData(
  role: Role,
  championId: ChampionId,
): Promise<GameItemData | null> {
  const release = await loadCachedRelease();
  if (release === null) return null;
  const { manifest } = release;
  const patch = release.latest.patch;
  const buildPath = `roles/${role}/builds/${championId}.json`;
  const [itemsRaw, classesRaw, scaleRaw, buildRaw, tagsRaw, shopRaw, profilesRaw] =
    await Promise.all([
    readListed(manifest, patch, 'items.json'),
    readListed(manifest, patch, 'item-classes.json'),
    readListed(manifest, patch, 'state-scale.json'),
    readListed(manifest, patch, buildPath),
    cacheRead('champion-tags.json'),
    readListed(manifest, patch, 'item-shop.json'),
    readListed(manifest, patch, 'champion-profiles.json'),
  ]);
  if (itemsRaw === undefined || classesRaw === undefined) return null;
  const build = buildRaw === undefined ? undefined : itemBuildExportSchema.parse(buildRaw);
  return {
    patch,
    items: itemsMapSchema.parse(itemsRaw),
    itemClasses: itemClassesExportSchema.parse(classesRaw),
    ...(scaleRaw !== undefined ? { stateScale: stateScaleExportSchema.parse(scaleRaw) } : {}),
    // A build file for another champion or role is never served (stale cache).
    ...(build !== undefined && build.championId === championId && build.myRole === role
      ? { build }
      : {}),
    ...(tagsRaw !== null
      ? { championTags: championTagsMapSchema.parse(JSON.parse(tagsRaw)) }
      : {}),
    ...(shopRaw !== undefined ? { shop: itemShopSchema.parse(shopRaw) } : {}),
    ...(profilesRaw !== undefined ? { profiles: championProfilesSchema.parse(profilesRaw) } : {}),
  };
}
