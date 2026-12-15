/**
 * @draftorb/etl — Item model report on replayed shop decisions (D-177).
 *
 * Asks the item model what it would suggest at each recorded shop decision
 * (`decisions-<patch>.jsonl`, see `extract.ts`) and compares with the item
 * the player bought, per role and per legendary slot. Slots count finished
 * (`legendary`) items owned before the decision, so basic boots do not shift
 * them. The model sees what the live game exposes: no team gold difference,
 * no gold in hand (both are stripped from the replayed state).
 *
 * Metrics, per role x slot:
 * - top1 / top3: share of decisions whose bought item is the model's first /
 *   among its first three.
 * - mrr: mean reciprocal rank of the bought item in the model's full ranking.
 * - popular top3: the same top3 for the reference "most bought for this
 *   champion and role at this slot in the training patches" (backed off to
 *   the role when the champion has fewer than `minChampionDecisions`), so a
 *   number is readable against what plain popularity already achieves.
 * - even top3: top3 restricted to decisions where neither the team kill
 *   difference nor the item-gold difference is large (neutral contexts).
 *
 * Agreement with players is not correctness: players copy each other and
 * their purchases depend on things the model cannot see. A low figure says
 * where the model is wrong; a high one does not prove it right.
 */

import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

import type { ItemShop, Role } from '@draftorb/shared';

import { decisionRecordSchema, type DecisionRecord } from './types';

/** Full ranking of finished items, best first, for one decision. */
export type RankLegendaries = (record: DecisionRecord) => readonly number[];

export interface SlotMetrics {
  readonly role: Role;
  readonly slot: number;
  readonly n: number;
  readonly top1: number;
  readonly top3: number;
  readonly mrr: number;
  readonly popularTop3: number;
  readonly evenN: number;
  readonly evenTop3: number;
}

export interface ReportOptions {
  /** Most decisions evaluated per role x slot (deterministic sample). */
  readonly perCell: number;
  readonly maxSlot: number;
  readonly minChampionDecisions: number;
}

export const DEFAULT_REPORT_OPTIONS: ReportOptions = {
  perCell: 400,
  maxSlot: 5,
  minChampionDecisions: 30,
};

/** Finished items owned before the decision, plus one. */
export function legendarySlot(record: DecisionRecord, shop: ItemShop): number {
  return (
    record.state.me.items.filter((id) => shop.items[String(id)]?.kind === 'legendary').length + 1
  );
}

export function isLegendaryDecision(record: DecisionRecord, shop: ItemShop): boolean {
  return shop.items[String(record.bought)]?.kind === 'legendary';
}

