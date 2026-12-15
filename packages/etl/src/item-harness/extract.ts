/**
 * @draftorb/etl — Item harness extractor: completed-item decision records.
 *
 * Replays every stored timeline game and emits, per participant and per
 * completed-item purchase that survives undo netting, the game state at the
 * moment the player stood in the shop deciding on that item and the item
 * actually bought. A separate report asks the item model what it would
 * suggest at that state; this module only extracts.
 *
 * Slot semantics mirror `aggregate-items.ts`: a `completed`/`boots`
 * purchase is stored at slot = number of completed items owned after the
 * purchase, boots counting for every role except ADC (ADC boots go to the
 * quest slot 7 and are skipped here). Slot 0 (starters) and slot 7 (role
 * quests) are never emitted. An undo with `before_id` retracts the last
 * purchase of that item. A sold-then-rebought item yields one record per net
 * purchase (the aggregator's once-per-game dedup is a statistics rule, not
 * a fact about decisions).
 *
 * Decision point for the k-th retained completed purchase: the first
 * purchase event (any class, outside the starter window) strictly after the
 * (k-1)-th retained completed purchase (k = 1: after the starter window);
 * the bought event itself when there is none. The state is the inventory
 * replayed strictly before that event: for the player, events ordered by
 * (ts, seq) before it; for the nine others, events with ts < decision ts
 * (`seq` is per participant, so same-ms cross-player order is unknown).
 *
 * Assumptions: item classes come from one export (16.24) for every patch;
 * lane snapshots exist at minutes 5/10/15/20/25 only, so `level`, `cs` and
 * `goldEarned` (the timeline's total gold, not gold in hand) are linearly
 * interpolated between them from the game-start values (`interpolateSnapshot`). `goldDiff`/`kills` are the decision event row's `team_gold_diff`
 * / `kills_diff`, both from the purchaser's team perspective (mine minus
 * theirs, `timeline-events.ts`).
 */

import type Database from 'better-sqlite3';

import { netPurchasedItems, type ItemTimelineEvent } from '@draftorb/engine';
import type { ItemClassEntry, PlayerState, Role } from '@draftorb/shared';

import { decisionRecordSchema, type DecisionRecord, type LaneEntry } from './types';

export interface HarnessParticipantRow {
  puuid: string;
  teamId: number;
  championId: number;
  role: Role;
  win: number;
  championGames: number;
  masteryPoints: number | null;
}

export interface HarnessEventRow {
  participant_id: number;
  puuid: string;
  ts_ms: number;
  seq: number;
  event_type: 'purchase' | 'undo' | 'sold' | 'destroyed';
  item_id: number;
  before_id: number | null;
  after_id: number | null;
  team_gold_diff: number;
  kills_diff: number;
}

export interface HarnessKillRow {
  t_ms: number;
  killer_pid: number | null;
  victim_pid: number;
  assist_mask: number;
}

export interface HarnessSnapshotRow {
  participant_id: number;
  minute: number;
  level: number | null;
  /**
   * Total gold earned. Rows stored before B-120 (no `position`) hold the
   * unspent `currentGold` instead, so `createMatchReader` nulls their gold.
   */
  gold: number | null;
  cs: number | null;
}

export interface HarnessMatchInput {
  m: number;
  patch: string;
  rankScore: number;
  participants: readonly HarnessParticipantRow[];
  pidRows: ReadonlyArray<{ participant_id: number; puuid: string }>;
  events: readonly HarnessEventRow[];
  kills: readonly HarnessKillRow[];
  snapshots: readonly HarnessSnapshotRow[];
}

export interface HarnessContext {
  classes: ReadonlyMap<number, ItemClassEntry>;
  roles: ReadonlySet<Role>;
  /** Run-local player index; must never be derived from the puuid text. */
  playerIndexOf: (puuid: string) => number;
  starterWindowSeconds: number;
  minChampGames: number;
  minMasteryPoints: number;
}

export interface HarnessStats {
  matches: number;
  matchesSkipped: number;
  participantsNoEvents: number;
  records: number;
  undoRetracted: number;
  adcBootsSkipped: number;
  slotOver6Skipped: number;
  decisionFallbacks: number;
  recordsWithGoldEarned: number;
  unclassifiedItemIds: Set<number>;
}

