/**
 * @draftorb/etl — `backtest matchup-persistence` command.
 *
 * Matchup counterpart of `backtest persistence` (D-161 item 10): reads the
 * stored matches (sealed holdout left out), runs the matchup-cell
 * persistence test and writes a JSON report. It tells which prior strength
 * `k` (pair terms) and `kLane` (lane terms) predict a matchup cell's
 * next-patch win rate best, per role and per cell family. Read-only: the
 * database is opened read-only and no aggregate table is touched.
 */
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Role } from '@draftorb/shared';

import { loadMatchupMatches, loadPatchIndex } from '../backtest/persistence-load';
import {
  runMatchupPersistenceTest,
  type MatchupGroupReport,
  type MatchupPersistenceReport,
  type MatchupRoleReport,
} from '../backtest/persistence-matchup';
import { UsageError } from '../cli-args';
import { defaultPublicDataDir } from '../config/paths';
import { log } from './shared';

const ALL_ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];
/**
 * Default grid: 0 is the raw win rate, then powers of four around the
 * engine's current k = kLane = 40. Matchup cells are far thinner than
 * champion rows, so the useful range sits well above the champion k0 = 20
 * that the first persistence run rejected.
 */
const DEFAULT_GRID = [0, 40, 160, 640, 2560, 10240];
export const MATCHUP_PERSISTENCE_USAGE =
  'backtest matchup-persistence [--out=<path>] [--roles=<TOP,JUNGLE,MID,ADC,SUPPORT>] [--k-grid=<k,...>] [--klane-grid=<k,...>] [--resamples=<n>]';

interface Parsed {
  out: string;
  roles: Role[] | undefined;
  kGrid: number[];
  kLaneGrid: number[];
  resamples: number | undefined;
}

function single(args: readonly string[], name: string): string | undefined {
  const matches = args.filter((arg) => arg.startsWith(`--${name}=`));
  if (matches.length > 1) {
    throw new UsageError(`Duplicate --${name} option.\nUsage: ${MATCHUP_PERSISTENCE_USAGE}`);
  }
  const value = matches[0]?.slice(name.length + 3);
  if (matches.length === 1 && (value === undefined || value === '')) {
    throw new UsageError(`Missing value for --${name}.\nUsage: ${MATCHUP_PERSISTENCE_USAGE}`);
  }
  return value;
}

function parseGrid(value: string | undefined, flag: string): number[] {
  if (value === undefined) return DEFAULT_GRID;
  const grid = value.split(',').map((part) => Number(part.trim()));
  if (grid.some((k) => !Number.isFinite(k) || k < 0)) {
    throw new UsageError(
      `${flag} needs non-negative numbers separated by commas.\nUsage: ${MATCHUP_PERSISTENCE_USAGE}`,
    );
  }
  return grid;
}

function parseArgs(args: readonly string[]): Parsed {
  const known = ['--out=', '--roles=', '--k-grid=', '--klane-grid=', '--resamples='];
  const unknown = args.filter((arg) => !known.some((prefix) => arg.startsWith(prefix)));
  if (unknown.length > 0) {
    throw new UsageError(
      `Unknown option(s): ${unknown.join(' ')}\nUsage: ${MATCHUP_PERSISTENCE_USAGE}`,
    );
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

  const resamplesValue = single(args, 'resamples');
  let resamples: number | undefined;
  if (resamplesValue !== undefined) {
    resamples = Number(resamplesValue);
    if (!Number.isInteger(resamples) || resamples < 0) {
      throw new UsageError(
        `--resamples needs a non-negative integer.\nUsage: ${MATCHUP_PERSISTENCE_USAGE}`,
      );
    }
  }

  return {
    out:
      single(args, 'out') ??
      join(
        process.env.DRAFTORB_PUBLIC_DIR ?? defaultPublicDataDir(),
        'backtest-matchup-persistence.json',
      ),
    roles,
    kGrid: parseGrid(single(args, 'k-grid'), '--k-grid'),
    kLaneGrid: parseGrid(single(args, 'klane-grid'), '--klane-grid'),
    resamples,
  };
}

function formatSlope(value: number | null, lower: number | null, upper: number | null): string {
  if (value === null) return 'n/a';
  const interval =
    lower === null || upper === null ? '' : ` [${lower.toFixed(2)}, ${upper.toFixed(2)}]`;
  return `${value.toFixed(2)}${interval}`;
}

/** Engine's current prior strengths (DEFAULT_CONFIG k = kLane = 40). */
const ENGINE_K = 40;

function describeGroup(group: MatchupGroupReport): string {
  if (group.insufficientData) {
    return `${group.group}: insufficient data (${group.points} cell-patch points).`;
  }
  const today = group.byPrior.find((r) => r.prior === ENGINE_K);
  const best = group.byPrior.find((r) => r.prior === group.bestPrior);
  const parts = [
    `${group.group}: ${group.points} points, ${group.cells} cells, test patches ${group.testPatches.join(', ')}`,
  ];
  if (today !== undefined) {
    parts.push(
      `k=${ENGINE_K} (engine today) slope ${formatSlope(today.slope, today.slopeCiLower, today.slopeCiUpper)}`,
    );
  }
  if (best !== undefined) {
    parts.push(
      `best k=${best.prior} slope ${formatSlope(best.slope, best.slopeCiLower, best.slopeCiUpper)}` +
        (group.bestAtGridEdge ? ' (at the edge of the grid: widen it)' : ''),
    );
  }
  return parts.join('; ');
}

function describeRole(role: MatchupRoleReport): string {
  const parts = role.groups
    .filter((g) => g.group === 'pair' || g.group === 'lane')
    .map((g) => describeGroup(g));
  return `${role.role}:\n  ${parts.join('\n  ')}`;
}

export async function runMatchupPersistenceCommand(
  args: readonly string[],
  dbPath: string,
): Promise<void> {
  const parsed = parseArgs(args);
  if (!existsSync(dbPath)) {
    log.info(`no database at ${dbPath}`);
    return;
  }
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  let report: MatchupPersistenceReport;
  try {
    report = runMatchupPersistenceTest(loadMatchupMatches(db), {
      patchIndex: loadPatchIndex(db),
      kGrid: parsed.kGrid,
      kLaneGrid: parsed.kLaneGrid,
      roles: parsed.roles,
      resamples: parsed.resamples,
    });
  } finally {
    db.close();
  }

  mkdirSync(dirname(parsed.out), { recursive: true });
  writeFileSync(parsed.out, JSON.stringify(report, null, 2), 'utf8');
  log.info(`Matchup persistence report written to ${parsed.out}`);
  for (const role of report.roles) log.detail(describeRole(role));
}
