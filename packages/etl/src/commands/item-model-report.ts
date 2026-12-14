import { itemModelReport } from '../item-model-report';
import { log, parsePositionals, type Command } from './shared';

function runReport(args: string[]): Promise<void> {
  const [patchDir] = parsePositionals(args, 1, 'item-model-report <export patch dir>');
  if (patchDir === undefined) throw new Error('Give the export directory, e.g. data/public/16.24');
  for (const row of itemModelReport(patchDir)) {
    log.info(
      `${row.role}: ${(row.agreement * 100).toFixed(0)}% of the model's top 3 are among the 5 most bought (${String(row.champions)} champions)`,
    );
  }
  return Promise.resolve();
}

export const itemModelReportCommand: Command = {
  name: 'item-model-report',
  usage: 'item-model-report <export patch dir>',
  description: 'Compare the draft item model with observed builds',
  run: runReport,
};
