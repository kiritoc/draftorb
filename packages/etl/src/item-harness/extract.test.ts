import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { ItemClassEntry, Role } from '@draftorb/shared';

import { migrate, openDb } from '../db';
import { seedPatches } from '../patches.test-helpers';
import { createMatchReader, interpolateSnapshot, runItemHarness } from './extract';
import { decisionRecordSchema, type DecisionRecord } from './types';

const PATCH = '16.24';
const MATCH_ID = 'EUW1_SECRETMATCH_42';
const OTHER_MATCH_ID = 'EUW1_AAAA_1';
const puuidOf = (pid: number): string => `SECRET-PUUID-${pid}`;

// 9001/9002/9004 completed, 1001 boots, 1036 component, 1055 starter,
// 2003 consumable.
const CLASSES = new Map<number, ItemClassEntry>([
  [9001, { cls: 'completed' }],
  [9002, { cls: 'completed' }],
  [9004, { cls: 'completed' }],
  [1001, { cls: 'boots' }],
  [3006, { cls: 'boots' }],
  [1036, { cls: 'component' }],
  [1055, { cls: 'starter' }],
  [2003, { cls: 'consumable' }],
]);

// pid 1..5 team 100, 6..10 team 200.
const ROLES: Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];
const CHAMPS = [14, 64, 157, 21, 412, 80, 59, 12, 22, 266];
const GAMES: Record<number, { games: number; mastery: number | null }> = {
  1: { games: 40, mastery: null },
  4: { games: 5, mastery: null },
  5: { games: 10, mastery: 60_000 },
};

interface Ev {
  pid: number;
  ts: number;
  item: number;
  type?: 'purchase' | 'undo' | 'sold' | 'destroyed';
  before?: number;
  gold?: number;
  kd?: number;
}

const EVENTS: Ev[] = [
  // SUPPORT (pid 5): the main scenario.
  { pid: 5, ts: 10_000, item: 1055 },
  { pid: 5, ts: 20_000, item: 2003 },
  { pid: 5, ts: 100_000, item: 2003, type: 'destroyed' },
  { pid: 5, ts: 300_000, item: 1036, gold: 500, kd: 1 }, // k=1 decision
  { pid: 5, ts: 400_000, item: 9001, gold: 900, kd: 2 }, // slot 1
  { pid: 5, ts: 400_000, item: 1036, type: 'destroyed' },
  { pid: 5, ts: 450_000, item: 1036, gold: -200, kd: -1 }, // k=2 decision
  { pid: 5, ts: 500_000, item: 9002 }, // slot 2
  { pid: 5, ts: 500_000, item: 1036, type: 'destroyed' },
  { pid: 5, ts: 600_000, item: 1001 }, // boots, slot 3 (non-ADC)
  { pid: 5, ts: 700_000, item: 9004 }, // undone below
  { pid: 5, ts: 700_500, item: 9004, type: 'undo', before: 9004 },
  { pid: 5, ts: 800_000, item: 9001, type: 'sold' },
  { pid: 5, ts: 900_000, item: 9001 }, // rebuy, slot 3 again
  // ADC (pid 4): boots go to the quest slot, never counted.
  { pid: 4, ts: 300_000, item: 1001 },
  { pid: 4, ts: 400_000, item: 9001 },
  { pid: 4, ts: 500_000, item: 9002 },
  // TOP (pid 1): first purchase after the starter window is the item.
  { pid: 1, ts: 10_000, item: 1055 },
  { pid: 1, ts: 500_000, item: 9001 },
  // MID (pid 3): real Riot order destroys the tier-1 boots before the
  // upgrade purchase at the same ms, so the upgrade reuses the slot count.
  { pid: 3, ts: 300_000, item: 1001 },
  { pid: 3, ts: 500_000, item: 9001 },
  { pid: 3, ts: 600_000, item: 1001, type: 'destroyed' },
  { pid: 3, ts: 600_000, item: 3006 },
  // JUNGLE (pid 2): completed inside the starter window -> fallback.
  { pid: 2, ts: 40_000, item: 9001 },
  // Enemy pid 6: one event before, one at the k=1 decision ms.
  { pid: 6, ts: 200_000, item: 1036 },
  { pid: 6, ts: 300_000, item: 9002 },
];

