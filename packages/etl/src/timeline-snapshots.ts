/**
 * @draftorb/etl — Lane snapshot extraction (Prompt-2 Phase 2).
 *
 * Picks, for each target minute, the first timeline frame at-or-after that
 * minute (frame timestamps are not exactly on the minute — Phase 0 payload
 * check) and records each participant's level, total gold, XP, CS (lane
 * minions plus jungle monsters) and `"x,y"` position (B-120). Matches
 * without participantFrames (early surrender, remake) yield no rows.
 */

import type { RiotMatchTimeline } from './riot';

export const LANE_SNAPSHOT_MINUTES = [5, 10, 15, 20, 25] as const;

export interface LaneSnapshotRow {
  readonly participant_id: number;
  readonly minute: number;
  readonly ts_ms: number;
  readonly position: string | null;
  readonly level: number | null;
  readonly gold: number | null;
  readonly xp: number | null;
  readonly cs: number | null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Real frames carry `{ x, y }` map coordinates; stored as `"x,y"` (B-120). */
function position(value: unknown): string | null {
  if (value !== null && typeof value === 'object') {
    const { x, y } = value as { x?: unknown; y?: unknown };
    const px = num(x);
    const py = num(y);
    return px === null || py === null ? null : `${px},${py}`;
  }
  return str(value);
}

/** Lane minions plus jungle monsters when both are reported (B-120). */
function creepScore(minions: unknown, jungle: unknown): number | null {
  const m = num(minions);
  const j = num(jungle);
  return m !== null && j !== null ? m + j : m;
}

/**
 * Extracts lane snapshots from a match-v5 timeline. Pure: no I/O.
 */
export function extractLaneSnapshots(timeline: RiotMatchTimeline): LaneSnapshotRow[] {
  const frames = [...timeline.info.frames]
    .filter((f) => f.timestamp !== undefined && f.participantFrames !== undefined)
    .sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
  if (frames.length === 0) return [];

  const rows: LaneSnapshotRow[] = [];
  for (const minute of LANE_SNAPSHOT_MINUTES) {
    const target = minute * 60_000;
    const frame = frames.find((f) => (f.timestamp ?? 0) >= target);
    if (frame === undefined || frame.participantFrames === undefined) continue;
    const ts = frame.timestamp ?? 0;
    for (const [key, value] of Object.entries(frame.participantFrames)) {
      const participantId = num(value?.participantId) ?? Number(key);
      if (!Number.isInteger(participantId) || participantId <= 0) continue;
      rows.push({
        participant_id: participantId,
        minute,
        ts_ms: ts,
        position: position(value?.position),
        level: num(value?.level),
        // Gold earned; unspent `currentGold` only when `totalGold` is absent.
        gold: num(value?.totalGold) ?? num(value?.currentGold),
        xp: num(value?.xp),
        cs: creepScore(value?.minionsKilled, value?.jungleMinionsKilled),
      });
    }
  }
  return rows;
}