export function newHarnessStats(): HarnessStats {
  return {
    matches: 0,
    matchesSkipped: 0,
    participantsNoEvents: 0,
    records: 0,
    undoRetracted: 0,
    adcBootsSkipped: 0,
    slotOver6Skipped: 0,
    decisionFallbacks: 0,
    recordsWithGoldEarned: 0,
    unclassifiedItemIds: new Set(),
  };
}

interface Candidate {
  eventIdx: number;
  slot: number;
  retracted: boolean;
}

const MAX_SLOT = 6;

const toTimeline = (e: HarnessEventRow): ItemTimelineEvent => ({
  ts: e.ts_ms,
  seq: e.seq,
  event_type: e.event_type,
  item_id: e.item_id,
  before_id: e.before_id,
  after_id: e.after_id,
});

/** One entry per owned unit, sorted by item id (components included). */
function inventoryOf(events: readonly ItemTimelineEvent[]): number[] {
  const owned = [...netPurchasedItems(events).entries()].sort((a, b) => a[0] - b[0]);
  return owned.flatMap(([id, count]) => Array.from({ length: count }, () => id));
}

/**
 * Replays one participant's sorted events with the aggregator's netting and
 * returns the completed purchases with their slot and undo status.
 */
function completedPurchases(
  sorted: readonly HarnessEventRow[],
  role: Role,
  ctx: HarnessContext,
  stats: HarnessStats,
): Candidate[] {
  const owned = new Map<number, number>();
  const clsOf = (id: number): ItemClassEntry['cls'] => {
    const entry = ctx.classes.get(id);
    if (entry === undefined) stats.unclassifiedItemIds.add(id);
    return entry?.cls ?? 'component';
  };
  const applyDelta = (id: number, delta: number): void => {
    const next = (owned.get(id) ?? 0) + delta;
    if (next <= 0) owned.delete(id);
    else owned.set(id, next);
  };
  const ownedCompleted = (): number => {
    let n = 0;
    for (const [id, count] of owned) {
      const cls = clsOf(id);
      if (cls === 'completed' || (cls === 'boots' && role !== 'ADC')) n += count;
    }
    return n;
  };
  const candidates: Candidate[] = [];
  // Per item id, the candidate index (or null) of each purchase, so an undo
  // retracts the purchase it reverts (aggregator `purchaseKeys`, B-104).
  const stacks = new Map<number, Array<number | null>>();
  sorted.forEach((ev, eventIdx) => {
    if (ev.event_type === 'sold' || ev.event_type === 'destroyed') {
      applyDelta(ev.item_id, -1);
      return;
    }
    if (ev.event_type === 'undo') {
      if (ev.before_id !== null) {
        applyDelta(ev.before_id, -1);
        const undone = stacks.get(ev.before_id)?.pop() ?? null;
        const candidate = undone === null ? undefined : candidates[undone];
        if (candidate !== undefined && !candidate.retracted) {
          candidate.retracted = true;
          stats.undoRetracted += 1;
        }
      } else if (ev.after_id === null) applyDelta(ev.item_id, -1);
      if (ev.after_id !== null && ev.after_id > 0) applyDelta(ev.after_id, 1);
      return;
    }
    applyDelta(ev.item_id, 1);
    const stack = stacks.get(ev.item_id) ?? [];
    stacks.set(ev.item_id, stack);
    const cls = clsOf(ev.item_id);
    if (cls === 'boots' && role === 'ADC') {
      stats.adcBootsSkipped += 1;
      stack.push(null);
    } else if (cls === 'completed' || cls === 'boots') {
      stack.push(candidates.length);
      candidates.push({ eventIdx, slot: ownedCompleted(), retracted: false });
    } else stack.push(null);
  });
  return candidates.filter((c) => !c.retracted);
}

