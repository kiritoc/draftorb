/**
 * @draftorb/etl — `backtest persistence` command (D-161 item 10).
 *
 * Reads the stored matches (sealed holdout left out), runs the champion
 * persistence test and writes a JSON report. It tells which prior strength
 * `k0` predicts a champion's next-patch win rate best, and how far the
 * engine's current value is from it. Read-only: the database is opened
 * read-only and no aggregate table is touched.
 */
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Role } from '@draftorb/shared';

import { loadPatchIndex, loadPersistenceRows } from '../backtest/persistence-load';
import {
  runPersistenceTest,
  type PersistenceReport,
  type PersistenceRoleReport,
} from '../backtest/persistence';
import { UsageError } from '../cli-args';
import { defaultPublicDataDir } from '../config/paths';
import { log } from './shared';

const ALL_ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];
/** Includes 20, the engine's current k0, and 0, the raw win rate. */
const DEFAULT_GRID = [0, 20, 100, 300, 700, 1000, 1500, 2000, 3000, 5000];
export const PERSISTENCE_USAGE =
  'backtest persistence [--out=<path>] [--roles=<TOP,JUNGLE,MID,ADC,SUPPORT>] [--grid=<k0,k0,...>] [--resamples=<n>]';

interface Parsed {
  out: string;
  roles: Role[] | undefined;
  grid: number[];
  resamples: number | undefined;
}

function single(args: readonly string[], name: string): string | undefined {
  const matches = args.filter((arg) => arg.startsWith(`--${name}=`));
  if (matches.length > 1) {
    throw new UsageError(`Duplicate --${name} option.\nUsage: ${PERSISTENCE_USAGE}`);
  }
  const value = matches[0]?.slice(name.length + 3);
  if (matches.length === 1 && (value === undefined || value === '')) {
    throw new UsageError(`Missing value for --${name}.\nUsage: ${PERSISTENCE_USAGE}`);
  }
  return value;
}

function parseArgs(args: readonly string[]): Parsed {
  const unknown = args.filter(
    (arg) =>
      !['--out=', '--roles=', '--grid=', '--resamples='].some((prefix) => arg.startsWith(prefix)),
  );
  if (unknown.length > 0) {
    throw new UsageError(`Unknown option(s): ${unknown.join(' ')}\nUsage: ${PERSISTENCE_USAGE}`);
  }

  const rolesValue = single(args, 'roles');
  let roles: Role[] | undefined;
  if (rolesValue !== undefined) {
    const parsed = rolesValue.split(',').map((r) => r.trim().toUpperCase());
    const invalid = parsed.filter((r) => !ALL_ROLES.includes(r as Role));
    if (invalid.length > 0) {
      throw new UsageError(
        `Unknown role(s) in --roles: ${invalid.join(', ')}. Valid roles: ${ALL_ROLES.join(', ')}`,
      );
    }
    roles = [...new Set(parsed as Role[])];
  }

  const gridValue = single(args, 'grid');
  let grid = DEFAULT_GRID;
  if (gridValue !== undefined) {
    grid = gridValue.split(',').map((part) => Number(part.trim()));
    if (grid.some((k0) => !Number.isFinite(k0) || k0 < 0)) {
      throw new UsageError(
        `--grid needs non-negative numbers separated by commas.\nUsage: ${PERSISTENCE_USAGE}`,
      );
    }
  }

  const resamplesValue = single(args, 'resamples');
  let resamples: number | undefined;
  if (resamplesValue !== undefined) {
    resamples = Number(resamplesValue);
    if (!Number.isInteger(resamples) || resamples < 0) {
      throw new UsageError(
        `--resamples needs a non-negative integer.\nUsage: ${PERSISTENCE_USAGE}`,
      );
    }
  }

  return {
    out:
      single(args, 'out') ??
      join(process.env.DRAFTORB_PUBLIC_DIR ?? defaultPublicDataDir(), 'backtest-persistence.json'),
    roles,
    grid,
    resamples,
  };
}

function formatSlope(value: number | null, lower: number | null, upper: number | null): string {
  if (value === null) return 'n/a';
  const interval =
    lower === null || upper === null ? '' : ` [${lower.toFixed(2)}, ${upper.toFixed(2)}]`;
  return `${value.toFixed(2)}${interval}`;
}

function describeRole(role: PersistenceRoleReport): string {
  if (role.insufficientData) {
    return `${role.role}: insufficient data (${role.points} champion-patch points).`;
  }
  const today = role.byK0.find((r) => r.k0 === 20);
  const best = role.byK0.find((r) => r.k0 === role.bestK0);
  const parts = [
    `${role.role}: ${role.points} points, ${role.champions} champions, test patches ${role.testPatches.join(', ')}`,
  ];
  if (today !== undefined) {
    parts.push(
      `k0=20 (engine today) slope ${formatSlope(today.slope, today.slopeCiLower, today.slopeCiUpper)}`,
    );
  }
  if (best !== undefined) {
    parts.push(
      `best k0=${best.k0} slope ${formatSlope(best.slope, best.slopeCiLower, best.slopeCiUpper)}` +
        (role.bestAtGridEdge ? ' (at the edge of the grid: widen it)' : ''),
    );
  }
  return parts.join('; ');
}

export async function runPersistenceCommand(
  args: readonly string[],
  dbPath: string,
): Promise<void> {
  const parsed = parseArgs(args);
  if (!existsSync(dbPath)) {
    log.info(`no database at ${dbPath}`);
    return;
  }
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  let report: PersistenceReport;
  try {
    report = runPersistenceTest(loadPersistenceRows(db), {
      patchIndex: loadPatchIndex(db),
      k0Grid: parsed.grid,
      roles: parsed.roles,
      resamples: parsed.resamples,
    });
  } finally {
    db.close();
  }

  mkdirSync(dirname(parsed.out), { recursive: true });
  writeFileSync(parsed.out, JSON.stringify(report, null, 2), 'utf8');
  log.info(`Persistence report written to ${parsed.out}`);
  for (const role of report.roles) log.detail(describeRole(role));
}
