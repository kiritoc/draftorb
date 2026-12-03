import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';

import { fetchLatestVersion, fetchRawItems, getPatchFromVersion } from '../ddragon';
import { buildItemClasses, generatedClassesPath, overridesClassesPath } from '../item-classes';
import { UsageError } from '../cli-args';
import { type Command, log, parseVersion } from './shared';

const USAGE = 'classify-items [version] [--check]';

async function runClassifyItems(args: string[]): Promise<void> {
  // Strict flags (B-172): a typo such as --chek must not run the write path.
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      strict: true,
      options: { check: { type: 'boolean', default: false } },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UsageError(`${message}\nUsage: etl ${USAGE}`);
  }
  if (parsed.positionals.length > 1) {
    throw new UsageError(`Too many arguments.\nUsage: etl ${USAGE}`);
  }
  const check = parsed.values.check === true;
  const versionArg = parseVersion(parsed.positionals[0]);

  const version = versionArg ?? (await fetchLatestVersion(undefined, fetch));
  const patch = getPatchFromVersion(version);
  log.info(`Classifying items for patch ${patch} (Data Dragon ${version})...`);

  const rawItems = await fetchRawItems(version, fetch);
  const generated = buildItemClasses(rawItems);
  const outputPath = generatedClassesPath();

  if (check) {
    let existing: string;
    try {
      existing = await readFile(outputPath, 'utf8');
    } catch {
      throw new UsageError(
        `item-classes.generated.json missing at ${outputPath}; run etl classify-items`,
      );
    }
    const existingJson = JSON.parse(existing) as { items?: unknown };
    if (JSON.stringify(existingJson.items ?? {}) !== JSON.stringify(generated)) {
      throw new UsageError(
        'item-classes.generated.json is stale; run `pnpm etl classify-items` and commit the result',
      );
    }
    log.info('item-classes.generated.json is up to date.');
    return;
  }

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(
    outputPath,
    `${JSON.stringify({ patch, version, items: generated }, null, 2)}\n`,
    'utf8',
  );
  log.info(`Wrote ${Object.keys(generated).length} item classes to ${outputPath}`);
  log.info(`Manual overrides: ${overridesClassesPath()} (create to pin classes)`);
}

export const classifyItemsCommand: Command = {
  name: 'classify-items',
  usage: USAGE,
  description: 'Generate item-classes.generated.json from Data Dragon item taxonomy',
  run: runClassifyItems,
};