/** KDA per participant id from kill events strictly before `atMs`. */
function kdaAt(
  kills: readonly HarnessKillRow[],
  atMs: number,
): Map<number, { kills: number; deaths: number; assists: number }> {
  const kda = new Map<number, { kills: number; deaths: number; assists: number }>();
  const get = (pid: number): { kills: number; deaths: number; assists: number } => {
    let entry = kda.get(pid);
    if (entry === undefined) {
      entry = { kills: 0, deaths: 0, assists: 0 };
      kda.set(pid, entry);
    }
    return entry;
  };
  for (const k of kills) {
    if (k.t_ms >= atMs) break;
    get(k.victim_pid).deaths += 1;
    if (k.killer_pid !== null) get(k.killer_pid).kills += 1;
    for (let bit = 0; bit < 10; bit += 1) {
      if ((k.assist_mask & (1 << bit)) !== 0) get(bit + 1).assists += 1;
    }
  }
  return kda;
}

/** Values at game start, the anchor before the first snapshot. */
const SNAPSHOT_START: Readonly<Record<'level' | 'cs' | 'gold', number>> = {
  level: 1,
  cs: 0,
  gold: 500,
};

/**
 * Linear interpolation of a snapshot field at `atMs` (snapshots exist every
 * 5 minutes only). Before the first snapshot it starts from the game-start
 * value; after the last one it extends the last segment's slope. Null when
 * the participant has no usable snapshot for that field.
 */
export function interpolateSnapshot(
  snapshots: readonly HarnessSnapshotRow[] | undefined,
  field: 'level' | 'cs' | 'gold',
  atMs: number,
): number | null {
  const points: Array<[number, number]> = [[0, SNAPSHOT_START[field]]];
  for (const s of snapshots ?? []) {
    const value = s[field];
    if (value !== null) points.push([s.minute * 60_000, value]);
  }
  if (points.length < 2) return null;
  for (let i = 1; i < points.length; i += 1) {
    const [t1, v1] = points[i] ?? [0, 0];
    const [t0, v0] = points[i - 1] ?? [0, 0];
    if (atMs <= t1 || i === points.length - 1) {
      return t1 === t0 ? v1 : v0 + ((v1 - v0) * (atMs - t0)) / (t1 - t0);
    }
  }
  return null;
}

