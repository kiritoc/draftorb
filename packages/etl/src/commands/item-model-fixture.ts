import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_CONFIG, profileOf } from '@draftorb/engine';

import {
  championProfilesSchema,
  championTagsMapSchema,
  itemClassesExportSchema,
  itemShopSchema,
  itemsMapSchema,
  type ItemsMap,
  type Role,
} from '@draftorb/shared';

import { UsageError } from '../cli-args';
import { defaultPublicDataDir, resolveRepoRoot } from '../config/paths';
import { createPriorAccumulator, engineContextOf } from '../item-harness/priors';
import { readDecisions } from '../item-harness/report';
import { log, type Command } from './shared';

/** Full roles (D-097): the engine tests use their priors. */
const PRIOR_ROLES: readonly Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];

const USAGE =
  'item-model-fixture [--patch-dir=data/public/16.24] [--out=packages/engine/test/fixtures/item-model] [--train=16.23] [--harness=data/raw/item-harness]';

type TrimmedItem = Pick<
  ItemsMap[string],
  'id' | 'name' | 'icon' | 'goldTotal' | 'purchasable' | 'from'
>;

/**
 * The catalog entries of the shop items and of every item in their recipe
 * trees, with the fields the item schema requires plus `from` (the recipe
 * edges); `tags`, `into` and `stats` are left to their schema defaults.
 */
export function trimItems(
  items: ItemsMap,
  shopIds: readonly string[],
): Record<string, TrimmedItem> {
  const keep = new Set<string>();
  const visit = (id: string): void => {
    const item = items[id];
    if (item === undefined || keep.has(id)) return;
    keep.add(id);
    for (const child of item.from) visit(String(child));
  };
  for (const id of shopIds) visit(id);
  const out: Record<string, TrimmedItem> = {};
  for (const id of [...keep].sort((a, b) => Number(a) - Number(b))) {
    const item = items[id];
    if (item === undefined) continue;
    out[id] = {
      id: item.id,
      name: item.name,
      icon: item.icon,
      goldTotal: item.goldTotal,
      purchasable: item.purchasable,
      from: item.from.filter((child) => keep.has(String(child))),
    };
  }
  return out;
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf-8'));
}

async function runFixture(args: string[]): Promise<void> {
  const values = new Map<string, string>();
  for (const arg of args) {
    const match = /^--(patch-dir|out|train|harness)=(.+)$/.exec(arg);
    if (match?.[1] === undefined || match[2] === undefined) {
      throw new UsageError(`Unknown argument "${arg}".\nUsage: ${USAGE}`);
    }
    values.set(match[1], match[2]);
  }
  const patchDir = values.get('patch-dir') ?? join(defaultPublicDataDir(), '16.24');
  const outDir =
    values.get('out') ??
    join(resolveRepoRoot(), 'packages', 'engine', 'test', 'fixtures', 'item-model');

  // Parse every input so a stale or broken file never becomes a fixture.
  const shop = itemShopSchema.parse(readJson(join(patchDir, 'item-shop.json')));
  const profiles = championProfilesSchema.parse(readJson(join(patchDir, 'champion-profiles.json')));
  const items = itemsMapSchema.parse(readJson(join(patchDir, 'items.json')));
  const classesPath = join(patchDir, 'item-classes.json');
  itemClassesExportSchema.parse(readJson(classesPath));
  const trimmed = trimItems(items, Object.keys(shop.items));
  // The trimmed catalog must still be a valid catalog.
  itemsMapSchema.parse(trimmed);

  mkdirSync(outDir, { recursive: true });
  const files: readonly (readonly [string, unknown])[] = [
    ['item-shop.json', shop],
    ['champion-profiles.json', profiles],
    ['items.json', trimmed],
  ];
  for (const [file, value] of files) {
    writeFileSync(join(outDir, file), `${JSON.stringify(value)}\n`, 'utf-8');
  }
  copyFileSync(classesPath, join(outDir, 'item-classes.json'));

  // Item priors from the training patches' recorded decisions, built exactly
  // as the export builds them (D-022 experts, D-102 cap and distinct players).
  const train = (values.get('train') ?? '16.23').split(',');
  const harness = values.get('harness') ?? join(resolveRepoRoot(), 'data', 'raw', 'item-harness');
  const tagsPath = join(defaultPublicDataDir(), 'champion-tags.json');
  const championTags = existsSync(tagsPath)
    ? championTagsMapSchema.parse(readJson(tagsPath))
    : undefined;
  const data = { shop, profiles, items, ...(championTags !== undefined ? { championTags } : {}) };
  const accumulator = createPriorAccumulator({
    shop,
    classOf: (id) => profileOf(profiles, championTags, id).class,
    contextOf: engineContextOf(data),
    patch: shop.patch,
    patches: train,
    cap: DEFAULT_CONFIG.evidencePlayerWeightCap,
    minPlayers: DEFAULT_CONFIG.evidenceMinDistinctPlayers,
    expertOnly: true,
  });
  for await (const record of readDecisions(harness, train)) accumulator.add(record);
  for (const role of PRIOR_ROLES) {
    writeFileSync(
      join(outDir, `item-priors-${role}.json`),
      `${JSON.stringify(accumulator.finish(role))}\n`,
      'utf-8',
    );
  }
  log.info(
    `Wrote the item model fixture to ${outDir}: ${String(Object.keys(shop.items).length)} shop items, ` +
      `${String(Object.keys(trimmed).length)} catalog items, ${String(Object.keys(profiles).length)} champions, ` +
      `item priors from ${train.join(',')} for ${PRIOR_ROLES.join(', ')}.`,
  );
}

export const itemModelFixtureCommand: Command = {
  name: 'item-model-fixture',
  usage: USAGE,
  description: 'Write the committed item model fixture for engine tests from a patch directory',
  run: runFixture,
};
