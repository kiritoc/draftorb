import { importItemModelDataForPatch } from '../ddragon';
import { log, parsePositionals, type Command } from './shared';

async function run(args: string[]): Promise<void> {
  const [label] = parsePositionals(args, 1, 'item-model-data <patch>');
  if (label === undefined) throw new Error('Give the patch, e.g. 16.24');
  const warnings = await importItemModelDataForPatch(label);
  for (const warning of warnings) log.info(`WARNING: ${warning}`);
  if (warnings.length > 0) throw new Error('item model data not fully imported');
  log.info(`Item model data for ${label} imported.`);
}

export const itemModelDataCommand: Command = {
  name: 'item-model-data',
  usage: 'item-model-data <patch>',
  description:
    'Import item-shop.json and champion-profiles.json for a patch already imported (D-177)',
  run,
};
