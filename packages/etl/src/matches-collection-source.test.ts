import { describe, expect, it } from 'vitest';
import type { PoolConfig } from '@draftorb/shared';
import { openDb } from './db';
import { migrate } from './db/migrate';
import { ingestMatches } from './matches';
import {
  PLATFORM,
  makeMatch,
  mockClient,
  seedMatchPatches,
  seedParticipant,
  seedPlayer,
} from './matches.test-helpers';

// D-169 item 1: every stored match records how collection reached it. The
// information cannot be rebuilt later, so it is written at ingestion.

const POOL: PoolConfig = { schemaVersion: 1, pools: { SUPPORT: [{ championId: 267 }] } };

function sources(db: ReturnType<typeof openDb>): Record<string, string | null> {
  const rows = db.prepare('SELECT match_id, collection_source FROM matches').all() as {
    match_id: string;
    collection_source: string | null;
  }[];
  return Object.fromEntries(rows.map((row) => [row.match_id, row.collection_source]));
}

describe('matches.collection_source (D-169)', () => {
  it('is an optional column that only accepts seed or pool', () => {
    const db = openDb(':memory:');
    migrate(db);
    const insert = db.prepare(
      `INSERT INTO matches (match_id, platform, patch, queue_id, duration, created_at,
        avg_rank_score, rank_known_count, collection_source)
       VALUES (?, 'euw1', '16.21', 420, 1800, 1, 6.5, 1, ?)`,
    );
    expect(() => insert.run('EUW1_A', null)).not.toThrow();
    expect(() => insert.run('EUW1_B', 'seed')).not.toThrow();
    expect(() => insert.run('EUW1_C', 'pool')).not.toThrow();
    expect(() => insert.run('EUW1_D', 'other')).toThrow();
    db.close();
  });

  it('marks matches reached through a pool-matching player as pool, the others as seed', async () => {
    const db = openDb(':memory:');
    migrate(db);
    seedMatchPatches(db);
    seedPlayer(db, 'p-high', 9);
    seedPlayer(db, 'p-low', 5);
    // p-low was already seen playing a pool champion x role pair.
    seedParticipant(db, {
      matchId: 'EUW1_SEED',
      puuid: 'p-low',
      championId: 267,
      role: 'SUPPORT',
    });
    const client = mockClient(
      { 'p-high': ['EUW1_H'], 'p-low': ['EUW1_L'] },
      { EUW1_H: makeMatch('EUW1_H'), EUW1_L: makeMatch('EUW1_L') },
    );

    await ingestMatches({ platform: PLATFORM, db, client, poolConfig: POOL });

    expect(sources(db)).toEqual({
      EUW1_H: 'seed',
      EUW1_L: 'pool',
      // Stored before the column existed: unknown, never guessed.
      EUW1_SEED: null,
    });
    db.close();
  });

  it('records seed for every match when no pool is configured', async () => {
    const db = openDb(':memory:');
    migrate(db);
    seedMatchPatches(db);
    seedPlayer(db, 'p-high', 9);
    const client = mockClient({ 'p-high': ['EUW1_H'] }, { EUW1_H: makeMatch('EUW1_H') });

    await ingestMatches({ platform: PLATFORM, db, client });

    expect(sources(db)).toEqual({ EUW1_H: 'seed' });
    db.close();
  });

  it('keeps the first source when a later player lists the same match', async () => {
    const db = openDb(':memory:');
    migrate(db);
    seedMatchPatches(db);
    seedPlayer(db, 'p-high', 9);
    const shared = makeMatch('EUW1_SHARED');
    await ingestMatches({
      platform: PLATFORM,
      db,
      client: mockClient({ 'p-high': ['EUW1_SHARED'] }, { EUW1_SHARED: shared }),
    });
    expect(sources(db)).toEqual({ EUW1_SHARED: 'seed' });

    // A pool-matching player now lists the same match: it is a duplicate.
    seedPlayer(db, 'p-low', 5);
    seedParticipant(db, {
      matchId: 'EUW1_SEED',
      puuid: 'p-low',
      championId: 267,
      role: 'SUPPORT',
    });
    await ingestMatches({
      platform: PLATFORM,
      db,
      client: mockClient({ 'p-low': ['EUW1_SHARED'] }, { EUW1_SHARED: shared }),
      poolConfig: POOL,
    });

    expect(sources(db).EUW1_SHARED).toBe('seed');
    db.close();
  });
});
