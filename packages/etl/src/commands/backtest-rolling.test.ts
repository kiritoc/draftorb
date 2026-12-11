import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type Database from 'better-sqlite3';

import { buildEngineDataForPatches } from '../backtest/engine-data';
import { UsageError } from '../cli-args';
import { migrate, openDb } from '../db';
import { seedPatches } from '../patches.test-helpers';
import { SEALED_HOLDOUT_FROM_MS, isSealedHoldout } from '../sealed-holdout';
import { backtestCommand } from './backtest';
import { parseRollingArgs, rollingWindow, type RollingReport } from './backtest-rolling';

const ROLES = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'] as const;
const PATCHES = ['16.20', '16.21', '16.22'];
const MATCHES_PER_PATCH = 40;
const OUTSIDER = 999;

interface Seeded {
  sealedByPatch: Record<string, number>;
  openByPatch: Record<string, number>;
}

/**
 * Every match fields the same ten champions (team 100: 100-104, team 200:
 * 200-204). All matches are created after the sealed holdout adoption date,
 * so about 10% of them are sealed. In sealed matches of the first patch the
 * blue SUPPORT is OUTSIDER, a champion seen nowhere else.
 */
function seed(db: Database.Database): Seeded {
  seedPatches(db, PATCHES);
  const insertMatch = db.prepare(
    `INSERT INTO matches (match_id, platform, patch, queue_id, duration, created_at, avg_rank_score, rank_known_count)
     VALUES (?, 'euw1', ?, 420, 1800, ?, 6.5, 10)`,
  );
  const insertParticipant = db.prepare(
    `INSERT INTO participants (match_id, puuid, team_id, champion_id, role, win, rank_score, champion_games, keystone, primary_style, sub_style, perks_json, items_json, kills, deaths, assists)
     VALUES (?, ?, ?, ?, ?, ?, 6.5, 0, 8000, 8000, 8400, '[]', '[]', 0, 0, 0)`,
  );
  const result: Seeded = { sealedByPatch: {}, openByPatch: {} };
  let n = 0;
  for (const patch of PATCHES) {
    result.sealedByPatch[patch] = 0;
    result.openByPatch[patch] = 0;
    for (let i = 0; i < MATCHES_PER_PATCH; i += 1) {
      n += 1;
      const matchId = `EUW1_${7_400_000_000 + n}`;
      const createdAt = SEALED_HOLDOUT_FROM_MS + n * 1000;
      const sealed = isSealedHoldout(matchId, createdAt);
      if (sealed) result.sealedByPatch[patch] = (result.sealedByPatch[patch] ?? 0) + 1;
      else result.openByPatch[patch] = (result.openByPatch[patch] ?? 0) + 1;
      insertMatch.run(matchId, patch, createdAt);
      const blueWins = n % 2 === 0;
      for (const [teamId, teamWins] of [
        [100, blueWins],
        [200, !blueWins],
      ] as const) {
        for (const [index, role] of ROLES.entries()) {
          const outsider = sealed && patch === '16.20' && teamId === 100 && role === 'SUPPORT';
          insertParticipant.run(
            matchId,
            `puuid-${n}-${teamId}-${index}`,
            teamId,
            outsider ? OUTSIDER : teamId + index,
            role,
            teamWins ? 1 : 0,
          );
        }
      }
    }
  }
  return result;
}

describe('rollingWindow', () => {
  const patches = ['16.19', '16.20', '16.21', '16.22'];

  it('evaluates the last closed patches that have an earlier patch to train on', () => {
    expect(rollingWindow(patches, 3, false)).toEqual(['16.20', '16.21']);
    expect(rollingWindow(patches, 1, false)).toEqual(['16.21']);
    expect(rollingWindow(['16.19', '16.20'], 3, false)).toEqual([]);
  });

  it('evaluates every trainable patch in sealed mode, the open one included', () => {
    expect(rollingWindow(patches, 1, true)).toEqual(['16.20', '16.21', '16.22']);
  });
});

describe('parseRollingArgs', () => {
  it('defaults to the D-097 full roles, a 3-patch window and a Diamond user', () => {
    const parsed = parseRollingArgs([]);
    expect(parsed.roles).toEqual(['SUPPORT', 'TOP', 'JUNGLE']);
    expect(parsed.window).toBe(3);
    expect(parsed.userRank).toBe('DIAMOND');
    expect(parsed.sealed).toBe(false);
    expect(parsed.out.endsWith('backtest-rolling.json')).toBe(true);
    expect(parseRollingArgs(['--sealed']).out.endsWith('backtest-sealed.json')).toBe(true);
  });

  it('rejects minimal roles, unknown options and bad values', () => {
    expect(() => parseRollingArgs(['--roles=MID'])).toThrow(UsageError);
    expect(() => parseRollingArgs(['--bogus'])).toThrow(UsageError);
    expect(() => parseRollingArgs(['--window=0'])).toThrow(UsageError);
    expect(() => parseRollingArgs(['--user-rank=WOOD'])).toThrow(UsageError);
    expect(() => parseRollingArgs(['--sealed', '--sealed'])).toThrow(UsageError);
    expect(() => parseRollingArgs(['--out=a', '--out=b'])).toThrow(UsageError);
  });
});

