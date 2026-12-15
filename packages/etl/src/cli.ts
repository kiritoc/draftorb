#!/usr/bin/env node
/**
 * CLI entrypoint for DraftOrb ETL operations.
 *
 * Run `pnpm etl help` for the list of commands (generated from the command table
 * assembled below from ./commands/*).
 *
 * Exit codes:
 *   0  success
 *   1  runtime failure
 *   2  usage error (unknown command, bad argument, ...)
 *   3  Riot API authentication error
 *
 * Environment:
 *   DRAFTORB_DB_PATH  Overrides the default SQLite path for every database command.
 */
import { RiotAuthError } from './riot';
import { CliError, EXIT, UsageError } from './cli-args';
import { itemModelReportCommand } from './commands/item-model-report';
import { itemHarnessCommand } from './commands/item-harness';
import { itemModelCalibrateCommand } from './commands/item-model-calibrate';
import { itemModelDataCommand } from './commands/item-model-data';
import { itemShopCoverageCommand } from './commands/item-shop-coverage';
import { itemModelScenariosCommand } from './commands/item-model-scenarios';
import { itemModelFixtureCommand } from './commands/item-model-fixture';
import { staticCommand } from './commands/static';
import { backtestCommand } from './commands/backtest';
import { tunePriorsCommand } from './commands/tune-priors';
import { validateTagsCommand } from './commands/validate-tags';
import { checkTagsCommand } from './commands/check-tags';
import { checkKeyCommand } from './commands/check-key';
import { playersCommand } from './commands/players';
import { matchesCommand } from './commands/matches';
import { timelineCommand } from './commands/timeline';
import { backfillTimelinesCommand } from './commands/backfill';
import { backfillSummonersCommand } from './commands/backfill-summoners';
import { backfillChallengesCommand } from './commands/backfill-challenges';
import { backfillProfileStartersCommand } from './commands/backfill-profile-starters';
import { classifyItemsCommand } from './commands/classify-items';
import { pruneCommand } from './commands/prune';
import { migrateCommand } from './commands/migrate';
import { aggregateCommand } from './commands/aggregate';
import { deriveRolesCommand } from './commands/derive-roles';
import { exportCommand } from './commands/export';
import { validateExportCommand } from './commands/validate-export';
import { sampleReportCommand } from './commands/sample-report';
import { statusCommand } from './commands/status';
import { rekeyCommand } from './commands/rekey';
import { profileSyncCommand } from './commands/profile-sync';
import { pullCommand } from './commands/pull';
import { checkStatePrivateCommand } from './commands/check-state-private';
import { publishCommand } from './commands/publish';
import { publishPublicCommand } from './commands/publish-public';
import { breakpointCommand } from './commands/breakpoint';
import { log, type Command, findCommand, formatHelp, isHelpFlag } from './commands/shared';

const COMMANDS: readonly Command[] = [
  staticCommand,
  itemModelReportCommand,
  itemHarnessCommand,
  itemModelCalibrateCommand,
  itemModelDataCommand,
  itemShopCoverageCommand,
  itemModelScenariosCommand,
  itemModelFixtureCommand,
  backtestCommand,
  tunePriorsCommand,
  validateTagsCommand,
  checkTagsCommand,
  checkKeyCommand,
  playersCommand,
  matchesCommand,
  timelineCommand,
  backfillTimelinesCommand,
  backfillSummonersCommand,
  backfillChallengesCommand,
  backfillProfileStartersCommand,
  classifyItemsCommand,
  pruneCommand,
  migrateCommand,
  aggregateCommand,
  exportCommand,
  validateExportCommand,
  sampleReportCommand,
  deriveRolesCommand,
  statusCommand,
  rekeyCommand,
  profileSyncCommand,
  pullCommand,
  checkStatePrivateCommand,
  publishCommand,
  publishPublicCommand,
  breakpointCommand,
];

async function main(argv: string[]): Promise<void> {
  const [commandName, ...rest] = argv;

  if (!commandName || isHelpFlag(commandName)) {
    console.log(formatHelp(COMMANDS));
    return;
  }

  const command = findCommand(COMMANDS, commandName);
  if (!command) {
    throw new UsageError(`Unknown command: "${commandName}"\n\n${formatHelp(COMMANDS)}`);
  }

  if (rest.some(isHelpFlag)) {
    console.log(`Usage: ${command.usage}\n${command.description}`);
    return;
  }

  await command.run(rest);
}

/** Single place where errors are turned into messages and exit codes (no process.exit elsewhere). */
function handleError(err: unknown): void {
  if (err instanceof RiotAuthError) {
    log.error(`Authentication error: ${err.message}`);
    process.exitCode = EXIT.AUTH;
  } else if (err instanceof CliError) {
    log.error(err.message);
    process.exitCode = err.exitCode;
  } else {
    log.error(`Fatal error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = EXIT.FAILURE;
  }
}

main(process.argv.slice(2)).catch(handleError);
