import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { openDb, migrate } from './db';
import { HASH_SALT, matchHash } from './match-hash';
import { seedPatches } from './patches.test-helpers';
import type { RiotClient, RiotMatchTimeline } from './riot';
import { runTimelinePipeline } from './timeline';

// D-169 item 3: pending timelines are not taken newest first. The current
// patch comes first, and inside a patch the order is a stable hash of the
// match id, so the sample is not biased toward the latest matches of the day.

const timeline = {
  info: {
    gameId: 1,
    participants: [
      { participantId: 1, puuid: 'puuid-a' },
      { participantId: 2, puuid: 'puuid-b' },
    ],
    frames: [
      {
        timestamp: 0,
        events: [],
        participantFrames: {
          '1': { participantId: 1, currentGold: 500 },
          '2': { participantId: 2, currentGold: 500 },
        },
      },
    ],
  },
} as unknown as RiotMatchTimeline;

function seed(
  db: ReturnType<typeof openDb>,
  matches: Array<{ id: string; patch: string; createdAt: number }>,
): void {
  seedPatches(db, ['16.20', '16.21']);
  const insertMatch = db.prepare(
    `INSERT INTO matches (match_id, platform, patch, queue_id, duration, created_at,
      avg_rank_score, rank_known_count, fetched_timeline)
     VALUES (?, 'euw1', ?, 420, 1800, ?, 6.5, 2, 0)`,
  );
  const insertParticipant = db.prepare(
    `INSERT INTO participants (
      match_id, puuid, team_id, champion_id, role, win, rank_score,
      champion_games, mastery_points, is_expert, keystone, primary_style,
      sub_style, perks_json, items_json, kills, deaths, assists
    ) VALUES (?, ?, ?, ?, 'SUPPORT', ?, 6.5, 100, NULL, NULL, 8439, 8400, 8300, '{}', '[]', 0, 0, 0)`,
  );
  for (const match of matches) {
    insertMatch.run(match.id, match.patch, match.createdAt);
    insertParticipant.run(match.id, 'puuid-a', 100, 412, 1);
    insertParticipant.run(match.id, 'puuid-b', 200, 266, 0);
  }
}

async function fetchedIds(
  matches: Array<{ id: string; patch: string; createdAt: number }>,
  limit: number,
): Promise<string[]> {
  const dir = mkdtempSync(join(tmpdir(), 'draftorb-timeline-order-'));
  const db = openDb(join(dir, 'test.sqlite'));
  try {
    migrate(db);
    seed(db, matches);
    const getMatchTimeline = vi.fn(async () => timeline);
    await runTimelinePipeline({
      db,
      limit,
      client: { getMatchTimeline } as unknown as RiotClient,
    });
    return getMatchTimeline.mock.calls.map((call) => (call as unknown as string[])[1] as string);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const hashOf = (id: string) => matchHash(HASH_SALT.timeline, id);

describe('timeline selection order (D-169 item 3)', () => {
  const samePatch = Array.from({ length: 12 }, (_, index) => ({
    id: `EUW1_${7_100_000_000 + index * 101}`,
    patch: '16.21',
    // Older ids are older games: newest first would pick the last ids.
    createdAt: 1_760_000_000_000 + index * 60_000,
  }));

  it('takes the current patch before older ones', async () => {
    const matches = [
      { id: 'EUW1_1', patch: '16.20', createdAt: 9_000 },
      { id: 'EUW1_2', patch: '16.20', createdAt: 9_001 },
      { id: 'EUW1_3', patch: '16.21', createdAt: 1 },
    ];
    expect((await fetchedIds(matches, 1))[0]).toBe('EUW1_3');
  });

  it('inside a patch follows the match-id hash, not the age of the match', async () => {
    const expected = [...samePatch]
      .sort((a, b) => hashOf(a.id) - hashOf(b.id))
      .slice(0, 4)
      .map((match) => match.id);
    const newestFour = [...samePatch]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 4)
      .map((match) => match.id);
    // Guard: the fixture must tell the two orders apart.
    expect(new Set(expected)).not.toEqual(new Set(newestFour));

    expect(await fetchedIds(samePatch, 4)).toEqual(expected);
  });

  it('gives the same selection whatever the creation times', async () => {
    const reversed = samePatch.map((match, index) => ({
      ...match,
      createdAt: 1_760_000_000_000 - index * 60_000,
    }));
    expect(await fetchedIds(reversed, 5)).toEqual(await fetchedIds(samePatch, 5));
  });
});