describe('backtest rolling command', () => {
  let directory: string;
  let dbPath: string;
  let seeded: Seeded;
  let logSpy: ReturnType<typeof vi.spyOn>;
  const originalDbPath = process.env.DRAFTORB_DB_PATH;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'draftorb-rolling-'));
    dbPath = join(directory, 'test.sqlite');
    process.env.DRAFTORB_DB_PATH = dbPath;
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const db = openDb(dbPath);
    migrate(db);
    seeded = seed(db);
    db.close();
  });

  afterEach(() => {
    logSpy.mockRestore();
    if (originalDbPath === undefined) delete process.env.DRAFTORB_DB_PATH;
    else process.env.DRAFTORB_DB_PATH = originalDbPath;
    rmSync(directory, { recursive: true, force: true });
  });

  const read = (path: string): RollingReport =>
    JSON.parse(readFileSync(path, 'utf8')) as RollingReport;

  it('seeds both sealed and open matches in every patch', () => {
    for (const patch of PATCHES) {
      expect(seeded.sealedByPatch[patch]).toBeGreaterThan(0);
      expect(seeded.openByPatch[patch]).toBeGreaterThan(0);
    }
  });

  it('evaluates the closed patch on the earlier one and never the sealed matches', async () => {
    const out = join(directory, 'rolling.json');
    await backtestCommand.run(['rolling', `--out=${out}`, '--resamples=50']);
    const report = read(out);
    expect(report.kind).toBe('rolling');
    expect(report.window).toEqual(['16.21']);
    expect(report.openPatch).toBe('16.22');
    expect(report.patches[0]?.trainingPatches).toEqual(['16.20']);
    expect(report.patches[0]?.availableMatches).toBe(seeded.openByPatch['16.21']);
    // Two picks per match for each of SUPPORT, TOP and JUNGLE.
    expect(report.patches[0]?.points).toBe((seeded.openByPatch['16.21'] ?? 0) * 6);
    expect(report.summary?.sizeRulePassed).toBe(false);
    expect(report.summary?.model.centered.status).toBe('insufficient');
    expect(report.settings.minGamesPerRole).toBe(5000);
    expect(report.message).toContain('size rule NOT met');
  });

  it('caps the evaluated matches with a fixed hash sample', async () => {
    const out = join(directory, 'capped.json');
    await backtestCommand.run([
      'rolling',
      `--out=${out}`,
      '--resamples=0',
      '--max-matches-per-patch=5',
    ]);
    const first = read(out);
    expect(first.patches[0]?.evaluatedMatches).toBe(5);
    await backtestCommand.run([
      'rolling',
      `--out=${out}`,
      '--resamples=0',
      '--max-matches-per-patch=5',
    ]);
    expect(read(out).summary?.variants.full.logLoss).toBe(first.summary?.variants.full.logLoss);
  });

  it('evaluates only sealed matches with --sealed', async () => {
    const out = join(directory, 'sealed.json');
    await backtestCommand.run(['rolling', '--sealed', `--out=${out}`, '--resamples=0']);
    const report = read(out);
    expect(report.kind).toBe('sealed');
    expect(report.window).toEqual(['16.21', '16.22']);
    expect(report.patches.map((p) => p.availableMatches)).toEqual([
      seeded.sealedByPatch['16.21'],
      seeded.sealedByPatch['16.22'],
    ]);
  });

  it('never trains on sealed matches (B-182)', () => {
    const engine = buildEngineDataForPatches(dbPath, ['16.20'], [OUTSIDER]);
    const support = engine.dataByRole.SUPPORT;
    expect(support).toBeDefined();
    expect(support?.baselines.some((row) => row[0] === OUTSIDER)).toBe(false);
    expect(support?.baselines.some((row) => row[0] === 104)).toBe(true);
    // The candidate enumeration still lists it, so it can be reported as unscored.
    expect(support?.championIds).toContain(OUTSIDER);
  });

  it('keeps sealed matches out of the frozen draft backtest too (B-182)', async () => {
    const out = join(directory, 'draft.json');
    await backtestCommand.run(['draft', `--out=${out}`]);
    const report = JSON.parse(readFileSync(out, 'utf8')) as {
      holdoutGames: number;
      trainingGames: number;
    };
    expect(report.holdoutGames).toBe(seeded.openByPatch['16.22']);
    expect(report.trainingGames).toBe(
      (seeded.openByPatch['16.20'] ?? 0) + (seeded.openByPatch['16.21'] ?? 0),
    );
  });
});
