/**
 * @draftorb/etl — `tune-priors` command (Phase 1.2 of the model upgrade).
 *
 * Grid-searches the shrinkage priors (`k0`, `k`, `kLane`) on the validation
 * window — the LAST TRAINING PATCH — never on the frozen temporal holdout
 * used by `backtest draft` (D-090 amendment, BL-061; the same train-only
 * practice as the D-133 matchup experiment). The aggregate rebuild
 * excludes both the holdout patch and the validation patch, so neither
 * leaks into the engine inputs; each grid point is one `evaluatePatch`
 * call on validation-patch rows only. The report lists every configuration
 * sorted by validation log-loss so the owner can pick priors with evidence
 * instead of the SPECS §3 guesses. `--role` restricts evaluation to one
 * role's players (the aggregate rebuild still covers every role, since
 * pair tables are per `my_role`). `pairMainEffectAdjust` stays at its
 * config default — tune the priors first, then A/B the flag separately.
 */

import Database from 'better-sqlite3';
import { existsSync } from 'node:fs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { DEFAULT_CONFIG, type RankWeightingConfig } from '@draftorb/engine';
import { roleSchema, type Role } from '@draftorb/shared';

import { draftPatchSplit, evaluatePatch, type DraftRow } from '../backtest/draft';
import { UsageError } from '../cli-args';
import { defaultPublicDataDir, resolveRepoRoot } from '../config/paths';
import { log, parsePositionals, type Command } from './shared';
import { buildEngineData } from './backtest';

const ALL_ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];

interface GridSpec {
  readonly k0: readonly number[];
  readonly k: readonly number[];
  readonly kLane: readonly number[];
}

/** Default grid: coarse sweep around the SPECS §3 priors (k0=20, k=kLane=40). */
const DEFAULT_GRID: GridSpec = {
  k0: [10, 20, 40],
  k: [20, 40, 80, 160],
  kLane: [20, 40, 80],
};

interface TuneResult {
  readonly k0: number;
  readonly k: number;
  readonly kLane: number;
  readonly s: number;
  readonly logLoss: number | null;
  readonly brier: number | null;
  readonly baselineLogLoss: number | null;
  readonly predictions: number;
  readonly unscored: number;
}

interface TuneReport {
  readonly generatedAt: string;
  readonly role: Role | 'ALL';
  /** Frozen holdout patch (latest); recorded for context, never read by
   *  the search (D-023 gate stays clean, D-090 amendment). */
  readonly holdoutPatch: string | null;
  /** Last training patch the grid search evaluates candidates on. */
  readonly validationPatch: string | null;
  /** Patches the aggregate rebuild was restricted to (training window
   *  minus the validation patch). */
  readonly trainingPatches: string[];
  readonly grid: GridSpec;
  readonly results: TuneResult[];
  readonly best: TuneResult | null;
  readonly notes: string;
}

function parseArgs(args: string[]): { role: Role | 'ALL'; out: string } {
  const roleArgs = args.filter((a) => a.startsWith('--role='));
  const outArgs = args.filter((a) => a.startsWith('--out='));
  const positional = args.filter((a) => !a.startsWith('--role=') && !a.startsWith('--out='));
  parsePositionals(positional, 0, 'tune-priors [--role=ROLE] [--out=<path>]');
  if (roleArgs.length > 1 || outArgs.length > 1) {
    throw new UsageError('Duplicate option.\nUsage: tune-priors [--role=ROLE] [--out=<path>]');
  }
  const roleValue = roleArgs[0]?.slice('--role='.length) ?? 'ALL';
  let role: Role | 'ALL' = 'ALL';
  if (roleValue !== 'ALL') {
    const parsed = roleSchema.safeParse(roleValue);
    if (!parsed.success) {
      throw new UsageError(
        `Unknown role "${roleValue}".\nUsage: tune-priors [--role=ROLE] [--out=<path>]`,
      );
    }
    role = parsed.data;
  }
  const outValue = outArgs[0]?.slice('--out='.length);
  if (outArgs.length === 1 && (outValue === undefined || outValue === '')) {
    throw new UsageError(
      'Missing value for --out.\nUsage: tune-priors [--role=ROLE] [--out=<path>]',
    );
  }
  const out =
    outValue !== undefined && outValue !== ''
      ? outValue
      : join(process.env.DRAFTORB_PUBLIC_DIR ?? defaultPublicDataDir(), `tune-priors-${role}.json`);
  return { role, out };
}

