/**
 * `item-shop-coverage`: how much of the legendary and boots effect text the
 * parser values (D-177), from a kept wiki module so a parser change is
 * measured on the same source. Measurement only; writes nothing else.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { itemsMapSchema } from '@draftorb/shared';

import { UsageError } from '../cli-args';
import { defaultDataDir, defaultPublicDataDir } from '../config/paths';
import { wikiModulePath } from '../ddragon';
import { coverageReport, formatCoverageReport } from '../wiki/effect-coverage';
import { auditItemShop } from '../wiki/item-shop';
import { log, type Command } from './shared';

const USAGE =
  'item-shop-coverage [--patch=16.24] [--wiki-module=data/raw/wiki/<patch>/item-data.lua] [--items=data/public/<patch>/items.json] [--out=report.md]';

async function run(args: string[]): Promise<void> {
  const values = new Map<string, string>();
  for (const arg of args) {
    const match = /^--(patch|wiki-module|items|out)=(.+)$/.exec(arg);
    if (match?.[1] === undefined || match[2] === undefined) {
      throw new UsageError(`Unknown argument "${arg}".\nUsage: ${USAGE}`);
    }
    values.set(match[1], match[2]);
  }
  const patch = values.get('patch') ?? '16.24';
  const source =
    values.get('wiki-module') ?? wikiModulePath(join(defaultDataDir(), 'raw', 'wiki'), patch);
  const itemsPath = values.get('items') ?? join(defaultPublicDataDir(), patch, 'items.json');
  const items = itemsMapSchema.parse(JSON.parse(readFileSync(itemsPath, 'utf-8')));
  const report = coverageReport(auditItemShop(readFileSync(source, 'utf-8'), items));
  const markdown = formatCoverageReport(report, { patch, source });
  const out = values.get('out');
  if (out === undefined) {
    process.stdout.write(markdown);
    return;
  }
  writeFileSync(out, markdown, 'utf-8');
  const { counts } = report;
  log.info(
    `${String(counts.total)} effects: ${String(counts.none)} no value, ${String(counts.partial)} partly valued, ${String(counts.full)} fully valued -> ${out}`,
  );
}

export const itemShopCoverageCommand: Command = {
  name: 'item-shop-coverage',
  usage: USAGE,
  description:
    'Report which numbers of the legendary and boots effects the wiki parser values, from a kept wiki module (D-177)',
  run,
};