/** Decision records of one match (empty when the match is unusable). */
export function extractMatchDecisions(
  input: HarnessMatchInput,
  ctx: HarnessContext,
  stats: HarnessStats,
): DecisionRecord[] {
  stats.matches += 1;
  const pidByPuuid = new Map(input.pidRows.map((r) => [r.puuid, r.participant_id]));
  // Gap fill from item_events, as the aggregator does (B-106).
  for (const e of input.events) {
    if (!pidByPuuid.has(e.puuid)) pidByPuuid.set(e.puuid, e.participant_id);
  }
  const players = input.participants.map((p) => ({ ...p, pid: pidByPuuid.get(p.puuid) }));
  const teamSizes = new Map<number, number>();
  for (const p of players) teamSizes.set(p.teamId, (teamSizes.get(p.teamId) ?? 0) + 1);
  // Never invent a missing player: skip the whole match instead.
  if (
    players.length !== 10 ||
    teamSizes.size !== 2 ||
    [...teamSizes.values()].some((n) => n !== 5) ||
    players.some((p) => p.pid === undefined)
  ) {
    stats.matchesSkipped += 1;
    return [];
  }
  const byPid = [...players].sort((a, b) => (a.pid ?? 0) - (b.pid ?? 0));

  const eventsByPid = new Map<number, HarnessEventRow[]>();
  for (const e of input.events) {
    const list = eventsByPid.get(e.participant_id) ?? [];
    list.push(e);
    eventsByPid.set(e.participant_id, list);
  }
  const timelineByPid = new Map<number, ItemTimelineEvent[]>();
  for (const [pid, list] of eventsByPid) {
    list.sort((a, b) => a.ts_ms - b.ts_ms || a.seq - b.seq);
    timelineByPid.set(pid, list.map(toTimeline));
  }
  const kills = [...input.kills].sort((a, b) => a.t_ms - b.t_ms);
  const snapshotsByPid = new Map<number, HarnessSnapshotRow[]>();
  for (const s of input.snapshots) {
    const list = snapshotsByPid.get(s.participant_id) ?? [];
    list.push(s);
    snapshotsByPid.set(s.participant_id, list);
  }
  for (const list of snapshotsByPid.values()) list.sort((a, b) => a.minute - b.minute);
  const starterWindowMs = ctx.starterWindowSeconds * 1000;

  const records: DecisionRecord[] = [];
  for (const me of byPid) {
    const myPid = me.pid ?? 0;
    const myEvents = eventsByPid.get(myPid) ?? [];
    if (myEvents.length === 0) {
      stats.participantsNoEvents += 1;
      continue;
    }
    if (!ctx.roles.has(me.role)) continue;
    const allies = byPid.filter((p) => p.teamId === me.teamId && p.pid !== myPid);
    const enemies = byPid.filter((p) => p.teamId !== me.teamId);
    // Aggregator expert rule (D-022) as a flag, not a filter. The
    // aggregator's futureGames correction (games after its snapshot patch)
    // is ignored: the harness has no snapshot patch.
    const expert =
      me.championGames >= ctx.minChampGames ||
      (me.masteryPoints !== null && me.masteryPoints >= ctx.minMasteryPoints);

    let anchorIdx = -1;
    for (const c of completedPurchases(myEvents, me.role, ctx, stats)) {
      const prevAnchor = anchorIdx;
      anchorIdx = c.eventIdx;
      if (c.slot > MAX_SLOT) {
        stats.slotOver6Skipped += 1;
        continue;
      }
      let decisionIdx = -1;
      for (let i = prevAnchor + 1; i <= c.eventIdx; i += 1) {
        const ev = myEvents[i];
        if (ev !== undefined && ev.event_type === 'purchase' && ev.ts_ms > starterWindowMs) {
          decisionIdx = i;
          break;
        }
      }
      if (decisionIdx < 0) {
        stats.decisionFallbacks += 1;
        decisionIdx = c.eventIdx;
      }
      const bought = myEvents[c.eventIdx];
      const decision = myEvents[decisionIdx];
      if (bought === undefined || decision === undefined) continue;
      const atMs = decision.ts_ms;
      const kda = kdaAt(kills, atMs);
      const stateOf = (p: (typeof byPid)[number], isMe: boolean): PlayerState => {
        const pid = p.pid ?? 0;
        const timeline = timelineByPid.get(pid) ?? [];
        const prefix = isMe ? timeline.slice(0, decisionIdx) : timeline.filter((e) => e.ts < atMs);
        const k = kda.get(pid);
        const state: PlayerState = {
          championId: p.championId,
          kills: k?.kills ?? 0,
          deaths: k?.deaths ?? 0,
          assists: k?.assists ?? 0,
          items: inventoryOf(prefix),
        };
        const level = interpolateSnapshot(snapshotsByPid.get(pid), 'level', atMs);
        const cs = interpolateSnapshot(snapshotsByPid.get(pid), 'cs', atMs);
        if (level !== null) state.level = Math.min(18, Math.max(1, Math.round(level)));
        if (cs !== null) state.cs = Math.max(0, Math.round(cs));
        return state;
      };
      const earned = interpolateSnapshot(snapshotsByPid.get(myPid), 'gold', atMs);
      const goldEarned = earned === null ? null : Math.round(earned);
      if (goldEarned !== null) stats.recordsWithGoldEarned += 1;
      const lane = (p: (typeof byPid)[number]): LaneEntry => ({
        role: p.role,
        championId: p.championId,
      });
      records.push(
        decisionRecordSchema.parse({
          m: input.m,
          patch: input.patch,
          role: me.role,
          champ: me.championId,
          player: ctx.playerIndexOf(me.puuid),
          expert,
          win: me.win === 1,
          slot: c.slot,
          bought: bought.item_id,
          boughtAt: bought.ts_ms / 1000,
          decisionAt: atMs / 1000,
          goldEarned,
          rankScore: input.rankScore,
          state: {
            time: atMs / 1000,
            me: stateOf(me, true),
            allies: allies.map((p) => stateOf(p, false)),
            enemies: enemies.map((p) => stateOf(p, false)),
            goldDiff: decision.team_gold_diff,
            kills: decision.kills_diff,
          },
          lane: { allies: allies.map(lane), enemies: enemies.map(lane) },
        }),
      );
    }
  }
  stats.records += records.length;
  return records;
}

