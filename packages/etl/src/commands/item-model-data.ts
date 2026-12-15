import { UsageError } from '../cli-args';
import { importItemModelDataForPatch } from '../ddragon';
import { log, type Command } from './shared';

const USAGE = 'item-model-data <patch> [--wiki-module=data/raw/wiki/<patch>/item-data.lua]';

async function run(args: string[]): Promise<void> {
  const positionals: string[] = [];
  let wikiModule: string | undefined;
  for (const arg of args) {
    const flag = /^--wiki-module=(.+)$/.exec(arg);
    if (flag?.[1] !== undefined) wikiModule = flag[1];
    else if (arg.startsWith('--'))
      throw new UsageError(`Unknown argument "${arg}".\nUsage: ${USAGE}`);
    else positionals.push(arg);
  }
  const [label] = positionals;
  if (label === undefined || positionals.length > 1) throw new UsageError(USAGE);
  const warnings = await importItemModelDataForPatch(label, fetch, undefined, {
    onNotice: (message) => log.info(`NOTICE: ${message}`),
    ...(wikiModule === undefined ? {} : { wikiModule }),
  });
  for (const warning of warnings) log.info(`WARNING: ${warning}`);
  if (warnings.length > 0) throw new Error('item model data not fully imported');
  log.info(`Item model data for ${label} imported.`);
}

export const itemModelDataCommand: Command = {
  name: 'item-model-data',
  usage: USAGE,
  description:
    'Import item-shop.json and champion-profiles.json for a patch already imported; the wiki module is kept under data/raw/wiki (D-177)',
  run,
};
