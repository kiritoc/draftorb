import { describe, expect, it } from 'vitest';
import { openDb } from './db';
import { migrate } from './db/migrate';
import { loadMatchTimeExperience } from './match-time-experience';

// D-169 item 2: experience at the time of the match, from stored matches
// only. `participants.champion_games` counts the player's games on the
// champion over the whole database, future games included, so it must never
// stand in for it.

function seed(
  db: ReturnType<typeof openDb>,
  rows: Array<{
    matchId: string;
    createdAt: number;
    puuid: string;
    championId: number;
    championGames?: number;
  }>,
): void {
  const insertMatch = db.prepare(
    `INSERT OR IGNORE INTO matches (match_id, platform, patch, queue_id, duration, created_at,
      avg_rank_score, rank_known_count)
     VALUES (?, 'euw1', '16.21', 420, 1800, ?, 6.5, 1)`,
  );
  const insertParticipant = db.prepare(
    `INSERT INTO participants (
      match_id, puuid, team_id, champion_id, role, win, rank_score, champion_games,
      keystone, primary_style, sub_style, perks_json, items_json, kills, deaths, assists
    ) VALUES (?, ?, 100, ?, 'SUPPORT', 1, NULL, ?, 8000, 8000, 8000, '{}', '[]', 0, 0, 0)`,
  );
  for (const row of rows) {
    insertMatch.run(row.matchId, row.createdAt);
    insertParticipant.run(row.matchId, row.puuid, row.championId, row.championGames ?? 0);
  }
}

function load(db: ReturnType<typeof openDb>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of loadMatchTimeExperience(db)) {
    out[`${row.match_id}:${row.puuid}`] = row.games_before;
  }
  return out;
}

describe('loadMatchTimeExperience (D-169 item 2)', () => {
  it('counts the earlier stored games of the same player on the same champion', () => {
    const db = openDb(':memory:');
    migrate(db);
    seed(db, [
      { matchId: 'M1', createdAt: 100, puuid: 'a', championId: 412 },
      { matchId: 'M2', createdAt: 200, puuid: 'a', championId: 412 },
      { matchId: 'M3', createdAt: 300, puuid: 'a', championId: 412 },
      // Same player, other champion: its own count.
      { matchId: 'M4', createdAt: 250, puuid: 'a', championId: 267 },
      // Other player on the same champion: not mixed in.
      { matchId: 'M5', createdAt: 400, puuid: 'b', championId: 412 },
    ]);

    expect(load(db)).toEqual({
      'M1:a': 0,
      'M2:a': 1,
      'M3:a': 2,
      'M4:a': 0,
      'M5:b': 0,
    });
    db.close();
  });

  it('ignores the future-inclusive champion_games column', () => {
    const db = openDb(':memory:');
    migrate(db);
    seed(db, [
      { matchId: 'M1', createdAt: 100, puuid: 'a', championId: 412, championGames: 57 },
      { matchId: 'M2', createdAt: 200, puuid: 'a', championId: 412, championGames: 57 },
    ]);
    expect(load(db)).toEqual({ 'M1:a': 0, 'M2:a': 1 });
    db.close();
  });

  it('orders games created at the same time by match id, deterministically', () => {
    const db = openDb(':memory:');
    migrate(db);
    seed(db, [
      { matchId: 'M2', createdAt: 100, puuid: 'a', championId: 412 },
      { matchId: 'M1', createdAt: 100, puuid: 'a', championId: 412 },
    ]);
    expect(load(db)).toEqual({ 'M1:a': 0, 'M2:a': 1 });
    db.close();
  });

  it('returns nothing for an empty database', () => {
    const db = openDb(':memory:');
    migrate(db);
    expect([...loadMatchTimeExperience(db)]).toEqual([]);
    db.close();
  });
});
