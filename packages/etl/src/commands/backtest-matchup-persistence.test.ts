import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, migrate } from '../db';
import { seedPatches } from '../patches.test-helpers';
import { UsageError } from '../cli-args';
import { mulberry32 } from '../backtest/draft';
import type { MatchupPersistenceReport } from '../backtest/persistence-matchup';
import { backtestCommand } from './backtest';

describe('backtest matchup-persistence command', () => {
  let directory: string;
  let dbPath: string;
  let logSpy: ReturnType<typeof vi.spyOn>;
  const originalDbPath = process.env.DRAFTORB_DB_PATH;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'draftorb-matchup-persistence-'));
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

  /** Full 5v5 matches: SUPPORT matchup cells cycle over a small champion set. */
  function seedSimulation(): void {
    const db = openDb(dbPath);
    migrate(db);
    seedPatches(db, ['16.20', '16.21', '16.22', '16.23']);
    const rand = mulberry32(11);
    const insertMatch = db.prepare(
      `INSERT INTO matches (match_id, platform, patch, queue_id, duration, created_at,
        avg_rank_score, rank_known_count)
       VALUES (?, 'euw1', ?, 420, 1800, 1, 6.5, 4)`,
    );
    const insertParticipant = db.prepare(
      `INSERT INTO participants (
        match_id, puuid, team_id, champion_id, role, win, rank_score, champion_games,
        keystone, primary_style, sub_style, perks_json, items_json, kills, deaths, assists
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, 0, 8000, 8000, 8000, '{}', '[]', 0, 0, 0)`,
    );
    const roster = (teamId: number, supportId: number) =>
      [
        [supportId, 'SUPPORT'],
        [201, 'ADC'],
        [211, 'TOP'],
        [212, 'JUNGLE'],
        [213, 'MID'],
      ] as const;
    const enemyRoster = (supportId: number) =>
      [
        [supportId, 'SUPPORT'],
        [202, 'ADC'],
        [221, 'TOP'],
        [222, 'JUNGLE'],
        [223, 'MID'],
      ] as const;
    let n = 0;
    db.transaction(() => {
      for (const patch of ['16.20', '16.21', '16.22', '16.23']) {
        for (let g = 0; g < 960; g += 1) {
          const matchId = `EUW1_${(n += 1)}`;
          insertMatch.run(matchId, patch);
          const allySupport = 1 + (g % 6);
          const enemySupport = 101 + (Math.floor(g / 6) % 4);
          const winA = rand() < 0.5 ? 1 : 0;
          for (const [championId, role] of roster(1, allySupport)) {
            insertParticipant.run(matchId, `a${championId}`, 1, championId, role, winA);
          }
          for (const [championId, role] of enemyRoster(enemySupport)) {
            insertParticipant.run(matchId, `b${championId}`, 2, championId, role, 1 - winA);
          }
        }
      }
    })();
    db.close();
  }

  it('writes a matchup persistence report', async () => {
    seedSimulation();
    const out = join(directory, 'matchup-persistence.json');

    await backtestCommand.run([
      'matchup-persistence',
      `--out=${out}`,
      '--roles=SUPPORT',
      '--k-grid=0,160,2560',
      '--klane-grid=0,160,2560',
      '--resamples=50',
    ]);

    const report = JSON.parse(readFileSync(out, 'utf8')) as MatchupPersistenceReport;
    expect(report.schemaVersion).toBe(1);
    expect(report.kGrid).toEqual([0, 160, 2560]);
    expect(report.kLaneGrid).toEqual([0, 160, 2560]);
    expect(report.roles.map((role) => role.role)).toEqual(['SUPPORT']);
    const support = report.roles[0];
    const names = support?.groups.map((g) => g.group);
    expect(names).toEqual(['pair', 'lane', 'pairAlly', 'pairEnemy', 'laneVs', 'laneFull']);
    const pairEnemy = support?.groups.find((g) => g.group === 'pairEnemy');
    expect(pairEnemy?.insufficientData).toBe(false);
    expect(pairEnemy?.byPrior).toHaveLength(3);
    // The summary names the role and the pooled groups.
    const logged = logSpy.mock.calls.map((call: unknown[]) => String(call[0])).join('\n');
    expect(logged).toContain('SUPPORT');
    expect(logged).toContain('pair:');
  });

  it('says so when there is no database', async () => {
    await backtestCommand.run(['matchup-persistence', `--out=${join(directory, 'x.json')}`]);
    const logged = logSpy.mock.calls.map((call: unknown[]) => String(call[0])).join('\n');
    expect(logged).toContain('no database');
  });

  it('rejects an unknown role, a malformed grid and a duplicated option', async () => {
    await expect(
      backtestCommand.run(['matchup-persistence', '--roles=FOO']),
    ).rejects.toBeInstanceOf(UsageError);
    await expect(
      backtestCommand.run(['matchup-persistence', '--k-grid=a,b']),
    ).rejects.toBeInstanceOf(UsageError);
    await expect(
      backtestCommand.run(['matchup-persistence', '--klane-grid=-5,20']),
    ).rejects.toBeInstanceOf(UsageError);
    await expect(
      backtestCommand.run(['matchup-persistence', '--out=a.json', '--out=b.json']),
    ).rejects.toBeInstanceOf(UsageError);
    await expect(backtestCommand.run(['matchup-persistence', '--bogus'])).rejects.toBeInstanceOf(
      UsageError,
    );
  });
});
