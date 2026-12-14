/**
 * Calibration aid for the draft item model (D-177): how often its top three
 * meet what players of a champion actually build. It reads an export
 * directory, so it needs no database. Agreement is not correctness, but a low
 * figure says where the priors are wrong.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { mostBoughtItems, recommendDraftItems } from '@draftorb/engine';
import {
  championProfilesSchema,
  itemBuildExportSchema,
  itemShopSchema,
  itemsMapSchema,
  type PlayerState,
  type Role,
} from '@draftorb/shared';

export interface RoleAgreement {
  readonly role: Role;
  readonly champions: number;
  /** Mean share of the model's top three found in the five most bought. */
  readonly agreement: number;
}

const json = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8')) as unknown;

const player = (championId: number): PlayerState => ({
  championId,
  items: [],
  kills: 0,
  deaths: 0,
  assists: 0,
  level: 11,
});

export function itemModelReport(patchDir: string): RoleAgreement[] {
  const shop = itemShopSchema.parse(json(join(patchDir, 'item-shop.json')));
  const profiles = championProfilesSchema.parse(json(join(patchDir, 'champion-profiles.json')));
  const items = itemsMapSchema.parse(json(join(patchDir, 'items.json')));
  const finished = (id: number) => shop.items[String(id)]?.kind === 'legendary';
  const report: RoleAgreement[] = [];

  for (const role of ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'] as const) {
    const dir = join(patchDir, 'roles', role, 'builds');
    if (!existsSync(dir)) continue;
    const scores: number[] = [];
    for (const file of readdirSync(dir).sort()) {
      const build = itemBuildExportSchema.parse(json(join(dir, file)));
      const bought = [1, 2, 3]
        .flatMap((slot) => mostBoughtItems(build, slot, [], 20))
        .filter((item) => finished(item.itemId))
        .sort((a, b) => b.share - a.share)
        .map((item) => item.itemId);
      const top = [...new Set(bought)].slice(0, 5);
      if (top.length < 3) continue;
      // A neutral game: no kills, no items, one of each typical enemy unknown.
      const picks = recommendDraftItems({
        state: { time: 900, me: player(build.championId), allies: [], enemies: [] },
        shop,
        profiles,
        items,
        role,
      }).picks;
      scores.push(picks.filter((p) => top.includes(p.itemId)).length / 3);
    }
    if (scores.length === 0) continue;
    report.push({
      role,
      champions: scores.length,
      agreement: scores.reduce((s, v) => s + v, 0) / scores.length,
    });
  }
  return report;
}
