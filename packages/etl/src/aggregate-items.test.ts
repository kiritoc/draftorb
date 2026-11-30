import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG } from '@draftorb/engine';

import { openDb, migrate } from './db';
import { seedPatches } from './patches.test-helpers';
import { aggregateItemBuilds, type ItemBuildRow } from './aggregate-items';
import type { ItemClassEntry } from './item-classes';

const PATCH = '16.21';
// Existing aggregation tests use one player per context; keep the D-102
// distinct-player gate off here (the D-102 tests below set it explicitly).
const AGG_CONFIG = { ...DEFAULT_CONFIG, evidenceMinDistinctPlayers: 1 };

// Test classes: 9001/9002 completed, 3865 quest_line starter, 9003 component,
// 3078 completed, 5001 quest_reward, 5002 jungle_path, 2003/3340 consumable,
// 1001 boots.
const TEST_CLASSES = new Map<number, ItemClassEntry>([
  [9001, { cls: 'completed' }],
  [9002, { cls: 'completed' }],
  [3078, { cls: 'completed' }],
  [3865, { cls: 'quest_line', laneFamily: 'support' }],
  [5001, { cls: 'quest_reward', laneFamily: 'support' }],
  [5002, { cls: 'jungle_path', laneFamily: 'jungle' }],
  [9003, { cls: 'component' }],
  [2003, { cls: 'consumable' }],
  [3340, { cls: 'consumable' }],
  [2055, { cls: 'consumable' }],
  [1001, { cls: 'boots' }],
]);

interface ParticipantSpec {
  puuid: string;
  teamId: number;
  championId: number;
  role: string;
  win: number;
  championGames?: number;
  masteryPoints?: number | null;
  kills?: number;
  deaths?: number;
  assists?: number;
  itemsJson?: string;
}

const ALLY_CHAMPS = [
  { championId: 412, role: 'SUPPORT' },
  { championId: 21, role: 'ADC' },
  { championId: 14, role: 'TOP' },
  { championId: 64, role: 'JUNGLE' },
  { championId: 157, role: 'MID' },
];
const ENEMY_CHAMPS = [
  { championId: 266, role: 'SUPPORT' },
  { championId: 22, role: 'ADC' },
  { championId: 80, role: 'TOP' },
  { championId: 59, role: 'JUNGLE' },
  { championId: 12, role: 'MID' },
];

function baseParticipants(me: Partial<ParticipantSpec> = {}): ParticipantSpec[] {
  return [
    {
      puuid: 'p-me',
      teamId: 100,
      championId: 412,
      role: 'SUPPORT',
      win: 1,
      kills: 0,
      deaths: 1,
      assists: 10,
      itemsJson: '[9001]',
      ...me,
    },
    ...ALLY_CHAMPS.slice(1).map((c, i) => ({
      puuid: `p-ally-${i}`,
      teamId: 100,
      championId: c.championId,
      role: c.role,
      win: 1,
      kills: 2,
      deaths: 2,
      assists: 2,
      itemsJson: '[]',
    })),
    ...ENEMY_CHAMPS.map((c, i) => ({
      puuid: `p-enemy-${i}`,
      teamId: 200,
      championId: c.championId,
      role: c.role,
      win: 0,
      kills: 5,
      deaths: 1,
      assists: 5,
      itemsJson: '[3078]',
    })),
  ];
}

interface EventSpec {
  puuid?: string;
  ts: number;
  itemId: number;
  eventType?: 'purchase' | 'undo' | 'sold' | 'destroyed';
  beforeId?: number | null;
  afterId?: number | null;
  teamGoldDiff?: number;
  killsDiff?: number;
}

