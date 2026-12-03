import { describe, expect, it, vi } from 'vitest';

import { RiotAuthError, type Platform, type RiotClient, type RiotMatchDto } from './riot';
import { openDb, migrate } from './db';
import { makeMatch, PLATFORM } from './matches.test-helpers';
import { planMatchPairs, rekeyPuuids, type StoredParticipantRef } from './rekey';

const ROLE_BY_TEAM_POSITION: Record<string, string> = {
  TOP: 'TOP',
  JUNGLE: 'JUNGLE',
  MIDDLE: 'MID',
  BOTTOM: 'ADC',
  UTILITY: 'SUPPORT',
};

function storedRowsFor(match: RiotMatchDto, oldPuuids: string[]): StoredParticipantRef[] {
  return match.info.participants.map((p, i) => ({
    puuid: oldPuuids[i] ?? `old-${i}`,
    team_id: p.teamId,
    champion_id: p.championId,
    kills: p.kills,
    deaths: p.deaths,
    assists: p.assists,
  }));
}

function insertStoredMatch(
  db: ReturnType<typeof openDb>,
  matchId: string,
  stored: StoredParticipantRef[],
  roles: string[],
): void {
  db.prepare(
    `INSERT INTO matches (match_id, platform, patch, queue_id, duration, created_at, avg_rank_score)
     VALUES (?, ?, '16.22', 420, 1800, 1760000000000, 5.0)`,
  ).run(matchId, PLATFORM);
  const insert = db.prepare(
    `INSERT INTO participants (
       match_id, puuid, team_id, champion_id, role, win, rank_score,
       keystone, primary_style, sub_style, perks_json, items_json,
       kills, deaths, assists
     ) VALUES (?, ?, ?, ?, ?, 1, 5.0, 1, 2, 3, '{}', '[]', ?, ?, ?)`,
  );
  stored.forEach((row, i) => {
    insert.run(
      matchId,
      row.puuid,
      row.team_id,
      row.champion_id,
      roles[i] ?? 'MID',
      row.kills,
      row.deaths,
      row.assists,
    );
  });
}

function rolesFor(match: RiotMatchDto): string[] {
  return match.info.participants.map((p) => ROLE_BY_TEAM_POSITION[p.teamPosition] ?? 'MID');
}

function seedCursor(db: ReturnType<typeof openDb>, puuid: string): void {
  db.prepare('INSERT INTO ingest_state (key, value) VALUES (?, ?)').run(
    `match-ingest:${PLATFORM}:${puuid}`,
    '{"status":"done"}',
  );
}

function mockClient(matches: Record<string, RiotMatchDto>) {
  return {
    getMatch: vi.fn(async (_platform: Platform, matchId: string) => {
      const match = matches[matchId];
      if (!match) throw new Error(`no match ${matchId}`);
      return match;
    }),
  } as unknown as RiotClient;
}

function seedPlayer(db: ReturnType<typeof openDb>, puuid: string): void {
  db.prepare(
    `INSERT INTO players (puuid, platform, tier, division, lp, rank_score, updated_at)
     VALUES (?, 'euw1', 'DIAMOND', 'II', 50, 5.0, 0)`,
  ).run(puuid);
}

function playerPuuids(db: ReturnType<typeof openDb>): string[] {
  return (
    db.prepare('SELECT puuid FROM players ORDER BY puuid').all() as Array<{ puuid: string }>
  ).map((r) => r.puuid);
}

function cursorKeys(db: ReturnType<typeof openDb>): string[] {
  return (
    db
      .prepare("SELECT key FROM ingest_state WHERE key LIKE 'match-ingest:%' ORDER BY key")
      .all() as Array<{ key: string }>
  ).map((r) => r.key);
}

function first<T>(items: readonly T[]): T {
  const item = items[0];
  if (item === undefined) throw new Error('expected a non-empty array');
  return item;
}

function newPuuidsFor(match: RiotMatchDto, prefix: string): string[] {
  return match.info.participants.map((_, i) => `${prefix}-${i}`);
}

describe('planMatchPairs', () => {
  it('returns null when participant counts differ', () => {
    const match = makeMatch('M1');
    const stored = storedRowsFor(match, []).slice(0, 9);
    expect(planMatchPairs(stored, match.info.participants)).toBeNull();
  });

  it('returns null on duplicate fingerprints', () => {
    const match = makeMatch('M1');
    const stored = storedRowsFor(match, []);
    stored[1] = { ...first(stored) };
    expect(planMatchPairs(stored, match.info.participants)).toBeNull();
  });
});

