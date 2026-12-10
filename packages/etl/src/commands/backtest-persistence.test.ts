import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, migrate } from '../db';
import { seedPatches } from '../patches.test-helpers';
import { UsageError } from '../cli-args';
import { mulberry32 } from '../backtest/draft';
import type { PersistenceReport } from '../backtest/persistence';
import { backtestCommand } from './backtest';

describe('backtest persistence command (D-161 item 10)', () => {
  let directory: string;
  let dbPath: string;
  let logSpy: ReturnType<typeof vi.spyOn>;
  const originalDbPath = process.env.DRAFTORB_DB_PATH;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'draftorb-persistence-'));
    dbPath = join(directory, 'test.sqlite');
    process.env.DRAFTORB_DB_PATH = dbPath;
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    logSpy.mockRestore();
    if (originalDbPath === undefined) delete process.env.DRAFTORB_DB_PATH;
    else process.env.DRAFTORB_DB_PATH = originalDbPath;
    rmSync(directory, { recursive: true, force: true });
  });

  /** SUPPORT only: 40 champions with a true spread, 4 patches, 120 games each. */
  function seedSimulation(): void {
    const db = openDb(dbPath);
    migrate(db);
    seedPatches(db, ['16.20', '16.21', '16.22', '16.23']);
    const rand = mulberry32(11);
    const effects = Array.from({ length: 40 }, () => (rand() - 0.5) * 0.06);
    const insertMatch = db.prepare(
      `INSERT INTO matches (match_id, platform, patch, queue_id, duration, created_at,
        avg_rank_score, rank_known_count)
       VALUES (?, 'euw1', ?, 420, 1800, 1, 6.5, 4)`,
    );
    const insertParticipant = db.prepare(
      `INSERT INTO participants (
        match_id, puuid, team_id, champion_id, role, win, rank_score, champion_games,
        keystone, primary_style, sub_style, perks_json, items_json, kills, deaths, assists
      ) VALUES (?, 'p', 100, ?, 'SUPPORT', ?, NULL, 0, 8000, 8000, 8000, '{}', '[]', 0, 0, 0)`,
    );
    let n = 0;
    db.transaction(() => {
      for (const patch of ['16.20', '16.21', '16.22', '16.23']) {
        for (let champion = 0; champion < 40; champion += 1) {
          for (let g = 0; g < 120; g += 1) {
            const matchId = `EUW1_${(n += 1)}`;
            insertMatch.run(matchId, patch);
            insertParticipant.run(
              matchId,
              champion + 1,
              rand() < 0.5 + (effects[champion] ?? 0) ? 1 : 0,
            );
          }
        }
      }
    })();
    db.close();
  }

  it('writes a report with the slope and the best prior per role', async () => {
    seedSimulation();
    const out = join(directory, 'persistence.json');

    await backtestCommand.run([
      'persistence',
      `--out=${out}`,
      '--roles=SUPPORT',
      '--grid=0,20,1000,3000',
      '--resamples=50',
    ]);

    const report = JSON.parse(readFileSync(out, 'utf8')) as PersistenceReport;
    expect(report.schemaVersion).toBe(1);
    expect(report.k0Grid).toEqual([0, 20, 1000, 3000]);
    expect(report.roles.map((role) => role.role)).toEqual(['SUPPORT']);
    const support = report.roles[0];
    expect(support?.insufficientData).toBe(false);
    expect(support?.byK0).toHaveLength(4);
    expect(support?.bestK0).not.toBeNull();
    // The summary names the role, the weak prior of today and the best one.
    const logged = logSpy.mock.calls.map((call: unknown[]) => String(call[0])).join('\n');
    expect(logged).toContain('SUPPORT');
    expect(logged).toContain('k0=20');
  });

  it('says so when there is no database', async () => {
    await backtestCommand.run(['persistence', `--out=${join(directory, 'x.json')}`]);
    const logged = logSpy.mock.calls.map((call: unknown[]) => String(call[0])).join('\n');
    expect(logged).toContain('no database');
  });

  it('rejects an unknown role, a malformed grid and a duplicated option', async () => {
    await expect(backtestCommand.run(['persistence', '--roles=FOO'])).rejects.toBeInstanceOf(
      UsageError,
    );
    await expect(backtestCommand.run(['persistence', '--grid=a,b'])).rejects.toBeInstanceOf(
      UsageError,
    );
    await expect(backtestCommand.run(['persistence', '--grid=-5,20'])).rejects.toBeInstanceOf(
      UsageError,
    );
    await expect(
      backtestCommand.run(['persistence', '--out=a.json', '--out=b.json']),
    ).rejects.toBeInstanceOf(UsageError);
    await expect(backtestCommand.run(['persistence', '--bogus'])).rejects.toBeInstanceOf(
      UsageError,
    );
  });
});