function seedGame(
  db: ReturnType<typeof openDb>,
  matchId: string,
  {
    patch = PATCH,
    participants = baseParticipants(),
    events = [],
    kills = [],
    createdAt = 1,
  }: {
    patch?: string;
    participants?: ParticipantSpec[];
    events?: EventSpec[];
    kills?: Array<{
      tMs: number;
      killerPid?: number | null;
      victimPid: number;
      assistMask?: number;
    }>;
    createdAt?: number;
  } = {},
): void {
  seedPatches(db, [patch]);
  db.prepare(
    `INSERT INTO matches (
      match_id, platform, patch, queue_id, duration, created_at, avg_rank_score, rank_known_count
    ) VALUES (?, 'euw1', ?, 420, 1800, ?, 6.5, 2)`,
  ).run(matchId, patch, createdAt);
  const insertParticipant = db.prepare(
    `INSERT INTO participants (
      match_id, puuid, team_id, champion_id, role, win, rank_score,
      champion_games, mastery_points, is_expert, keystone, primary_style,
      sub_style, perks_json, items_json, kills, deaths, assists
    ) VALUES (?, ?, ?, ?, ?, ?, 6.5, ?, ?, NULL, 8439, 8400, 8300, '{}', ?, ?, ?, ?)`,
  );
  const insertPid = db.prepare(
    'INSERT OR REPLACE INTO match_participant_ids (match_id, participant_id, puuid) VALUES (?, ?, ?)',
  );
  participants.forEach((p, i) => {
    insertParticipant.run(
      matchId,
      p.puuid,
      p.teamId,
      p.championId,
      p.role,
      p.win,
      p.championGames ?? 100,
      p.masteryPoints ?? null,
      p.itemsJson ?? '[]',
      p.kills ?? 0,
      p.deaths ?? 0,
      p.assists ?? 0,
    );
    insertPid.run(matchId, i + 1, p.puuid);
  });
  const insertEvent = db.prepare(
    `INSERT INTO item_events (
      match_id, participant_id, puuid, ts_ms, seq, event_type, item_id,
      before_id, after_id, team_gold_diff, kills_diff
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const pidOf = new Map(participants.map((p, i) => [p.puuid, i + 1]));
  events.forEach((e, i) => {
    const puuid = e.puuid ?? 'p-me';
    insertEvent.run(
      matchId,
      pidOf.get(puuid) ?? 1,
      puuid,
      e.ts,
      i,
      e.eventType ?? 'purchase',
      e.itemId,
      e.beforeId ?? null,
      e.afterId ?? null,
      e.teamGoldDiff ?? 0,
      e.killsDiff ?? 0,
    );
  });
  const insertKill = db.prepare(
    `INSERT INTO kill_events (match_id, seq, t_ms, killer_pid, victim_pid, assist_mask)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  kills.forEach((k, i) => {
    insertKill.run(matchId, i, k.tMs, k.killerPid ?? null, k.victimPid, k.assistMask ?? 0);
  });
}

function writeTagsFile(dir: string): string {
  const tag = (championId: number, damageType: string) => ({
    championId,
    damageType,
    archetype: 'test',
    hardEngage: false,
    peel: false,
    poke: false,
    waveclear: false,
    scaling: { early: false, mid: true, late: true },
    range: 'RANGED',
    ccCount: 0,
  });
  const map: Record<string, unknown> = {};
  for (const c of ENEMY_CHAMPS) map[String(c.championId)] = tag(c.championId, 'AD');
  for (const c of ALLY_CHAMPS) map[String(c.championId)] = tag(c.championId, 'NONE');
  const path = join(dir, 'champion-tags.json');
  writeFileSync(path, JSON.stringify(map));
  return path;
}

const mockFetch =
  (items: Record<string, unknown> = {}): typeof fetch =>
  async (input: unknown) => {
    const url = String(input);
    const json = (body: unknown) =>
      Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    if (url.endsWith('/api/versions.json')) {
      return json(['16.21.1', '16.20.1']);
    }
    if (url.includes('/data/en_US/item.json')) {
      return json({ data: items });
    }
    return new Response('not found', { status: 404 });
  };

const findRow = (
  rows: ItemBuildRow[],
  pred: (r: ItemBuildRow) => boolean,
): ItemBuildRow | undefined => rows.find(pred);

describe('aggregateItemBuilds', () => {
  it('writes item_build rows with D-022 context fields and path rows', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 10_000, itemId: 3865 }, // quest_line starter -> slot 0
          { ts: 400_000, itemId: 9001 }, // completed k=1 < 840s -> lane
          { ts: 900_000, itemId: 9001, teamGoldDiff: 3000 }, // k=2 mid
          { ts: 1_200_000, itemId: 9002 },
          { ts: 1_300_000, itemId: 5001 }, // quest_reward -> path row
        ],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      // 4 item rows + 1 path row.
      expect(rows.length).toBe(5);

      const starter = findRow(rows, (r) => r.slotIdx === 0);
      expect(starter).toMatchObject({
        championId: 412,
        myRole: 'SUPPORT',
        itemId: 3865,
        timeBucket: '0-5',
        decisionKind: 'item',
      });
      expect(starter?.laneKey.startsWith('lane:')).toBe(true);

      const first = findRow(rows, (r) => r.slotIdx === 1);
      expect(first).toMatchObject({ itemId: 9001, timeBucket: '5-10' });
      expect(first?.laneKey.startsWith('lane:')).toBe(true);

      const second = findRow(rows, (r) => r.slotIdx === 2);
      expect(second).toMatchObject({ timeBucket: '15-20', laneKey: '' });

      const path = findRow(rows, (r) => r.decisionKind === 'path');
      expect(path).toMatchObject({ itemId: 5001, slotIdx: 3 });
      expect(path?.profileKey).toBe('unknown'); // no kill_events seeded
    });
  });

  it('nets undo/sold/destroyed and ignores non-item classes', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 10_000, itemId: 3865 },
          { ts: 20_000, itemId: 9003 }, // component -> nothing
          { ts: 30_000, itemId: 9001 },
          { ts: 35_000, itemId: 9001, eventType: 'sold' }, // nets out
          { ts: 40_000, itemId: 9001 }, // re-buy -> still one completed item
          { ts: 50_000, itemId: 2003 }, // consumable -> nothing
          { ts: 60_000, itemId: 9002, eventType: 'undo', beforeId: 9002, afterId: null },
        ],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      const itemRows = rows.filter((r) => r.decisionKind === 'item');
      // slot0 starter + one completed (9001) at slot1; 9002 undo never counts.
      expect(itemRows.map((r) => r.itemId).sort()).toEqual([3865, 9001]);
      expect(findRow(rows, (r) => r.itemId === 9002)).toBeUndefined();
      // B-104 re-buy: the sold-then-rebought 9001 counts this game once, with
      // the same weight as the single starter purchase.
      const starter = findRow(rows, (r) => r.itemId === 3865);
      const rebuy = findRow(rows, (r) => r.itemId === 9001);
      expect(rebuy?.gamesW).toBeCloseTo(starter?.gamesW ?? -1, 12);
    });
  });

  it('writes participant_starters bundles', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 5_000, itemId: 3865 },
          { ts: 10_000, itemId: 2003 },
          { ts: 50_000, itemId: 9001 }, // outside 45s window
        ],
      });
      await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      const bundle = db
        .prepare(
          `SELECT bundle_json FROM participant_starters WHERE match_id = 'm1' AND participant_id = 1`,
        )
        .get() as { bundle_json: string } | undefined;
      // Net purchases in window: 3865 + 2003 (consumables count in the bundle).
      expect(bundle?.bundle_json).toBe('2003:1,3865:1');
    });
  });

  it('resolves participant ids from item_events when match_participant_ids is stale', async () => {
    const run = async (stale: boolean) => {
      let result: { bundle: string | undefined; rows: number } = { bundle: undefined, rows: 0 };
      await withDbAsync(async (db, tagsPath) => {
        seedGame(db, 'm1', {
          events: [
            { ts: 5_000, itemId: 3865 },
            { ts: 10_000, itemId: 2003 },
            { ts: 50_000, itemId: 9001 },
          ],
        });
        // A rekey before B-105 left the old puuids in match_participant_ids.
        if (stale) db.prepare("UPDATE match_participant_ids SET puuid = 'old-' || puuid").run();
        const rows = await aggregateItemBuilds(db, {
          tagsPath,
          fetchFn: mockFetch(),
          itemClasses: TEST_CLASSES,
          config: AGG_CONFIG,
        });
        const bundle = db
          .prepare(
            `SELECT bundle_json FROM participant_starters WHERE match_id = 'm1' AND participant_id = 1`,
          )
          .get() as { bundle_json: string } | undefined;
        result = { bundle: bundle?.bundle_json, rows: rows.length };
      });
      return result;
    };
    const correct = await run(false);
    expect(correct.bundle).toBe('2003:1,3865:1');
    // Same result as with a correct map: the fallback only fills gaps.
    expect(await run(true)).toEqual(correct);
  });

  it('filters non-experts and applies the mastery fallback', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        participants: baseParticipants({ championGames: 5, masteryPoints: null }),
        events: [{ ts: 10_000, itemId: 3865 }],
      });
      seedGame(db, 'm2', {
        participants: baseParticipants({ championGames: 5, masteryPoints: 60_000 }),
        events: [{ ts: 10_000, itemId: 3865 }],
        createdAt: 2,
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      expect(rows).toHaveLength(1);
    });
  });

  it('is idempotent: a second run produces identical rows', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 10_000, itemId: 3865 },
          { ts: 400_000, itemId: 9001 },
        ],
      });
      const opts = {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      };
      const first = await aggregateItemBuilds(db, opts);
      const second = await aggregateItemBuilds(db, opts);
      expect(second).toEqual(first);
      const stored = db.prepare('SELECT COUNT(*) AS n FROM item_build').get() as { n: number };
      expect(stored.n).toBe(first.length);
    });
  });

  it('leaves item_build untouched when nothing contributes', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', { events: [] });
      db.prepare(
        `INSERT INTO item_build (
          champion_id, my_role, slot_idx, time_bucket, state_bucket,
          profile_key, lane_key, decision_kind, item_id, wins_w, games_w, games_w2
        ) VALUES (1, 'SUPPORT', 0, '0-5', 'even', 'mixed', '', 'item', 1, 1, 1, 1)`,
      ).run();
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      expect(rows).toHaveLength(0);
      const stored = db.prepare('SELECT COUNT(*) AS n FROM item_build').get() as { n: number };
      expect(stored.n).toBe(1);
    });
  });

  it('accumulates weights across matches with decay and games_w2', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm-old', {
        patch: '16.20',
        createdAt: 1,
        events: [{ ts: 10_000, itemId: 3865 }],
      });
      seedGame(db, 'm-new', {
        patch: PATCH,
        createdAt: 2,
        events: [{ ts: 10_000, itemId: 3865 }],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      const row = findRow(
        rows,
        (r) => r.championId === 412 && r.myRole === 'SUPPORT' && r.itemId === 3865,
      );
      expect(row).toBeDefined();
      if (row === undefined) return;
      expect(row.gamesW2).toBeLessThan(row.gamesW * row.gamesW);
      expect(row.gamesW2).toBeGreaterThan(0);
    });
  });

  it('caps each player weight and counts distinct players (D-102)', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', { events: [{ ts: 10_000, itemId: 3865 }] });
      seedGame(db, 'm2', { events: [{ ts: 10_000, itemId: 3865 }] });
      seedGame(db, 'm3', { events: [{ ts: 10_000, itemId: 3865 }] });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: {
          ...DEFAULT_CONFIG,
          evidencePlayerWeightCap: 2,
          evidenceMinDistinctPlayers: 1,
        },
      });
      const row = findRow(rows, (r) => r.itemId === 3865 && r.slotIdx === 0);
      expect(row?.players).toBe(1);
      expect(row?.gamesW).toBeCloseTo(2);
      expect(row?.winsW).toBeCloseTo(2);
    });
  });

  it('routes ADC boots purchases to the dedicated quest slot (D-106)', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        participants: baseParticipants({ role: 'ADC' }),
        events: [
          { ts: 400_000, itemId: 9001 }, // completed -> slot 1
          { ts: 500_000, itemId: 1001 }, // boots -> quest slot 7, not slot 2
          { ts: 600_000, itemId: 9002 }, // completed -> slot 2 (boots excluded)
        ],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      const mine = rows.filter((r) => r.myRole === 'ADC' && r.championId === 412);
      expect(findRow(mine, (r) => r.itemId === 9001)).toMatchObject({ slotIdx: 1 });
      expect(findRow(mine, (r) => r.itemId === 1001)).toMatchObject({
        slotIdx: 7,
        decisionKind: 'item',
      });
      // Boots never advanced the completed index: the second completed item
      // lands on slot 2, not 3.
      expect(findRow(mine, (r) => r.itemId === 9002)).toMatchObject({ slotIdx: 2 });
    });
  });

  it('keeps boots inside the completed index for non-ADC roles (MID unprovable)', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        participants: baseParticipants({ role: 'MID' }),
        events: [
          { ts: 400_000, itemId: 9001 },
          { ts: 500_000, itemId: 1001 }, // MID boots: free-vs-paid unprovable -> slot 2
        ],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      const mine = rows.filter((r) => r.myRole === 'MID' && r.championId === 412);
      expect(findRow(mine, (r) => r.itemId === 1001)).toMatchObject({ slotIdx: 2 });
    });
  });

  it('routes SUPPORT control-ward purchases to the quest slot only for SUPPORT', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 0, itemId: 2055 }, // me (SUPPORT) Control Ward -> quest slot 7
          { ts: 1_000, puuid: 'p-ally-0', itemId: 2055 }, // ally ADC -> plain consumable
        ],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      const ward = findRow(rows, (r) => r.itemId === 2055);
      expect(ward).toMatchObject({
        myRole: 'SUPPORT',
        slotIdx: 7,
        decisionKind: 'item',
      });
      // The ally ADC purchase of the same ward item produced no row at all.
      expect(rows.filter((r) => r.itemId === 2055)).toHaveLength(1);
    });
  });

  it('counts every SUPPORT control-ward purchase in the quest slot (D-149 exemption)', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 10_000, itemId: 3865 },
          { ts: 20_000, itemId: 2055 },
          { ts: 30_000, itemId: 2055 },
        ],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      const starter = findRow(rows, (r) => r.itemId === 3865);
      const ward = findRow(rows, (r) => r.itemId === 2055);
      expect(ward?.gamesW).toBeCloseTo(2 * (starter?.gamesW ?? -1), 12);
    });
  });

  it('does not treat the Stealth Ward trinket (3340) as a control ward', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', { events: [{ ts: 0, itemId: 3340 }] });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      expect(rows.filter((r) => r.itemId === 3340)).toHaveLength(0);
    });
  });

  it('suppresses item rows below the distinct-player minimum (D-102)', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', { events: [{ ts: 10_000, itemId: 3865 }] });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: { ...DEFAULT_CONFIG, evidenceMinDistinctPlayers: 2 },
      });
      expect(findRow(rows, (r) => r.itemId === 3865)).toBeUndefined();
      expect(db.prepare('SELECT COUNT(*) AS n FROM item_build').get()).toMatchObject({ n: 0 });
    });
  });
});

