import { describe, expect, it } from 'vitest';
import { openDb } from '../db';
import { migrate } from '../db/migrate';
import { seedPatches } from '../patches.test-helpers';
import { SEALED_HOLDOUT_FROM_MS, isSealedHoldout } from '../sealed-holdout';
import { loadPatchIndex, loadPersistenceRows } from './persistence-load';

function seedMatchWithParticipant(
  db: ReturnType<typeof openDb>,
  matchId: string,
  createdAt: number,
  patch = '16.21',
): void {
  db.prepare(
    `INSERT INTO matches (match_id, platform, patch, queue_id, duration, created_at,
      avg_rank_score, rank_known_count)
     VALUES (?, 'euw1', ?, 420, 1800, ?, 6.5, 4)`,
  ).run(matchId, patch, createdAt);
  db.prepare(
    `INSERT INTO participants (
      match_id, puuid, team_id, champion_id, role, win, rank_score, champion_games,
      keystone, primary_style, sub_style, perks_json, items_json, kills, deaths, assists
    ) VALUES (?, 'p', 100, 412, 'SUPPORT', 1, NULL, 0, 8000, 8000, 8000, '{}', '[]', 0, 0, 0)`,
  ).run(matchId);
}

/** First match ids (by scan) that are, and are not, in the sealed holdout. */
function pickIds(createdAt: number): { sealed: string; open: string } {
  let sealed: string | undefined;
  let open: string | undefined;
  for (let i = 0; sealed === undefined || open === undefined; i += 1) {
    const id = `EUW1_${7_300_000_000 + i}`;
    if (isSealedHoldout(id, createdAt)) sealed ??= id;
    else open ??= id;
  }
  return { sealed, open };
}

describe('loadPersistenceRows (D-161 item 2: sealed matches never train or tune)', () => {
  it('streams participants and leaves out sealed holdout matches', () => {
    const db = openDb(':memory:');
    migrate(db);
    seedPatches(db, ['16.20', '16.21']);
    const after = SEALED_HOLDOUT_FROM_MS + 60_000;
    const { sealed, open } = pickIds(after);
    seedMatchWithParticipant(db, sealed, after);
    seedMatchWithParticipant(db, open, after);
    // Before the adoption date nothing is sealed, whatever the hash says.
    seedMatchWithParticipant(db, `${sealed}_OLD`, SEALED_HOLDOUT_FROM_MS - 1);

    const rows = [...loadPersistenceRows(db)];

    expect(rows.map((row) => row.matchId).sort()).toEqual([open, `${sealed}_OLD`].sort());
    expect(rows[0]).toMatchObject({
      patch: '16.21',
      championId: 412,
      role: 'SUPPORT',
      win: 1,
      matchRankScore: 6.5,
      rankKnownCount: 4,
    });
    db.close();
  });

  it('returns nothing for an empty database', () => {
    const db = openDb(':memory:');
    migrate(db);
    expect([...loadPersistenceRows(db)]).toEqual([]);
    db.close();
  });
});

describe('loadPatchIndex', () => {
  it('maps patch labels to their patch_index', () => {
    const db = openDb(':memory:');
    migrate(db);
    seedPatches(db, ['16.20', '16.21', '16.22']);
    const index = loadPatchIndex(db);
    expect([...index.keys()]).toEqual(['16.20', '16.21', '16.22']);
    expect((index.get('16.22') ?? 0) - (index.get('16.20') ?? 0)).toBe(2);
    db.close();
  });
});