function gridConfigs(grid: GridSpec): RankWeightingConfig[] {
  const configs: RankWeightingConfig[] = [];
  for (const k0 of grid.k0) {
    for (const k of grid.k) {
      for (const kLane of grid.kLane) {
        configs.push({
          ...DEFAULT_CONFIG,
          k0,
          k,
          kLane,
        });
      }
    }
  }
  return configs;
}

async function runTunePriors(args: string[]): Promise<void> {
  const { role, out } = parseArgs(args);
  const dbPath = resolve(
    process.env.DRAFTORB_DB_PATH ?? join(resolveRepoRoot(), 'data', 'DraftOrb.sqlite'),
  );
  if (!existsSync(dbPath)) {
    log.info(`no database at ${dbPath}`);
    return;
  }

  const db: Database.Database = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    const rows = db
      .prepare(
        `SELECT
           m.match_id AS matchId, m.patch AS patch, p.team_id AS teamId,
           p.champion_id AS championId, p.role AS role, p.win AS win,
           m.avg_rank_score AS matchRankScore, p.puuid AS playerId
         FROM participants p
         JOIN matches m ON m.match_id = p.match_id`,
      )
      .all() as DraftRow[];

    // D-090 amendment / BL-061: the search runs on the validation window
    // (last training patch) only. `buildEngineData` always excludes the
    // holdout patch; passing the validation patch as an extra exclusion
    // keeps it out of the aggregates too, so candidates are scored on data
    // that predates the window they are evaluated on — the same
    // train-only practice as the D-133 matchup experiment.
    const { holdoutPatch, trainingPatches } = draftPatchSplit(rows);
    const validationPatch = trainingPatches[trainingPatches.length - 1] ?? null;
    const enginePatches = validationPatch === null ? [] : trainingPatches.slice(0, -1);

    const engine = buildEngineData(dbPath, rows, validationPatch === null ? [] : [validationPatch]);
    // Restrict evaluation to one role's players when requested; the data
    // tables stay complete so the matchup context is unchanged.
    const dataByRole =
      role === 'ALL'
        ? engine.dataByRole
        : Object.fromEntries(Object.entries(engine.dataByRole).filter(([r]) => r === role));
    const evalRoles: readonly Role[] = role === 'ALL' ? ALL_ROLES : [role];

    const results: TuneResult[] = [];
    if (validationPatch === null) {
      log.info(
        'No validation window: need at least two stored patches ' +
          '(a training patch to tune on plus the frozen holdout).',
      );
    }
    if (validationPatch !== null) {
      for (const config of gridConfigs(DEFAULT_GRID)) {
        // Point metrics only: resamples 0 skips the bootstrap work; the
        // grid never touches the holdout (D-023 gate stays clean).
        const ev = evaluatePatch(rows, { dataByRole, config }, evalRoles, validationPatch, {
          resamples: 0,
        });
        results.push({
          k0: config.k0,
          k: config.k,
          kLane: config.kLane,
          s: config.s,
          logLoss: ev.logLoss,
          brier: ev.brier,
          baselineLogLoss: ev.baselineLogLoss,
          predictions: ev.predictions,
          unscored: ev.unscored,
        });
        log.detail(
          `k0=${config.k0} k=${config.k} kLane=${config.kLane}: validation log-loss ${ev.logLoss?.toFixed(4) ?? 'n/a'}`,
        );
      }
    }

    const scored = results
      .filter((r) => r.logLoss !== null)
      .sort((a, b) => (a.logLoss ?? 0) - (b.logLoss ?? 0));
    const report: TuneReport = {
      generatedAt: new Date().toISOString(),
      role,
      holdoutPatch,
      validationPatch,
      trainingPatches: enginePatches,
      grid: DEFAULT_GRID,
      results,
      best: scored[0] ?? null,
      notes:
        'Grid search on the validation window (last training patch); the frozen ' +
        'holdout patch is never read by the search (D-090 amendment, BL-061). ' +
        'Engine aggregates are built from earlier patches only. ' +
        'Confirm with `pnpm etl backtest draft` before changing DEFAULT_CONFIG. ' +
        'pairMainEffectAdjust is not part of this grid.',
    };

    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(report, null, 2), 'utf8');
    log.info(`Tune-priors report written to ${out}`);
    if (report.best !== null) {
      log.detail(
        `best: k0=${report.best.k0} k=${report.best.k} kLane=${report.best.kLane} log-loss=${report.best.logLoss?.toFixed(4)}`,
      );
    }
  } finally {
    db.close();
  }
}

export const tunePriorsCommand: Command = {
  name: 'tune-priors',
  usage: 'tune-priors [--role=ROLE] [--out=<path>]',
  description:
    'Grid-search k0/k/kLane shrinkage priors on the validation window (never the holdout)',
  run: runTunePriors,
};