describe('aggregateItemBuilds undone purchases', () => {
  it('does not count a purchase that was undone', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 30_000, itemId: 9002 },
          { ts: 31_000, itemId: 9002, eventType: 'undo', beforeId: 9002, afterId: null },
          { ts: 40_000, itemId: 9001 },
        ],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      expect(findRow(rows, (r) => r.itemId === 9002)).toBeUndefined();
      const kept = rows.filter((r) => r.itemId === 9001 && r.decisionKind === 'item');
      expect(kept).toHaveLength(1);
      expect(kept[0]?.slotIdx).toBe(1);
    });
  });

  it('counts a re-bought jungle path item after its purchase was undone', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 10_000, itemId: 5002 },
          { ts: 11_000, itemId: 5002, eventType: 'undo', beforeId: 5002, afterId: null },
          { ts: 12_000, itemId: 5002 },
        ],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      expect(rows.filter((r) => r.itemId === 5002 && r.decisionKind === 'path')).toHaveLength(1);
    });
  });
});

describe('item_state_scale samples (B-131)', () => {
  const scaleRows = (db: ReturnType<typeof openDb>) =>
    db.prepare('SELECT time_bucket, sample_count, gold_sd FROM item_state_scale').all() as Array<{
      time_bucket: string;
      sample_count: number;
      gold_sd: number;
    }>;

  it('does not build a state scale from one match', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: Array.from({ length: 40 }, (_, i) => ({
          ts: 1_000 + i * 1_000,
          itemId: 2003,
          teamGoldDiff: i * 10,
        })),
      });
      await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      expect(scaleRows(db)).toEqual([]);
    });
  });

  it('builds the scale from one sample per team per match', async () => {
    await withDbAsync(async (db, tagsPath) => {
      const diffs = Array.from({ length: 30 }, (_, i) => 100 * (i + 1));
      diffs.forEach((d, i) => {
        seedGame(db, `m${String(i).padStart(2, '0')}`, {
          createdAt: i + 1,
          events: [
            { ts: 10_000, itemId: 2003, teamGoldDiff: d },
            { ts: 20_000, itemId: 2003, teamGoldDiff: 99_999 }, // not the first: ignored
            { ts: 15_000, puuid: 'p-enemy-0', itemId: 2003, teamGoldDiff: -d },
          ],
        });
      });
      await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      const samples = diffs.flatMap((d) => [d, -d]);
      const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
      const sd = Math.sqrt(samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length);
      const rows = scaleRows(db);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.sample_count).toBe(30);
      expect(rows[0]?.gold_sd).toBeCloseTo(sd, 6);
    });
  });
});

