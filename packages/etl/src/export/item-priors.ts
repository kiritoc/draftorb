/**
 * `roles/<ROLE>/item-priors.json` (D-177): the observed finished-item order
 * per role, replayed from stored timelines with the item harness and counted
 * by `createPriorAccumulator` (D-022 experts, D-102 cap and distinct
 * players). Needs the patch's `item-shop.json` and `champion-profiles.json`;
 * without them (or without timelines) nothing is written and the app keeps
 * its previous item advice.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type Database from 'better-sqlite3';

import { DEFAULT_ITEM_CONTEXT_CONFIG, profileOf, type RankWeightingConfig } from '@draftorb/engine';
import {
  championProfilesSchema,
  itemShopSchema,
  itemsMapSchema,
  type ChampionTagsMap,
  type ItemClassEntry,
  type Role,
} from '@draftorb/shared';

import { runItemHarness } from '../item-harness/extract';
import { createPriorAccumulator, engineContextOf } from '../item-harness/priors';

/** Latest patches with timelines counted (items change from patch to patch). */
export const ITEM_PRIOR_PATCHES = 2;

export function buildItemPriorFiles(
  db: Database.Database,
  options: {
    readonly patchDir: string;
    readonly targetPatch: string;
    readonly roles: readonly Role[];
    readonly classes: ReadonlyMap<number, ItemClassEntry>;
    readonly championTags: ChampionTagsMap | undefined;
    readonly config: RankWeightingConfig;
  },
): { files: Array<{ relativePath: string; content: string }>; warnings: string[] } {
  const shopPath = join(options.patchDir, 'item-shop.json');
  const profilesPath = join(options.patchDir, 'champion-profiles.json');
  const itemsPath = join(options.patchDir, 'items.json');
  if (!existsSync(shopPath) || !existsSync(profilesPath) || !existsSync(itemsPath)) {
    return {
      files: [],
      warnings: ['export: no item shop or champion profiles; item priors omitted'],
    };
  }
  const shop = itemShopSchema.safeParse(JSON.parse(readFileSync(shopPath, 'utf8')));
  const profiles = championProfilesSchema.safeParse(JSON.parse(readFileSync(profilesPath, 'utf8')));
  const items = itemsMapSchema.safeParse(JSON.parse(readFileSync(itemsPath, 'utf8')));
  if (!shop.success || !profiles.success || !items.success) {
    return {
      files: [],
      warnings: ['export: unreadable item shop or champion profiles; item priors omitted'],
    };
  }
  const indexed = db
    .prepare(
      `SELECT p.version_label AS patch FROM patches p
       WHERE p.patch_index <= (SELECT patch_index FROM patches WHERE version_label = ?)
         AND EXISTS (SELECT 1 FROM matches m JOIN item_events e ON e.match_id = m.match_id
                     WHERE m.patch = p.version_label)
       ORDER BY p.patch_index DESC LIMIT ?`,
    )
    .all(options.targetPatch, ITEM_PRIOR_PATCHES) as Array<{ patch: string }>;
  const patches = indexed.map((r) => r.patch);
  if (patches.length === 0 || options.classes.size === 0) {
    return { files: [], warnings: ['export: no timelines or item classes; item priors omitted'] };
  }
  const classOf = (id: number) => profileOf(profiles.data, options.championTags, id).class;
  const accumulator = createPriorAccumulator({
    shop: shop.data,
    classOf,
    contextOf: engineContextOf({
      shop: shop.data,
      profiles: profiles.data,
      items: items.data,
      ...(options.championTags !== undefined ? { championTags: options.championTags } : {}),
    }),
    patch: options.targetPatch,
    patches,
    cap: options.config.evidencePlayerWeightCap,
    minPlayers: options.config.evidenceMinDistinctPlayers,
    expertOnly: true,
  });
  runItemHarness(
    db,
    {
      classes: options.classes,
      roles: new Set(options.roles),
      starterWindowSeconds: DEFAULT_ITEM_CONTEXT_CONFIG.starterWindowSeconds,
      minChampGames: options.config.minChampGames,
      minMasteryPoints: options.config.minMasteryPoints,
    },
    { patches },
    accumulator.add,
  );
  return {
    files: options.roles.map((role) => ({
      relativePath: `roles/${role}/item-priors.json`,
      content: JSON.stringify(accumulator.finish(role)),
    })),
    warnings: [],
  };
}