/** Stable pseudo-random key for sampling (no Math.random). */
function sampleKey(record: DecisionRecord): number {
  let h = 2166136261;
  for (const v of [record.m, record.player, record.slot, Math.round(record.decisionAt)]) {
    h ^= v;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** Streams every decision record of some patches. */
export async function* readDecisions(
  dir: string,
  patches: readonly string[],
): AsyncGenerator<DecisionRecord> {
  for (const patch of patches) {
    const path = join(dir, `decisions-${patch}.jsonl`);
    if (!existsSync(path)) throw new Error(`No decision file ${path}; run pnpm etl item-harness`);
    const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
    for await (const line of lines) {
      if (line.trim() === '') continue;
      yield decisionRecordSchema.parse(JSON.parse(line));
    }
  }
}

/** Reads the legendary decisions of some patches, grouped by role and slot. */
export async function loadDecisions(
  dir: string,
  patches: readonly string[],
  shop: ItemShop,
  maxSlot: number,
  keep: (record: DecisionRecord) => void = () => undefined,
): Promise<Map<string, DecisionRecord[]>> {
  const cells = new Map<string, DecisionRecord[]>();
  for await (const record of readDecisions(dir, patches)) {
    keep(record);
    if (!isLegendaryDecision(record, shop)) continue;
    const slot = Math.min(maxSlot, legendarySlot(record, shop));
    const key = `${record.role}|${String(slot)}`;
    const list = cells.get(key) ?? [];
    list.push(record);
    cells.set(key, list);
  }
  return cells;
}

/** Deterministic sample of at most `n` records. */
export function sample(records: readonly DecisionRecord[], n: number): DecisionRecord[] {
  if (records.length <= n) return [...records];
  return [...records].sort((a, b) => sampleKey(a) - sampleKey(b)).slice(0, n);
}

/** Most bought finished items per champion x role x slot, and per role x slot. */
export function popularity(cells: ReadonlyMap<string, readonly DecisionRecord[]>): {
  rank: (record: DecisionRecord, slot: number, minChampion: number) => number[];
} {
  const byRole = new Map<string, Map<number, number>>();
  const byChampion = new Map<string, Map<number, number>>();
  const add = (map: Map<string, Map<number, number>>, key: string, item: number): void => {
    const counts = map.get(key) ?? new Map<number, number>();
    counts.set(item, (counts.get(item) ?? 0) + 1);
    map.set(key, counts);
  };
  for (const [key, records] of cells) {
    for (const r of records) {
      add(byRole, key, r.bought);
      add(byChampion, `${key}|${String(r.champ)}`, r.bought);
    }
  }
  const ordered = (counts: Map<number, number> | undefined): number[] =>
    [...(counts ?? new Map<number, number>())]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .map(([id]) => id);
  return {
    rank: (record, slot, minChampion) => {
      const key = `${record.role}|${String(slot)}`;
      const champion = byChampion.get(`${key}|${String(record.champ)}`);
      const total = [...(champion?.values() ?? [])].reduce((s, v) => s + v, 0);
      const own = total >= minChampion ? ordered(champion) : [];
      return [...new Set([...own, ...ordered(byRole.get(key))])];
    },
  };
}

/** Item gold of a list of players (catalog `goldTotal`), for the even filter. */
export type ItemGold = (items: readonly number[]) => number;

/**
 * Neither the kill gap (at most 3) nor the visible item-gold gap (at most 8 %
 * of a team's item gold, and at least 1,000 gold) is large.
 */
export function isEven(record: DecisionRecord, itemGold: ItemGold): boolean {
  const mine = [record.state.me, ...record.state.allies].reduce((s, p) => s + itemGold(p.items), 0);
  const theirs = record.state.enemies.reduce((s, p) => s + itemGold(p.items), 0);
  const tolerance = Math.max(1000, 0.08 * ((mine + theirs) / 2));
  return Math.abs(record.state.kills ?? 0) <= 3 && Math.abs(mine - theirs) <= tolerance;
}

export function evaluateCell(
  role: Role,
  slot: number,
  records: readonly DecisionRecord[],
  rank: RankLegendaries,
  popular: (record: DecisionRecord) => readonly number[],
  itemGold: ItemGold,
): SlotMetrics {
  let top1 = 0;
  let top3 = 0;
  let mrr = 0;
  let popularTop3 = 0;
  let evenN = 0;
  let evenTop3 = 0;
  for (const record of records) {
    const ranking = rank(record);
    const at = ranking.indexOf(record.bought);
    if (at === 0) top1 += 1;
    if (at >= 0 && at < 3) top3 += 1;
    if (at >= 0) mrr += 1 / (at + 1);
    if (popular(record).slice(0, 3).includes(record.bought)) popularTop3 += 1;
    if (isEven(record, itemGold)) {
      evenN += 1;
      if (at >= 0 && at < 3) evenTop3 += 1;
    }
  }
  const n = records.length;
  const share = (v: number, d: number): number => (d === 0 ? 0 : v / d);
  return {
    role,
    slot,
    n,
    top1: share(top1, n),
    top3: share(top3, n),
    mrr: share(mrr, n),
    popularTop3: share(popularTop3, n),
    evenN,
    evenTop3: share(evenTop3, evenN),
  };
}

export function formatMetrics(rows: readonly SlotMetrics[]): string {
  const pct = (v: number): string => `${(v * 100).toFixed(1).padStart(5)}%`;
  const lines = [
    'role     slot     n   top1   top3    mrr  pop.top3  evenN even.top3',
    ...rows.map(
      (r) =>
        `${r.role.padEnd(8)} ${String(r.slot).padStart(4)} ${String(r.n).padStart(5)} ${pct(r.top1)} ${pct(r.top3)} ${r.mrr.toFixed(3).padStart(6)}    ${pct(r.popularTop3)} ${String(r.evenN).padStart(5)}    ${pct(r.evenTop3)}`,
    ),
  ];
  return lines.join('\n');
}
