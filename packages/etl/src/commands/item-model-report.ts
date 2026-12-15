import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_DRAFT_ITEM_CONFIG } from '@draftorb/engine';

import { roleSchema, type Role } from '@draftorb/shared';

import { UsageError } from '../cli-args';
import { defaultPublicDataDir, resolveRepoRoot } from '../config/paths';
import { formatMetrics } from '../item-harness/report';
import { itemModelReport, loadModelData } from '../item-model-report';
import { log, type Command } from './shared';

const USAGE =
  'item-model-report [--patch-dir=data/public/16.24] [--harness=data/raw/item-harness] [--train=16.23] [--test=16.24] [--roles=SUPPORT,TOP,JUNGLE] [--per-cell=400] [--priors=on|off] [--config=calibration.json] [--prior-players=experts|all] [--test-players=all|experts]';

async function runReport(args: string[]): Promise<void> {
  const values = new Map<string, string>();
  for (const arg of args) {
    const match =
      /^--(patch-dir|harness|train|test|roles|per-cell|priors|config|prior-players|test-players)=(.+)$/.exec(
        arg,
      );
    if (match?.[1] === undefined || match[2] === undefined) {
      throw new UsageError(`Unknown argument "${arg}".\nUsage: ${USAGE}`);
    }
    values.set(match[1], match[2]);
  }
  const list = (key: string, fallback: string): string[] =>
    (values.get(key) ?? fallback).split(',').filter((v) => v !== '');
  const roles: Role[] = list('roles', 'SUPPORT,TOP,JUNGLE').map((r) => roleSchema.parse(r));
  const test = list('test', '16.24');
  const patchDir = values.get('patch-dir') ?? join(defaultPublicDataDir(), test[0] ?? '16.24');
  const perCell = Number(values.get('per-cell') ?? 400);
  if (!Number.isInteger(perCell) || perCell <= 0) throw new UsageError(USAGE);
  const report = await itemModelReport({
    data: loadModelData(patchDir, join(defaultPublicDataDir(), 'champion-tags.json')),
    harnessDir: values.get('harness') ?? join(resolveRepoRoot(), 'data', 'raw', 'item-harness'),
    trainPatches: list('train', '16.23'),
    testPatches: test,
    roles,
    withPriors: values.get('priors') !== 'off',
    allPlayerPriors: values.get('prior-players') === 'all',
    expertTestOnly: values.get('test-players') === 'experts',
    ...(values.get('config') !== undefined
      ? {
          config: {
            ...DEFAULT_DRAFT_ITEM_CONFIG,
            ...(JSON.parse(readFileSync(values.get('config') ?? '', 'utf8')) as object),
          },
        }
      : {}),
    options: { perCell, maxSlot: 5, minChampionDecisions: 30 },
  });
  log.info(`Item model on recorded shop decisions (test ${test.join(',')}):`);
  for (const line of formatMetrics(report.rows).split('\n')) log.detail(line);
  log.info(`${report.msPerDecision.toFixed(1)} ms per decision`);
}

export const itemModelReportCommand: Command = {
  name: 'item-model-report',
  usage: USAGE,
  description: 'Compare the draft item model with recorded shop decisions, per role and slot',
  run: runReport,
};