const bit = (pid: number): number => 1 << (pid - 1);
const KILLS = [
  { t: 100_000, killer: 6, victim: 5, mask: bit(7) | bit(8) },
  { t: 250_000, killer: 5, victim: 6, mask: bit(1) | bit(2) },
  { t: 300_000, killer: 1, victim: 7, mask: 0 }, // at the k=1 decision ms: excluded
  { t: 420_000, killer: null, victim: 8, mask: bit(9) },
];

// Snapshots only at minute 5, as in the real data (5/10/15/20/25).
const SNAPSHOTS = [
  { pid: 5, minute: 5, level: 6, gold: 350, cs: 20 },
  { pid: 1, minute: 5, level: 5, gold: 100, cs: 40 },
];

function seed(db: ReturnType<typeof openDb>): void {
  seedPatches(db, ['16.23', PATCH]);
  const insertMatch = db.prepare(
    `INSERT INTO matches (match_id, platform, patch, queue_id, duration, created_at,
       avg_rank_score, rank_known_count) VALUES (?, 'euw1', ?, 420, 1800, 1, ?, 10)`,
  );
  insertMatch.run(OTHER_MATCH_ID, '16.23', 5);
  insertMatch.run(MATCH_ID, PATCH, 6.5);
  const insertParticipant = db.prepare(
    `INSERT INTO participants (match_id, puuid, team_id, champion_id, role, win, rank_score,
       champion_games, mastery_points, is_expert, keystone, primary_style, sub_style,
       perks_json, items_json, kills, deaths, assists)
     VALUES (?, ?, ?, ?, ?, ?, 6.5, ?, ?, NULL, 8439, 8400, 8300, '{}', '[]', 9, 9, 9)`,
  );
  const insertPid = db.prepare(
    'INSERT INTO match_participant_ids (match_id, participant_id, puuid) VALUES (?, ?, ?)',
  );
  for (let pid = 1; pid <= 10; pid += 1) {
    const g = GAMES[pid] ?? { games: 0, mastery: null };
    insertParticipant.run(
      MATCH_ID,
      puuidOf(pid),
      pid <= 5 ? 100 : 200,
      CHAMPS[pid - 1],
      ROLES[(pid - 1) % 5],
      pid <= 5 ? 1 : 0,
      g.games,
      g.mastery,
    );
    insertPid.run(MATCH_ID, pid, puuidOf(pid));
  }
  const insertEvent = db.prepare(
    `INSERT INTO item_events (match_id, participant_id, puuid, ts_ms, seq, event_type, item_id,
       before_id, after_id, team_gold_diff, kills_diff) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
  );
  const seqByPid = new Map<number, number>();
  for (const e of EVENTS) {
    const seq = seqByPid.get(e.pid) ?? 0;
    seqByPid.set(e.pid, seq + 1);
    insertEvent.run(
      MATCH_ID,
      e.pid,
      puuidOf(e.pid),
      e.ts,
      seq,
      e.type ?? 'purchase',
      e.item,
      e.before ?? null,
      e.gold ?? 0,
      e.kd ?? 0,
    );
  }
  const insertKill = db.prepare(
    `INSERT INTO kill_events (match_id, seq, t_ms, killer_pid, victim_pid, assist_mask)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  KILLS.forEach((k, i) => insertKill.run(MATCH_ID, i, k.t, k.killer, k.victim, k.mask));
  const insertSnap = db.prepare(
    `INSERT INTO lane_snapshots (match_id, participant_id, minute, ts_ms, position, level, gold, xp, cs)
     VALUES (?, ?, ?, ?, '100,200', ?, ?, 0, ?)`,
  );
  for (const s of SNAPSHOTS) {
    insertSnap.run(MATCH_ID, s.pid, s.minute, s.minute * 60_000, s.level, s.gold, s.cs);
  }
}

function run(roles: Role[] = ROLES, patches = ['16.23', PATCH]): DecisionRecord[] {
  const dir = mkdtempSync(join(tmpdir(), 'draftorb-harness-'));
  const db = openDb(join(dir, 'test.sqlite'));
  try {
    migrate(db);
    seed(db);
    const records: DecisionRecord[] = [];
    runItemHarness(
      db,
      {
        classes: CLASSES,
        roles: new Set(roles),
        starterWindowSeconds: 45,
        minChampGames: 30,
        minMasteryPoints: 50_000,
      },
      { patches },
      (r) => records.push(r),
    );
    return records;
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const of = (records: DecisionRecord[], role: Role): DecisionRecord[] =>
  records.filter((r) => r.role === role);

describe('item harness extractor', () => {
  const records = run();
  const support = of(records, 'SUPPORT');

  it('numbers slots like the aggregator, boots included for non-ADC', () => {
    expect(support.map((r) => [r.slot, r.bought, r.boughtAt])).toEqual([
      [1, 9001, 400],
      [2, 9002, 500],
      [3, 1001, 600],
      [3, 9001, 900],
    ]);
  });

  it('counts tier-1 boots and lets the destroyed-then-bought upgrade reuse the slot', () => {
    expect(of(records, 'MID').map((r) => [r.slot, r.bought, r.decisionAt])).toEqual([
      [1, 1001, 300],
      [2, 9001, 500],
      [2, 3006, 600],
    ]);
  });

  it('skips ADC boots and does not count them toward the slot', () => {
    expect(of(records, 'ADC').map((r) => [r.slot, r.bought])).toEqual([
      [1, 9001],
      [2, 9002],
    ]);
  });

  it('retracts an undone purchase and keeps the sold-then-rebought item', () => {
    expect(support.some((r) => r.bought === 9004)).toBe(false);
    const rebuy = support[3];
    expect(rebuy?.slot).toBe(3);
    // Anchor is the boots (the undone 9004 is not a net purchase), so the
    // decision is the next purchase event: the undone 9004 itself.
    expect(rebuy?.decisionAt).toBe(700);
    expect(rebuy?.state.me.items).toEqual([1001, 1055, 9001, 9002]);
  });

  it('places decisionAt at the first purchase after the previous completed item', () => {
    expect(support.map((r) => r.decisionAt)).toEqual([300, 450, 600, 700]);
    expect(of(records, 'ADC')[0]?.decisionAt).toBe(300);
    const allyTop = of(records, 'TOP').find((r) => r.champ === 14);
    expect(allyTop).toMatchObject({ decisionAt: 500, boughtAt: 500 });
    // Enemy TOP: k=1 decision at the component bought at 200 s.
    expect(of(records, 'TOP').find((r) => r.champ === 80)).toMatchObject({
      slot: 1,
      bought: 9002,
      decisionAt: 200,
      win: false,
    });
    // Completed inside the starter window: no later purchase, falls back.
    expect(of(records, 'JUNGLE')[0]).toMatchObject({ slot: 1, decisionAt: 40, boughtAt: 40 });
  });

  it('reconstructs the inventory strictly before the decision event', () => {
    const [first, second] = support;
    // 2003 destroyed, 1036 is the decision event itself.
    expect(first?.state.me.items).toEqual([1055]);
    // 1036 destroyed into 9001; the new 1036 is the decision event.
    expect(second?.state.me.items).toEqual([1055, 9001]);
    // Enemy pid 6: the 300 000 ms purchase is not strictly before.
    expect(first?.state.enemies[0]?.items).toEqual([1036]);
    expect(first?.state.time).toBe(300);
  });

  it('counts KDA from kill events before the decision, assists included', () => {
    const first = support[0];
    expect(first?.state.me).toMatchObject({ kills: 1, deaths: 1, assists: 0 });
    expect(first?.state.allies[0]).toMatchObject({ kills: 0, deaths: 0, assists: 1 }); // pid 1
    expect(first?.state.enemies[0]).toMatchObject({ kills: 1, deaths: 1, assists: 0 }); // pid 6
    expect(first?.state.enemies[1]).toMatchObject({ kills: 0, deaths: 0, assists: 1 }); // pid 7
    const second = support[1];
    expect(second?.state.allies[0]).toMatchObject({ kills: 1, assists: 1 });
    expect(second?.state.enemies[1]).toMatchObject({ deaths: 1 });
    expect(second?.state.enemies[2]).toMatchObject({ deaths: 1, assists: 1 }); // pid 8
    expect(second?.state.enemies[3]).toMatchObject({ assists: 1 }); // pid 9, executed kill
  });

  it('interpolates level, cs and earned gold from the snapshots and omits them when absent', () => {
    const [first] = support;
    // Decision at 300 s = the minute-5 snapshot exactly.
    expect(first?.goldEarned).toBe(350);
    expect(first?.state.me).toMatchObject({ level: 6, cs: 20 });
    expect(first?.state.allies[0]).toMatchObject({ level: 5, cs: 40 });
    expect(first?.state.enemies[0]).not.toHaveProperty('level');
  });

  it('never reads pre-B-120 snapshot gold (currentGold) or cs (lane minions only)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'draftorb-harness-old-'));
    const db = openDb(join(dir, 'test.sqlite'));
    try {
      migrate(db);
      seed(db);
      db.prepare('UPDATE lane_snapshots SET position = NULL').run();
      const row = createMatchReader(db).listMatches([PATCH])[0];
      expect(row).toBeDefined();
      if (row === undefined) return;
      const snapshots = createMatchReader(db).read(row).snapshots;
      expect(snapshots.length).toBeGreaterThan(0);
      expect(snapshots.every((s) => s.gold === null && s.cs === null && s.level !== null)).toBe(
        true,
      );
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('interpolateSnapshot starts from game-start values and extends the last slope', () => {
    const rows = [
      { participant_id: 1, minute: 5, level: 6, gold: 2000, cs: 30 },
      { participant_id: 1, minute: 10, level: 9, gold: 4000, cs: 70 },
    ];
    expect(interpolateSnapshot(rows, 'level', 150_000)).toBeCloseTo(3.5);
    expect(interpolateSnapshot(rows, 'gold', 450_000)).toBeCloseTo(3000);
    expect(interpolateSnapshot(rows, 'cs', 900_000)).toBeCloseTo(110);
    expect(interpolateSnapshot([], 'level', 100_000)).toBeNull();
    expect(interpolateSnapshot(undefined, 'gold', 100_000)).toBeNull();
  });

  it('takes goldDiff and kills from the decision event row', () => {
    expect(support[0]?.state).toMatchObject({ goldDiff: 500, kills: 1 });
    expect(support[1]?.state).toMatchObject({ goldDiff: -200, kills: -1 });
  });

  it('fills match index, lane, expert and win without identifiers', () => {
    const first = support[0];
    expect(first).toMatchObject({ m: 1, patch: PATCH, champ: 412, expert: true, win: true });
    expect(first?.rankScore).toBe(6.5);
    expect(of(records, 'ADC')[0]?.expert).toBe(false);
    expect(of(records, 'TOP').find((r) => r.champ === 14)?.expert).toBe(true);
    expect(first?.lane.allies).toEqual([
      { role: 'TOP', championId: 14 },
      { role: 'JUNGLE', championId: 64 },
      { role: 'MID', championId: 157 },
      { role: 'ADC', championId: 21 },
    ]);
    expect(first?.lane.enemies).toHaveLength(5);
    expect(first?.state.allies).toHaveLength(4);
    const players = new Set(records.map((r) => r.player));
    // SUPPORT, ADC, TOP, JUNGLE, MID and the enemy TOP (pid 6).
    expect(players.size).toBe(6);
    const text = records.map((r) => JSON.stringify(r)).join('\n');
    expect(text).not.toContain('SECRET');
    expect(text).not.toContain('EUW1');
  });

  it('emits records that validate against the strict schema', () => {
    expect(records).toHaveLength(12);
    for (const r of records) expect(decisionRecordSchema.safeParse(r).success).toBe(true);
    expect(decisionRecordSchema.safeParse({ ...records[0], puuid: 'x' }).success).toBe(false);
  });

  it('applies the role and patch filters', () => {
    expect(new Set(run(['SUPPORT']).map((r) => r.role))).toEqual(new Set(['SUPPORT']));
    expect(run(ROLES, ['16.23'])).toEqual([]);
  });
});
