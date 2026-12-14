/**
 * Game-screen item data path (v3, SPECS §8.2, D-177).
 *
 * Reads what the engine's `recommendItems` needs from the aggregate cache:
 * the item catalog (`items.json`) and classes (`item-classes.json`), both
 * required; the optional gold scale (`state-scale.json`), the per-champion
 * build export (`roles/<ROLE>/builds/<championId>.json`) and the manual
 * champion tags (`champion-tags.json`, archive root). A file absent from
 * the current manifest is treated as missing even when a stale cache copy
 * survives a same-patch refresh (same rule as the setup loaders). Corrupt
 * files among these fail closed, like every manifest file.
 *
 * The draft item model files (`item-shop.json`, `champion-profiles.json`,
 * `roles/<ROLE>/item-priors.json`) only add a view: when one is unlisted,
 * missing, unreadable or fails its schema (an older `item-shop.json`
 * version included), it is treated as absent and the screen keeps the
 * previous item advice. They never make the load throw.
 */

import {
  championProfilesSchema,
  championTagsMapSchema,
  itemBuildExportSchema,
  itemClassesExportSchema,
  itemPriorsExportSchema,
  itemShopSchema,
  itemsMapSchema,
  stateScaleExportSchema,
  type ChampionId,
  type Role,
  type z,
} from '@draftorb/shared';

import type { GameItemData } from '../game/item-advice';
import { cacheRead } from './aggregates';
import { loadCachedRelease, manifestListsFile } from './export-data';

type ManifestFiles = { readonly files: readonly { readonly path: string }[] };

async function readListed(manifest: ManifestFiles, patch: string, path: string): Promise<unknown> {
  if (!manifestListsFile(manifest, path)) return undefined;
  const raw = await cacheRead(`${patch}/${path}`);
  return raw === null ? undefined : (JSON.parse(raw) as unknown);
}

/** An optional draft-model file: undefined on any failure, never a throw. */
async function readOptional<T>(
  manifest: ManifestFiles,
  patch: string,
  path: string,
  schema: z.ZodType<T>,
): Promise<T | undefined> {
  try {
    const raw = await readListed(manifest, patch, path);
    if (raw === undefined) return undefined;
    const parsed = schema.safeParse(raw);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Loads the item data for `championId` in `role`. Returns null when nothing
 * is cached or the release lacks the item catalog or classes (no
 * suggestion is possible without them); throws on a corrupt required file.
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
  const [itemsRaw, classesRaw, scaleRaw, buildRaw, tagsRaw, shop, profiles, priors] =
    await Promise.all([
      readListed(manifest, patch, 'items.json'),
      readListed(manifest, patch, 'item-classes.json'),
      readListed(manifest, patch, 'state-scale.json'),
      readListed(manifest, patch, buildPath),
      cacheRead('champion-tags.json'),
      readOptional(manifest, patch, 'item-shop.json', itemShopSchema),
      readOptional(manifest, patch, 'champion-profiles.json', championProfilesSchema),
      readOptional(manifest, patch, `roles/${role}/item-priors.json`, itemPriorsExportSchema),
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
    ...(shop !== undefined ? { shop } : {}),
    ...(profiles !== undefined ? { profiles } : {}),
    // Same stale-cache rule as the build: priors of another role are never served.
    ...(priors !== undefined && priors.myRole === role ? { priors } : {}),
  };
}