export interface HarnessMatchRow {
  matchId: string;
  patch: string;
  rankScore: number;
  m: number;
}

/** Prepared statements reading one match at a time (the DB is large). */
export function createMatchReader(db: Database.Database): {
  listMatches: (patches: readonly string[]) => HarnessMatchRow[];
  read: (row: HarnessMatchRow) => HarnessMatchInput;
} {
  const list = db.prepare(
    `SELECT x.match_id AS matchId, x.patch AS patch, x.avg_rank_score AS rankScore, x.m AS m
     FROM (SELECT match_id, patch, avg_rank_score,
                  ROW_NUMBER() OVER (ORDER BY match_id) - 1 AS m
           FROM matches) x
     WHERE x.patch IN (SELECT value FROM json_each(?))
       AND EXISTS (SELECT 1 FROM item_events e WHERE e.match_id = x.match_id)
     ORDER BY x.match_id`,
  );
  const participants = db.prepare(
    `SELECT puuid, team_id AS teamId, champion_id AS championId, role, win,
            champion_games AS championGames, mastery_points AS masteryPoints
     FROM participants WHERE match_id = ?`,
  );
  const pids = db.prepare(
    'SELECT participant_id, puuid FROM match_participant_ids WHERE match_id = ?',
  );
  const events = db.prepare(
    `SELECT participant_id, puuid, ts_ms, seq, event_type, item_id, before_id, after_id,
            team_gold_diff, kills_diff
     FROM item_events WHERE match_id = ? ORDER BY participant_id, ts_ms, seq`,
  );
  const kills = db.prepare(
    'SELECT t_ms, killer_pid, victim_pid, assist_mask FROM kill_events WHERE match_id = ? ORDER BY t_ms, seq',
  );
  const snapshots = db.prepare(
    // Pre-B-120 rows (position NULL) stored currentGold and lane minions only:
    // never read them as earned gold or as the game's creep score (B-189).
    `SELECT participant_id, minute, level,
            CASE WHEN position IS NULL THEN NULL ELSE gold END AS gold,
            CASE WHEN position IS NULL THEN NULL ELSE cs END AS cs
     FROM lane_snapshots WHERE match_id = ?`,
  );
  return {
    listMatches: (patches) => list.all(JSON.stringify(patches)) as HarnessMatchRow[],
    read: (row) => ({
      m: row.m,
      patch: row.patch,
      rankScore: row.rankScore,
      participants: participants.all(row.matchId) as HarnessParticipantRow[],
      pidRows: pids.all(row.matchId) as Array<{ participant_id: number; puuid: string }>,
      events: events.all(row.matchId) as HarnessEventRow[],
      kills: kills.all(row.matchId) as HarnessKillRow[],
      snapshots: snapshots.all(row.matchId) as HarnessSnapshotRow[],
    }),
  };
}

export interface RunItemHarnessOptions {
  patches: readonly string[];
  limitMatches?: number;
  onProgress?: (stats: HarnessStats, total: number) => void;
}

/**
 * Streams the selected patches match by match and hands every record to
 * `onRecord`. The run-local player index lives only in memory.
 */
export function runItemHarness(
  db: Database.Database,
  ctx: Omit<HarnessContext, 'playerIndexOf'>,
  options: RunItemHarnessOptions,
  onRecord: (record: DecisionRecord) => void,
): HarnessStats {
  const reader = createMatchReader(db);
  const playerIndex = new Map<string, number>();
  const fullCtx: HarnessContext = {
    ...ctx,
    playerIndexOf: (puuid) => {
      let idx = playerIndex.get(puuid);
      if (idx === undefined) {
        idx = playerIndex.size;
        playerIndex.set(puuid, idx);
      }
      return idx;
    },
  };
  const stats = newHarnessStats();
  const rows = reader.listMatches(options.patches);
  const selected = options.limitMatches === undefined ? rows : rows.slice(0, options.limitMatches);
  for (const row of selected) {
    for (const record of extractMatchDecisions(reader.read(row), fullCtx, stats)) {
      onRecord(record);
    }
    options.onProgress?.(stats, selected.length);
  }
  return stats;
}
