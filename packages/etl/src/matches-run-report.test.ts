import { describe, expect, it, vi } from 'vitest';
import { openDb } from './db';
import { migrate } from './db/migrate';
import { ingestMatches } from './matches';
import { PLATFORM, makeMatch, seedMatchPatches, seedPlayer } from './matches.test-helpers';
import { RiotApiError, type Platform, type RiotClient } from './riot';

// D-169 item 5: every ingestion run reports how many API calls it made, per
// endpoint, how many matches it stored, and why it stopped. This is what
// tells whether volume is limited by the schedule or by the tracked players
// (D-160 update of 2026-12-10). Counts only: no player or match identifiers.

interface Fake {
  client: RiotClient;
  calls: Map<string, number>;
}

/** A client whose limiter counts calls like RiotRateLimiter does. */
function fakeClient(
  ids: Record<string, string[]>,
  matches: Record<string, unknown>,
  options: { failListing?: boolean; callsBefore?: number } = {},
): Fake {
  const calls = new Map<string, number>();
  const bump = (key: string) => calls.set(key, (calls.get(key) ?? 0) + 1);
  if (options.callsBefore !== undefined) {
    for (let i = 0; i < options.callsBefore; i += 1) bump('league-v4.entries');
  }
  const client = {
    getMatchIdsByPuuid: vi.fn(async (_platform: Platform, puuid: string) => {
      bump('match-v5.matchIds');
      if (options.failListing) throw new RiotApiError('server error', 500, 'u', 'd');
      return ids[puuid] ?? [];
    }),
    getMatch: vi.fn(async (_platform: Platform, matchId: string) => {
      bump('match-v5.match');
      return matches[matchId];
    }),
    getLeagueEntriesByPuuid: vi.fn(async () => {
      bump('league-v4.entriesByPuuid');
      return [];
    }),
    getChampionMastery: vi.fn(async () => {
      bump('champion-mastery-v4.byChampion');
      return null;
    }),
    getRateLimiter: () => ({
      getRequestsMade: () => [...calls.values()].reduce((a, b) => a + b, 0),
      getRequestsByMethod: () => new Map(calls),
    }),
  } as unknown as RiotClient;
  return { client, calls };
}

function freshDb(players: Array<[string, number]>) {
  const db = openDb(':memory:');
  migrate(db);
  seedMatchPatches(db);
  for (const [puuid, rank] of players) seedPlayer(db, puuid, rank);
  return db;
}

describe('ingestion run report (D-169 item 5)', () => {
  it('counts only the calls of this run, per endpoint', async () => {
    const db = freshDb([['p-a', 9]]);
    const { client } = fakeClient(
      { 'p-a': ['EUW1_1'] },
      { EUW1_1: makeMatch('EUW1_1') },
      { callsBefore: 50 },
    );

    const result = await ingestMatches({ platform: PLATFORM, db, client });

    expect(result.stored).toBe(1);
    expect(result.callsByMethod?.['match-v5.matchIds']).toBe(1);
    expect(result.callsByMethod?.['match-v5.match']).toBe(1);
    // The 50 calls made before the run are not part of it.
    expect(result.callsByMethod?.['league-v4.entries']).toBeUndefined();
    const sum = Object.values(result.callsByMethod ?? {}).reduce((a, b) => a + b, 0);
    expect(result.callsMade).toBe(sum);
    expect(result.callsMade).toBeGreaterThanOrEqual(2);
    db.close();
  });

  it('reports a run that visited every selected player as complete', async () => {
    const db = freshDb([
      ['p-a', 9],
      ['p-b', 8],
    ]);
    const { client } = fakeClient({}, {});
    const result = await ingestMatches({ platform: PLATFORM, db, client });
    expect(result.stopReason).toBe('complete');
    expect(result.playersSelected).toBe(2);
    db.close();
  });

  it('reports why a run stopped: time budget, call budget, failures', async () => {
    const timeDb = freshDb([['p-a', 9]]);
    const time = await ingestMatches({
      platform: PLATFORM,
      db: timeDb,
      client: fakeClient({}, {}).client,
      timeBudgetMs: 0,
    });
    expect(time.stopReason).toBe('time-budget');
    timeDb.close();

    const callDb = freshDb([['p-a', 9]]);
    const callRun = await ingestMatches({
      platform: PLATFORM,
      db: callDb,
      client: fakeClient({}, {}).client,
      callBudget: 0,
    });
    expect(callRun.stopReason).toBe('call-budget');
    callDb.close();

    const failDb = freshDb([
      ['p-a', 9],
      ['p-b', 8],
      ['p-c', 7],
      ['p-d', 6],
    ]);
    const failed = await ingestMatches({
      platform: PLATFORM,
      db: failDb,
      client: fakeClient({}, {}, { failListing: true }).client,
    });
    expect(failed.stopReason).toBe('failures');
    failDb.close();
  });

  it('logs one summary line with calls, calls per stored match and the stop reason', async () => {
    const db = freshDb([['p-a', 9]]);
    const { client } = fakeClient({ 'p-a': ['EUW1_1'] }, { EUW1_1: makeMatch('EUW1_1') });
    const lines: string[] = [];

    await ingestMatches({ platform: PLATFORM, db, client, onProgress: (m) => lines.push(m) });

    const summary = lines.find((line) => line.startsWith('Run report:'));
    expect(summary).toBeDefined();
    expect(summary).toMatch(/calls=\d+/);
    expect(summary).toMatch(/calls per stored match=\d+(\.\d+)?/);
    expect(summary).toContain('match-v5.match=1');
    expect(summary).toContain('stop=complete');
    expect(summary).toContain('players visited=1/1');
    // Counts only: no puuid or match id in a public log (D-078).
    expect(summary).not.toContain('p-a');
    expect(summary).not.toContain('EUW1_1');
    db.close();
  });

  it('still works with a client that exposes no call counter', async () => {
    const db = freshDb([['p-a', 9]]);
    const client = {
      getMatchIdsByPuuid: vi.fn(async () => []),
      getMatch: vi.fn(async () => undefined),
      getLeagueEntriesByPuuid: vi.fn(async () => []),
      getChampionMastery: vi.fn(async () => null),
    } as unknown as RiotClient;
    const lines: string[] = [];
    const result = await ingestMatches({
      platform: PLATFORM,
      db,
      client,
      onProgress: (m) => lines.push(m),
    });
    expect(result.callsMade).toBeUndefined();
    expect(lines.find((line) => line.startsWith('Run report:'))).toContain('calls=n/a');
    db.close();
  });
});
