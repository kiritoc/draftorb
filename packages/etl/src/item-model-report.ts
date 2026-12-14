/**
 * Calibration report for the draft item model (D-177): replays recorded shop
 * decisions (`pnpm etl item-harness`) through the model and compares its
 * ranking with the item bought, per role and legendary slot. Needs the
 * export directory of the patch (catalog, shop, profiles) and the decision
 * files; it never reads the database. See `item-harness/report.ts`.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

import {
  DEFAULT_CONFIG,
  DEFAULT_DRAFT_ITEM_CONFIG,
  profileOf,
  recommendDraftItems,
  type DraftItemConfig,
} from '@draftorb/engine';
import {
  championProfilesSchema,
  championTagsMapSchema,
  itemClassesExportSchema,
  itemShopSchema,
  itemsMapSchema,
  type ChampionProfiles,
  type ChampionTagsMap,
  type ItemClassesExport,
  type ItemPriorsExport,
  type ItemShop,
  type ItemsMap,
  type Role,
} from '@draftorb/shared';

import {
  DEFAULT_REPORT_OPTIONS,
  evaluateCell,
  loadDecisions,
  popularity,
  sample,
  type RankLegendaries,
  type ReportOptions,
  type SlotMetrics,
} from './item-harness/report';
import { buildItemPriors, engineContextOf } from './item-harness/priors';
import type { DecisionRecord } from './item-harness/types';

const json = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8')) as unknown;

export interface ModelData {
  readonly shop: ItemShop;
  readonly profiles: ChampionProfiles;
  readonly items: ItemsMap;
  readonly itemClasses: ItemClassesExport;
  readonly championTags?: ChampionTagsMap;
}

export function loadModelData(patchDir: string, championTagsPath?: string): ModelData {
  return {
    shop: itemShopSchema.parse(json(join(patchDir, 'item-shop.json'))),
    profiles: championProfilesSchema.parse(json(join(patchDir, 'champion-profiles.json'))),
    items: itemsMapSchema.parse(json(join(patchDir, 'items.json'))),
    itemClasses: itemClassesExportSchema.parse(json(join(patchDir, 'item-classes.json'))),
    ...(championTagsPath !== undefined
      ? { championTags: championTagsMapSchema.parse(json(championTagsPath)) }
      : {}),
  };
}

/** The state the live game would give: no team gold difference. */
function liveState(record: DecisionRecord): DecisionRecord['state'] {
  const { goldDiff: _hidden, ...state } = record.state;
  return state;
}

/** The engine's draft item model as a full legendary ranking. */
export function draftModelRanker(
  data: ModelData,
  priors: ReadonlyMap<Role, ItemPriorsExport> = new Map(),
  config: DraftItemConfig = DEFAULT_DRAFT_ITEM_CONFIG,
): RankLegendaries {
  const quest = Object.entries(data.itemClasses.items)
    .filter(([, c]) => c.cls === 'quest_line')
    .map(([id]) => Number(id));
  const full = { ...config, topItems: 1000 };
  return (record) => {
    const prior = priors.get(record.role);
    return recommendDraftItems({
      state: liveState(record),
      shop: data.shop,
      profiles: data.profiles,
      items: data.items,
      role: record.role,
      lane: record.lane,
      exclude: quest,
      stage: 'finished',
      config: full,
      ...(prior !== undefined ? { priors: prior } : {}),
      ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
    }).picks.map((p) => p.itemId);
  };
}

/** Priors per role from the training decisions, as the export builds them. */
export function trainingPriors(
  data: ModelData,
  records: readonly DecisionRecord[],
  roles: readonly Role[],
  patches: readonly string[],
  /** D-022 expert rule (the export's setting); false = all players, same D-102 gate. */
  expertOnly = true,
): Map<Role, ItemPriorsExport> {
  const classOf = (id: number) => profileOf(data.profiles, data.championTags, id).class;
  return new Map(
    roles.map((role) => [
      role,
      buildItemPriors(records, {
        shop: data.shop,
        classOf,
        contextOf: engineContextOf(data),
        patch: data.shop.patch,
        patches,
        role,
        cap: DEFAULT_CONFIG.evidencePlayerWeightCap,
        minPlayers: DEFAULT_CONFIG.evidenceMinDistinctPlayers,
        expertOnly,
      }),
    ]),
  );
}

export interface ItemModelReport {
  readonly rows: readonly SlotMetrics[];
  readonly msPerDecision: number;
}

export async function itemModelReport(input: {
  readonly data: ModelData;
  readonly harnessDir: string;
  readonly trainPatches: readonly string[];
  readonly testPatches: readonly string[];
  readonly roles: readonly Role[];
  readonly rank?: RankLegendaries;
  /** Use the observed order of the training patches as the prior (default true). */
  readonly withPriors?: boolean;
  /** Priors from all players instead of experts only (owner question, D-177). */
  readonly allPlayerPriors?: boolean;
  /** Score only the decisions of experts. */
  readonly expertTestOnly?: boolean;
  readonly config?: DraftItemConfig;
  readonly options?: ReportOptions;
}): Promise<ItemModelReport> {
  const options = input.options ?? DEFAULT_REPORT_OPTIONS;
  const trainRecords: DecisionRecord[] = [];
  const train = await loadDecisions(
    input.harnessDir,
    input.trainPatches,
    input.data.shop,
    options.maxSlot,
    (r) => {
      if (input.roles.includes(r.role)) trainRecords.push(r);
    },
  );
  const test = await loadDecisions(
    input.harnessDir,
    input.testPatches,
    input.data.shop,
    options.maxSlot,
  );
  const popular = popularity(train);
  const priors =
    input.withPriors === false
      ? new Map<Role, ItemPriorsExport>()
      : trainingPriors(
          input.data,
          trainRecords,
          input.roles,
          input.trainPatches,
          input.allPlayerPriors !== true,
        );
  const rank = input.rank ?? draftModelRanker(input.data, priors, input.config);
  const itemGold = (ids: readonly number[]): number =>
    ids.reduce((s, id) => s + (input.data.items[String(id)]?.goldTotal ?? 0), 0);
  const rows: SlotMetrics[] = [];
  let calls = 0;
  let ms = 0;
  for (const role of input.roles) {
    for (let slot = 1; slot <= options.maxSlot; slot += 1) {
      const records = sample(
        (test.get(`${role}|${String(slot)}`) ?? []).filter(
          (r) => !(input.expertTestOnly ?? false) || r.expert,
        ),
        options.perCell,
      );
      if (records.length === 0) continue;
      const start = performance.now();
      rows.push(
        evaluateCell(
          role,
          slot,
          records,
          rank,
          (r) => popular.rank(r, slot, options.minChampionDecisions),
          itemGold,
        ),
      );
      ms += performance.now() - start;
      calls += records.length;
    }
  }
  return { rows, msPerDecision: calls === 0 ? 0 : ms / calls };
}
