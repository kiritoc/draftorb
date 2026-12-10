import { describe, expect, it, vi } from 'vitest';

import { openDb, migrate } from './db';
import { makeMatch, PLATFORM } from './matches.test-helpers';
import { prepareMatchPersist, type StoredMatchRow } from './matches-persist';
import type { ParticipantRow } from './participants';
import { RiotApiError, type RiotClient, type RiotMatchDto } from './riot';
import { runSummonerBackfill } from './summoners-backfill';

function seedMatch(db: ReturnType<typeof openDb>, match: RiotMatchDto, createdAt: number): void {
  const matchId = match.metadata.matchId;
  const row: StoredMatchRow = {
    match_id: matchId,
    platform: PLATFORM,
    patch: '16.21',
    queue_id: 420,
    duration: 1800,
    created_at: createdAt,
    avg_rank_score: 0,
    rank_known_count: 0,
    collection_source: null,
  };
  const stmts = prepareMatchPersist(db);
  db.transaction(() => {
    stmts.insertMatch.run(row);
    for (const p of match.info.participants) {
      const participant: ParticipantRow = {
        match_id: matchId,
        puuid: p.puuid,
        team_id: p.teamId,
        champion_id: p.championId,
        role: 'SUPPORT',
        win: p.win ? 1 : 0,
        rank_score: null,
        champion_games: 0,
        mastery_points: null,
        is_expert: null,
        keystone: 1,
        primary_style: 1,
        sub_style: 1,
        perks_json: '{}',
        items_json: '[]',
        kills: p.kills,
        deaths: p.deaths,
        assists: p.assists,
        summoner1_id: null,
        summoner2_id: null,
      };
      stmts.insertParticipant.run(participant);
    }
  })();
}

function missingSpells(db: ReturnType<typeof openDb>, matchId: string): number {
  return (
    db
      .prepare('SELECT COUNT(*) AS n FROM participants WHERE match_id = ? AND summoner1_id IS NULL')
      .get(matchId) as { n: number }
  ).n;
}

describe('runSummonerBackfill (B-126)', () => {
  it('skips a permanently missing match and updates the next one', async () => {
    const db = openDb(':memory:');
    migrate(db);
    const gone = makeMatch('EUW1_GONE');
    const ok = makeMatch('EUW1_OK', {
      participants: makeMatch('EUW1_OK').info.participants.map(() => ({
        summoner1Id: 4,
        summoner2Id: 7,
      })),
    });
    seedMatch(db, gone, 2);
    seedMatch(db, ok, 1);
    const client = {
      getMatch: vi.fn(async (_platform: string, matchId: string) => {
        if (matchId === 'EUW1_GONE') throw new RiotApiError('not found', 404, 'https://x');
        return ok;
      }),
    } as unknown as RiotClient;

    const result = await runSummonerBackfill({ db, client });

    expect(result.skipped).toBe(1);
    expect(missingSpells(db, 'EUW1_OK')).toBe(0);
    expect(missingSpells(db, 'EUW1_GONE')).toBe(10);
    db.close();
  });

  it('rethrows an unknown error', async () => {
    const db = openDb(':memory:');
    migrate(db);
    seedMatch(db, makeMatch('EUW1_A'), 1);
    const client = {
      getMatch: vi.fn(async () => {
        throw new TypeError('terminated');
      }),
    } as unknown as RiotClient;
    await expect(runSummonerBackfill({ db, client })).rejects.toThrow('terminated');
    db.close();
  });
});