describe('rekeyPuuids', () => {
  it('rewrites participants, players and cursors to the new puuids', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match = makeMatch('EUW1_1');
    const newIds = newPuuidsFor(match, 'new');
    const fresh = makeMatch('EUW1_1', {
      participants: match.info.participants.map((_, i) => ({ puuid: newIds[i] })),
    });
    const stored = storedRowsFor(match, []);
    insertStoredMatch(db, 'EUW1_1', stored, rolesFor(match));
    for (const row of stored) {
      db.prepare(
        `INSERT INTO players (puuid, platform, tier, division, lp, rank_score, updated_at)
         VALUES (?, 'euw1', 'DIAMOND', 'II', 50, 5.0, 0)`,
      ).run(row.puuid);
      seedCursor(db, row.puuid);
    }
    // A stale discovered player that never appears in any match.
    db.prepare(
      `INSERT INTO players (puuid, platform, tier, division, lp, rank_score, updated_at)
       VALUES ('stale-player', 'euw1', 'GOLD', 'IV', 0, 3.0, 0)`,
    ).run();
    seedCursor(db, 'stale-player');

    const stats = await rekeyPuuids(db, mockClient({ EUW1_1: fresh }), { log: () => undefined });

    expect(stats.matchesScanned).toBe(1);
    expect(stats.matchesFailed).toBe(0);
    const participantPuuids = (
      db.prepare('SELECT puuid FROM participants').all() as Array<{ puuid: string }>
    ).map((r) => r.puuid);
    expect(new Set(participantPuuids)).toEqual(new Set(newIds));
    const playerPuuids = new Set(
      (db.prepare('SELECT puuid FROM players').all() as Array<{ puuid: string }>).map(
        (r) => r.puuid,
      ),
    );
    expect(playerPuuids).toEqual(new Set(newIds));
    const cursorKeys = (
      db.prepare("SELECT key FROM ingest_state WHERE key LIKE 'match-ingest:%'").all() as Array<{
        key: string;
      }>
    ).map((r) => r.key);
    expect(cursorKeys.sort()).toEqual(newIds.map((p) => `match-ingest:${PLATFORM}:${p}`).sort());
    db.close();
  });

  it('merges players rows when the new puuid already exists', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match = makeMatch('EUW1_1');
    const newIds = newPuuidsFor(match, 'new');
    const fresh = makeMatch('EUW1_1', {
      participants: match.info.participants.map((_, i) => ({ puuid: newIds[i] })),
    });
    const stored = storedRowsFor(match, []);
    insertStoredMatch(db, 'EUW1_1', stored, rolesFor(match));
    for (const row of stored) {
      db.prepare(
        `INSERT INTO players (puuid, platform, tier, division, lp, rank_score, updated_at)
         VALUES (?, 'euw1', 'DIAMOND', 'II', 50, 5.0, 0)`,
      ).run(row.puuid);
    }
    db.prepare(
      `INSERT INTO players (puuid, platform, tier, division, lp, rank_score, updated_at)
       VALUES (?, 'euw1', 'MASTER', 'I', 400, 9.0, 0)`,
    ).run(first(newIds));

    const stats = await rekeyPuuids(db, mockClient({ EUW1_1: fresh }), { log: () => undefined });

    expect(stats.playersMerged).toBe(1);
    expect(stats.playersRenamed).toBe(9);
    const remaining = db
      .prepare('SELECT puuid FROM players WHERE puuid = ?')
      .all(first(stored).puuid) as unknown[];
    expect(remaining).toHaveLength(0);
    db.close();
  });

  it('dry run reports the mapping without writing', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match = makeMatch('EUW1_1');
    const newIds = newPuuidsFor(match, 'new');
    const fresh = makeMatch('EUW1_1', {
      participants: match.info.participants.map((_, i) => ({ puuid: newIds[i] })),
    });
    const stored = storedRowsFor(match, []);
    insertStoredMatch(db, 'EUW1_1', stored, rolesFor(match));

    const stats = await rekeyPuuids(db, mockClient({ EUW1_1: fresh }), {
      dryRun: true,
      log: () => undefined,
    });

    expect(stats.participantsRekeyed).toBe(0);
    const puuid = (db.prepare('SELECT puuid FROM participants LIMIT 1').get() as { puuid: string })
      .puuid;
    expect(puuid).toBe(first(stored).puuid);
    db.close();
  });

  it('keeps unmatched matches untouched and still applies the rest', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match = makeMatch('EUW1_1');
    const stored = storedRowsFor(match, []);
    insertStoredMatch(db, 'EUW1_1', stored, rolesFor(match));

    const stats = await rekeyPuuids(db, mockClient({}), { log: () => undefined });

    expect(stats.matchesScanned).toBe(0);
    expect(stats.matchesFailed).toBe(1);
    expect(stats.participantsRekeyed).toBe(0);
    const count = db.prepare('SELECT COUNT(*) AS c FROM participants').get() as { c: number };
    expect(count.c).toBe(10);
    db.close();
  });

  it('keeps players and cursors when match fetches fail', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match = makeMatch('EUW1_1');
    const stored = storedRowsFor(match, []);
    insertStoredMatch(db, 'EUW1_1', stored, rolesFor(match));
    for (const row of stored) {
      seedPlayer(db, row.puuid);
      seedCursor(db, row.puuid);
    }
    const playersBefore = playerPuuids(db);
    const cursorsBefore = cursorKeys(db);

    const stats = await rekeyPuuids(db, mockClient({}), { log: () => undefined });

    expect(stats.matchesFailed).toBe(1);
    expect(stats.matchesFetchFailed).toBe(1);
    expect(stats.playersDeleted).toBe(0);
    expect(stats.cursorsDeleted).toBe(0);
    expect(playerPuuids(db)).toEqual(playersBefore);
    expect(cursorKeys(db)).toEqual(cursorsBefore);
    db.close();
  });

  it('keeps unscanned players and cursors with --limit', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match1 = makeMatch('EUW1_1');
    const newIds = newPuuidsFor(match1, 'new');
    const fresh1 = makeMatch('EUW1_1', {
      participants: match1.info.participants.map((_, i) => ({ puuid: newIds[i] })),
    });
    const stored1 = storedRowsFor(match1, []);
    insertStoredMatch(db, 'EUW1_1', stored1, rolesFor(match1));
    const match2 = makeMatch('EUW1_2');
    const stored2 = storedRowsFor(
      match2,
      match2.info.participants.map((_, i) => `second-${i}`),
    );
    insertStoredMatch(db, 'EUW1_2', stored2, rolesFor(match2));
    for (const row of [...stored1, ...stored2]) {
      seedPlayer(db, row.puuid);
      seedCursor(db, row.puuid);
    }

    const stats = await rekeyPuuids(db, mockClient({ EUW1_1: fresh1 }), {
      limit: 1,
      log: () => undefined,
    });

    expect(stats.matchesScanned).toBe(1);
    expect(stats.playersRenamed).toBe(10);
    expect(stats.playersDeleted).toBe(0);
    expect(stats.cursorsDeleted).toBe(0);
    const players = new Set(playerPuuids(db));
    const cursors = new Set(cursorKeys(db));
    for (const row of stored2) {
      expect(players.has(row.puuid)).toBe(true);
      expect(cursors.has(`match-ingest:${PLATFORM}:${row.puuid}`)).toBe(true);
    }
    for (const id of newIds) expect(players.has(id)).toBe(true);
    db.close();
  });

  it('aborts on RiotAuthError without writing', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match = makeMatch('EUW1_1');
    const stored = storedRowsFor(match, []);
    insertStoredMatch(db, 'EUW1_1', stored, rolesFor(match));
    for (const row of stored) {
      seedPlayer(db, row.puuid);
      seedCursor(db, row.puuid);
    }
    const playersBefore = playerPuuids(db);
    const cursorsBefore = cursorKeys(db);
    const client = {
      getMatch: vi.fn(async () => {
        throw new RiotAuthError('Riot API key rejected', 401, 'https://example.invalid/match');
      }),
    } as unknown as RiotClient;

    await expect(rekeyPuuids(db, client, { log: () => undefined })).rejects.toBeInstanceOf(
      RiotAuthError,
    );
    expect(playerPuuids(db)).toEqual(playersBefore);
    expect(cursorKeys(db)).toEqual(cursorsBefore);
    db.close();
  });

  it('remaps match_participant_ids, participant_starters and participant_challenges', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match = makeMatch('EUW1_1');
    const newIds = newPuuidsFor(match, 'new');
    const fresh = makeMatch('EUW1_1', {
      participants: match.info.participants.map((_, i) => ({ puuid: newIds[i] })),
    });
    const stored = storedRowsFor(match, []);
    insertStoredMatch(db, 'EUW1_1', stored, rolesFor(match));
    const oldPuuid = first(stored).puuid;
    db.prepare(
      'INSERT INTO match_participant_ids (match_id, participant_id, puuid) VALUES (?, 1, ?)',
    ).run('EUW1_1', oldPuuid);
    db.prepare(
      `INSERT INTO participant_starters (match_id, participant_id, puuid, bundle_json)
       VALUES (?, 1, ?, '["1055:1"]')`,
    ).run('EUW1_1', oldPuuid);
    db.prepare(
      `INSERT INTO participant_challenges (match_id, puuid, participant_id, challenges_json)
       VALUES (?, ?, 1, '{}')`,
    ).run('EUW1_1', oldPuuid);

    await rekeyPuuids(db, mockClient({ EUW1_1: fresh }), { log: () => undefined });

    for (const table of [
      'match_participant_ids',
      'participant_starters',
      'participant_challenges',
    ]) {
      const row = db.prepare(`SELECT puuid FROM ${table} WHERE match_id = ?`).get('EUW1_1') as {
        puuid: string;
      };
      expect(row.puuid, table).toBe(first(newIds));
    }
    db.close();
  });

  it('is idempotent: a second run maps puuids onto themselves', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match = makeMatch('EUW1_1');
    const newIds = newPuuidsFor(match, 'new');
    const fresh = makeMatch('EUW1_1', {
      participants: match.info.participants.map((_, i) => ({ puuid: newIds[i] })),
    });
    const stored = storedRowsFor(match, []);
    insertStoredMatch(db, 'EUW1_1', stored, rolesFor(match));
    const client = mockClient({ EUW1_1: fresh });

    await rekeyPuuids(db, client, { log: () => undefined });
    const second = await rekeyPuuids(db, client, { log: () => undefined });

    expect(second.participantsRekeyed).toBe(0);
    const puuids = new Set(
      (db.prepare('SELECT puuid FROM participants').all() as Array<{ puuid: string }>).map(
        (r) => r.puuid,
      ),
    );
    expect(puuids).toEqual(new Set(newIds));
    db.close();
  });

  // T-111 / D-060+D-071: profile tables need no rekey. profile_games and
  // profile_mastery carry no puuid (keyed by profile_id), and profiles.puuid
  // is re-resolved from the configured Riot ID on every profile-sync run —
  // so a restored state DB is repaired by the normal pipeline, not by rekey.
  it('leaves profile tables untouched (they hold no match puuids)', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const match = makeMatch('EUW1_1');
    const newIds = newPuuidsFor(match, 'new');
    const fresh = makeMatch('EUW1_1', {
      participants: match.info.participants.map((_, i) => ({ puuid: newIds[i] })),
    });
    const stored = storedRowsFor(match, []);
    insertStoredMatch(db, 'EUW1_1', stored, rolesFor(match));

    db.prepare(
      `INSERT INTO profiles (id, puuid, game_name, tag_line, platform, region, synced_at)
       VALUES ('test-profile', 'profile-puuid-OLD', 'Test', 'TAG', 'EUW1', 'europe', 0)`,
    ).run();
    db.prepare(
      `INSERT INTO profile_games (
         profile_id, match_id, created_at, champion_id, role, win,
         enemy_champions_json, items_json, summoner1_id, summoner2_id
       ) VALUES ('test-profile', 'EUW1_999', 1760000000000, 1, 'SUPPORT', 1,
                 '[]', '[]', 4, 7)`,
    ).run();
    db.prepare(
      `INSERT INTO profile_mastery (profile_id, champion_id, mastery_points, mastery_level, updated_at)
       VALUES ('test-profile', 1, 100, 3, 0)`,
    ).run();

    await rekeyPuuids(db, mockClient({ EUW1_1: fresh }), { log: () => undefined });

    const profile = db.prepare('SELECT puuid FROM profiles WHERE id = ?').get('test-profile') as {
      puuid: string;
    };
    expect(profile.puuid).toBe('profile-puuid-OLD'); // self-heals via profile-sync
    expect((db.prepare('SELECT COUNT(*) AS n FROM profile_games').get() as { n: number }).n).toBe(
      1,
    );
    expect((db.prepare('SELECT COUNT(*) AS n FROM profile_mastery').get() as { n: number }).n).toBe(
      1,
    );
    db.close();
  });
});
