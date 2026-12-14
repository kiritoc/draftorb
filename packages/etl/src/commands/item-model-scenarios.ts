/**
 * `item-model-scenarios`: the named real-data scenarios of D-177 (the
 * owner's pool champions in their roles, early and late slots, one AP-heavy
 * game), each a recorded decision of the test patch, with expectations from
 * the observed decisions of that patch. Priors from the training patches.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_DRAFT_ITEM_CONFIG, type DraftItemConfig } from '@draftorb/engine';
import type { Role } from '@draftorb/shared';

import { UsageError } from '../cli-args';
import { defaultPublicDataDir, resolveRepoRoot } from '../config/paths';
import { readDecisions } from '../item-harness/report';
import { enemyMagicShare, runScenarios, type ScenarioSpec } from '../item-harness/scenarios';
import type { DecisionRecord } from '../item-harness/types';
import { loadModelData, trainingPriors } from '../item-model-report';
import { log, type Command } from './shared';

const SHEN = 98;
const TEEMO = 17;
const MAOKAI = 57;
const NAMI = 267;

const apHeavy = (r: DecisionRecord, data: Parameters<typeof enemyMagicShare>[1]): boolean =>
  enemyMagicShare(r, data) >= 0.6;

/** The owner's pool (GOALS.md) in its roles, slot 1 and a later slot. */
export const SCENARIOS: readonly ScenarioSpec[] = [
  { name: 'Shen SUPPORT, first item', role: 'SUPPORT', champion: SHEN, slot: 1 },
  { name: 'Shen SUPPORT, second item', role: 'SUPPORT', champion: SHEN, slot: 2 },
  { name: 'Shen TOP, first item', role: 'TOP', champion: SHEN, slot: 1 },
  { name: 'Shen TOP, fourth item', role: 'TOP', champion: SHEN, slot: 4 },
  { name: 'Shen JUNGLE, first item', role: 'JUNGLE', champion: SHEN, slot: 1 },
  { name: 'Nami SUPPORT, first item', role: 'SUPPORT', champion: NAMI, slot: 1 },
  { name: 'Nami SUPPORT, third item', role: 'SUPPORT', champion: NAMI, slot: 3 },
  { name: 'Maokai SUPPORT, first item', role: 'SUPPORT', champion: MAOKAI, slot: 1 },
  { name: 'Maokai JUNGLE, first item', role: 'JUNGLE', champion: MAOKAI, slot: 1 },
  {
    name: 'Maokai JUNGLE, third item, AP-heavy enemies',
    role: 'JUNGLE',
    champion: MAOKAI,
    slot: 3,
    enemies: apHeavy,
  },
  { name: 'Teemo TOP, first item', role: 'TOP', champion: TEEMO, slot: 1 },
  { name: 'Teemo JUNGLE, first item', role: 'JUNGLE', champion: TEEMO, slot: 1 },
];

async function run(args: string[]): Promise<void> {
  const values = new Map<string, string>();
  for (const arg of args) {
    const match = /^--(train|test|config|priors)=(.+)$/.exec(arg);
    if (match?.[1] === undefined || match[2] === undefined)
      throw new UsageError(`Unknown argument "${arg}"`);
    values.set(match[1], match[2]);
  }
  const train = (values.get('train') ?? '16.23').split(',');
  const test = (values.get('test') ?? '16.24').split(',');
  const configPath = values.get('config');
  const config: DraftItemConfig =
    configPath === undefined
      ? DEFAULT_DRAFT_ITEM_CONFIG
      : {
          ...DEFAULT_DRAFT_ITEM_CONFIG,
          ...(JSON.parse(readFileSync(configPath, 'utf8')) as object),
        };
  const data = loadModelData(
    join(defaultPublicDataDir(), test[0] ?? '16.24'),
    join(defaultPublicDataDir(), 'champion-tags.json'),
  );
  const roles: Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];
  const dir = join(resolveRepoRoot(), 'data', 'raw', 'item-harness');
  const trainRecords: DecisionRecord[] = [];
  for await (const r of readDecisions(dir, train)) if (roles.includes(r.role)) trainRecords.push(r);
  const testRecords: DecisionRecord[] = [];
  for await (const r of readDecisions(dir, test)) if (roles.includes(r.role)) testRecords.push(r);
  const exclude = Object.entries(data.itemClasses.items)
    .filter(([, c]) => c.cls === 'quest_line')
    .map(([id]) => Number(id));
  const results = runScenarios({
    specs: SCENARIOS,
    test: testRecords,
    data,
    priors:
      values.get('priors') === 'off' ? new Map() : trainingPriors(data, trainRecords, roles, train),
    config,
    exclude,
  });
  const mark = (ok: boolean): string => (ok ? 'yes' : 'NO');
  for (const r of results) {
    if (!r.found) {
      log.info(`${r.name}: no recorded decision in ${test.join(',')}`);
      continue;
    }
    log.info(r.name);
    log.detail(`model top 3: ${r.top3.join(', ')}`);
    log.detail(
      `observed top 5 (class, role, slot): ${r.observedTop5.join(', ')}; bought here: ${r.bought}`,
    );
    log.detail(
      `overlaps observed ${mark(r.observed)} | no inactive effect ${mark(r.conditions)} | top pick finished in ${(r.firstSeconds / 60).toFixed(1)} min (horizon ${(r.horizonSeconds / 60).toFixed(1)}) ${mark(r.affordable)}`,
    );
    log.detail(
      `decision at ${(r.at / 60).toFixed(1)} min, estimated gold in hand ${Math.round(r.goldInHand)}; top pick finished before the lane ends: ${mark(r.beforeLaneEnd)}`,
    );
    if (r.inactive.length > 0) log.detail(`inactive: ${r.inactive.join('; ')}`);
  }
}

export const itemModelScenariosCommand: Command = {
  name: 'item-model-scenarios',
  usage:
    'item-model-scenarios [--train=16.23] [--test=16.24] [--config=calibration.json] [--priors=on|off]',
  description: 'Named real-data scenarios for the draft item model (D-177)',
  run,
};
