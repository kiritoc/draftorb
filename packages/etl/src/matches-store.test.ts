import { describe, expect, it } from 'vitest';

import { openDb, migrate } from './db';
import { readCursor, rankSummary } from './matches-store';

describe('rankSummary', () => {
  it('means known ranks among stored participants and always includes the seed', () => {
    const ranks = new Map([
      ['ally', 6.5],
      ['enemy', 7],
      ['spectator', 9],
    ]);

    expect(rankSummary(ranks, ['ally', 'unknown'], 'seed', 5)).toEqual({
      avg: (6.5 + 5) / 2,
      known: 2,
    });
    expect(rankSummary(ranks, ['ally', 'enemy'], 'ally', 5)).toEqual({
      avg: (6.5 + 7) / 2,
      known: 2,
    });
    expect(rankSummary(ranks, ['unknown'], 'seed', 6.5)).toEqual({ avg: 6.5, known: 1 });
  });

  it('ignores ranks for puuids that are not stored participants', () => {
    const ranks = new Map([['metadata-only', 9]]);
    expect(rankSummary(ranks, ['stored-a', 'stored-b'], 'seed', 6.5)).toEqual({
      avg: 6.5,
      known: 1,
    });
  });
});

describe('readCursor (B-129)', () => {
  function withCursor(value: unknown) {
    const db = openDb(':memory:');
    migrate(db);
    db.prepare('INSERT INTO ingest_state (key, value) VALUES (?, ?)').run(
      'k',
      JSON.stringify(value),
    );
    return db;
  }

  it('readCursor returns null for non-numeric counters', () => {
    const db = withCursor({ status: 'partial', snapshot: ['A'], processed: 0, stored: '3' });
    expect(readCursor(db, 'k')).toBeNull();
    db.close();
  });

  it('readCursor accepts a legacy cursor without counters', () => {
    const db = withCursor({ snapshot: ['A', 'B'], processed: 5, sincePatch: '16.21' });
    expect(readCursor(db, 'k')).toMatchObject({
      status: 'partial',
      snapshot: ['A', 'B'],
      processed: 2,
      stored: 0,
      duplicates: 0,
      filtered: 0,
      invalid: 0,
      sincePatch: '16.21',
    });
    db.close();
  });
});