describe('purchase-time threat profile (B-132)', () => {
  it('counts assists from assist_mask in the purchase-time profile', async () => {
    await withDbAsync(async (db) => {
      // Enemy 0 (pid 6) is AD with nothing; enemy 1 (pid 7) is AP with only
      // assists; enemy 2 (pid 8, no damage type) gets the kills.
      const dir = mkdtempSync(join(tmpdir(), 'draftorb-threat-tags-'));
      const tagsPath = writeTagsFile(dir);
      const tags = JSON.parse(readFileSync(tagsPath, 'utf8')) as Record<
        string,
        { damageType: string }
      >;
      for (const [i, c] of ENEMY_CHAMPS.entries()) {
        const entry = tags[String(c.championId)];
        if (entry !== undefined) entry.damageType = i === 0 ? 'AD' : i === 1 ? 'AP' : 'NONE';
      }
      writeFileSync(tagsPath, JSON.stringify(tags));
      seedGame(db, 'm1', {
        events: [{ ts: 600_000, itemId: 9001 }],
        kills: Array.from({ length: 4 }, (_, i) => ({
          tMs: 60_000 * (i + 1),
          killerPid: 8,
          victimPid: 1,
          assistMask: 1 << (7 - 1),
        })),
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      rmSync(dir, { recursive: true, force: true });
      expect(findRow(rows, (r) => r.itemId === 9001)?.profileKey).toBe('AP');
    });
  });
});

describe('aggregateItemBuilds sale undo', () => {
  it('restores the slot after a sale undo', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 10_000, itemId: 9001 },
          { ts: 20_000, itemId: 9001 },
          { ts: 30_000, itemId: 9001, eventType: 'sold' },
          { ts: 31_000, itemId: 9001, eventType: 'undo', beforeId: null, afterId: 9001 },
          { ts: 40_000, itemId: 9002 },
        ],
      });
      const rows = await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
      });
      // Two copies of 9001 are owned again after the undo, so 9002 is the
      // third completed item.
      expect(findRow(rows, (r) => r.itemId === 9002 && r.decisionKind === 'item')?.slotIdx).toBe(3);
    });
  });
});

describe('aggregateItemBuilds unknown items', () => {
  it('warns about purchased items without a class', async () => {
    await withDbAsync(async (db, tagsPath) => {
      seedGame(db, 'm1', {
        events: [
          { ts: 10_000, itemId: 3865 },
          { ts: 20_000, itemId: 7777 },
          { ts: 30_000, itemId: 7777 },
        ],
      });
      const warnings: string[] = [];
      await aggregateItemBuilds(db, {
        tagsPath,
        fetchFn: mockFetch(),
        itemClasses: TEST_CLASSES,
        config: AGG_CONFIG,
        onWarn: (m) => warnings.push(m),
      });
      const unknown = warnings.filter((w) => w.includes('without a class'));
      expect(unknown).toHaveLength(1);
      expect(unknown[0]).toContain('1 purchased item id(s)');
      expect(unknown[0]).toContain('7777');
    });
  });
});

async function withDbAsync(
  run: (db: ReturnType<typeof openDb>, tagsPath: string) => Promise<void>,
): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'draftorb-items-'));
  const tagsPath = writeTagsFile(dir);
  const db = openDb(join(dir, 'test.sqlite'));
  try {
    migrate(db);
    await run(db, tagsPath);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
