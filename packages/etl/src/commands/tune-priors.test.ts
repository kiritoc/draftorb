import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Database from 'better-sqlite3';

import { openDb, migrate } from '../db';
import { seedPatches } from '../patches.test-helpers';
import type { Role } from '@draftorb/shared';
import type { BacktestEngineData, BacktestGateOptions, DraftRow } from '../backtest/draft';
import { buildEngineData } from './backtest';
import { tunePriorsCommand } from './tune-priors';

/**
 * BL-061 / D-090 amendment regression guard: the `tune-priors` grid search
 * must evaluate candidates on the validation window (last training patch)
 * only. `evaluatePatch` is wrapped so the test fails if the search ever
 * targets the frozen holdout patch again; `buildEngineData` is spied to
 * assert the validation patch is excluded from the aggregate rebuild.
 */
vi.mock('../backtest/draft', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../backtest/draft')>();
  return {
    ...actual,
    evaluatePatch: vi.fn(
      (
        rows: readonly DraftRow[],
        engine: BacktestEngineData,
        roles: readonly Role[],
        patch: string,
        gateOptions?: BacktestGateOptions,
      ) => {
        const { holdoutPatch } = actual.draftPatchSplit(rows);
        if (holdoutPatch !== null && patch === holdoutPatch) {
          throw new Error(`tune-priors evaluated the frozen holdout patch ${holdoutPatch}`);
        }
        return actual.evaluatePatch(rows, engine, roles, patch, gateOptions);
      },
    ),
  };
});

vi.mock('./backtest', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./backtest')>();
  return {
    ...actual,
    buildEngineData: vi.fn(actual.buildEngineData),
  };
});

describe('tunePriorsCommand', () => {
  let directory: string;
  let dbPath: string;
  let logSpy: ReturnType<typeof vi.spyOn>;
  const originalDbPath = process.env.DRAFTORB_DB_PATH;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'draftorb-tune-priors-'));
    dbPath = join(directory, 'test.sqlite');
    process.env.DRAFTORB_DB_PATH = dbPath;
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.mocked(buildEngineData).mockClear();
  });

  afterEach(() => {
    logSpy.mockRestore();
    if (originalDbPath === undefined) {
      delete process.env.DRAFTORB_DB_PATH;
    } else {
      process.env.DRAFTORB_DB_PATH = originalDbPath;
    }
    rmSync(directory, { recursive: true, force: true });
  });

  const insertMatch = (db: Database.Database) =>
    db.prepare(
      `INSERT INTO matches (match_id, platform, patch, queue_id, duration, created_at, avg_rank_score, rank_known_count)
       VALUES (?, 'euw1', ?, 420, 1800, ?, 6.5, 10)`,
    );
  const insertParticipant = (db: Database.Database) =>
    db.prepare(
      `INSERT INTO participants (match_id, puuid, team_id, champion_id, role, win, rank_score, champion_games, keystone, primary_style, sub_style, perks_json, items_json, kills, deaths, assists)
       VALUES (?, ?, ?, ?, ?, ?, 6.5, 0, 8000, 8000, 8400, '[]', '[]', 0, 0, 0)`,
    );
  const roles = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'] as const;

  /** Three patches: 16.19 feeds the aggregates, 16.20 is the validation
   *  window, 16.21 is the frozen holdout the search must never read. */
  const seed = (db: Database.Database) => {
    seedPatches(db, ['16.19', '16.20', '16.21']);
    const matches = [
      ...Array.from({ length: 15 }, (_, i) => ({
        matchId: `p19-${i}`,
        patch: '16.19',
        createdAt: i + 1,
        blueWins: i % 2 === 0,
      })),
      ...Array.from({ length: 15 }, (_, i) => ({
        matchId: `p20-${i}`,
        patch: '16.20',
        createdAt: 100 + i,
        blueWins: i % 2 === 0,
      })),
      ...Array.from({ length: 5 }, (_, i) => ({
        matchId: `p21-${i}`,
        patch: '16.21',
        createdAt: 200 + i,
        blueWins: i % 2 === 0,
      })),
    ];
    for (const match of matches) {
      insertMatch(db).run(match.matchId, match.patch, match.createdAt);
      for (const [teamId, teamWins] of [
        [100, match.blueWins],
        [200, !match.blueWins],
      ] as const) {
        for (const [i, role] of roles.entries()) {
          // A real draft never repeats a champion across teams, and a
          // shared pick would ban the champion from the candidates.
          insertParticipant(db).run(
            match.matchId,
            `puuid-${match.matchId}-${teamId}-${i}`,
            teamId,
            teamId * 10 + i,
            role,
            teamWins ? 1 : 0,
          );
        }
      }
    }
  };

  it('evaluates every grid point on the validation patch only', async () => {
    const db = openDb(dbPath);
    migrate(db);
    seed(db);
    db.close();

    const out = join(directory, 'tune-priors.json');
    await tunePriorsCommand.run([`--out=${out}`]);

    const report = JSON.parse(readFileSync(out, 'utf8'));
    expect(report.holdoutPatch).toBe('16.21');
    expect(report.validationPatch).toBe('16.20');
    // The aggregate rebuild saw only 16.19: holdout always excluded,
    // validation patch excluded as the extra tuning window.
    expect(report.trainingPatches).toEqual(['16.19']);
    expect(vi.mocked(buildEngineData)).toHaveBeenCalledWith(expect.any(String), expect.any(Array), [
      '16.20',
    ]);
    // 3 x 4 x 3 grid points.
    expect(report.results).toHaveLength(36);
    for (const result of report.results) {
      // 15 validation matches x 10 participants, all roles: a holdout
      // evaluation would report the 5-match holdout counts instead.
      expect(result.predictions).toBe(150);
    }
    expect(report.best).not.toBeNull();
    expect(report.notes).toMatch(/holdout patch is never read/);
  });

  it('restricts the validation evaluation through --role', async () => {
    const db = openDb(dbPath);
    migrate(db);
    seed(db);
    db.close();

    const out = join(directory, 'tune-priors-support.json');
    await tunePriorsCommand.run([`--out=${out}`, '--role=SUPPORT']);

    const report = JSON.parse(readFileSync(out, 'utf8'));
    expect(report.role).toBe('SUPPORT');
    expect(report.validationPatch).toBe('16.20');
    // 15 validation matches x 2 SUPPORT participants.
    for (const result of report.results) {
      expect(result.predictions).toBe(30);
    }
  });

  it('writes an empty grid when there is no validation window', async () => {
    const db = openDb(dbPath);
    migrate(db);
    seedPatches(db, ['16.21']);
    const match = insertMatch(db);
    const participant = insertParticipant(db);
    match.run('only-0', '16.21', 1);
    for (const [teamId, teamWins] of [
      [100, true],
      [200, false],
    ] as const) {
      for (const [i, role] of roles.entries()) {
        participant.run(
          `only-0`,
          `puuid-only-${teamId}-${i}`,
          teamId,
          teamId * 10 + i,
          role,
          teamWins ? 1 : 0,
        );
      }
    }
    db.close();

    const out = join(directory, 'tune-priors-single.json');
    await tunePriorsCommand.run([`--out=${out}`]);

    const report = JSON.parse(readFileSync(out, 'utf8'));
    expect(report.holdoutPatch).toBe('16.21');
    expect(report.validationPatch).toBeNull();
    expect(report.results).toEqual([]);
    expect(report.best).toBeNull();
  });
});
