/**
 * @draftorb/etl — JSON export orchestration.
 *
 * Reads the aggregated SQLite tables and writes the versioned, role-keyed JSON
 * layout described in DATA_MODEL.md §Exported JSON, plus `manifest.json`.
 * Pure file-content building lives in the sibling modules; all filesystem /
 * `node:` IO, hashing, and size checks live in `./io.js`. The public entry
 * point remains `exportJson` (re-exported here), so `./export` keeps resolving
 * to this module.
 *
 * Read-only: never writes to SQLite. Run `pnpm etl aggregate` first, then
 * `pnpm etl export` to materialize the tables as JSON.
 */

import type Database from 'better-sqlite3';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_CONFIG, MINIMAL_ROLES, type RankWeightingConfig } from '@draftorb/engine';
import {
  LATEST_SCHEMA_VERSION,
  championTagsMapSchema,
  itemClassesExportSchema,
  stateScaleExportSchema,
  manifestSchema,
  manifestSchemaV4,
  manifestSchemaV5,
  manifestSchemaV6,
  manifestSchemaV7,
  manifestSchemaV8,
  manifestSchemaV9,
  type ChampionTagsMap,
  type Latest,
  type Manifest,
  type Role,
  latestSchema,
} from '@draftorb/shared';
import { latestPatch, PATCH_PATTERN } from '../aggregate';
import { readAggregateSnapshotState } from '../aggregate-meta';
import { RANKED_SOLO_QUEUE_ID } from '../matches';
import { comparePatches } from '../matches-store';
import { defaultManualDataDir, defaultPublicDataDir } from '../config/paths';
import { loadItemClasses } from '../item-classes';
import { buildManifest } from './manifest.js';
import { buildRuneFiles } from './runes.js';
import { buildItemPriorFiles } from './item-priors.js';
import { buildBuildFiles } from './builds.js';
import { buildSummonerFiles, type SummonerCtxRow as SummonerExportRow } from './summoners.js';
import { buildStarterFiles, type StarterCtxRow as StarterExportRow } from './starters.js';
import {
  buildTableFile,
  TABLE_SPECS,
  type AllyPairRow,
  type BaselineRow,
  type EnemyPairRow,
  type LaneFullRow,
  type LaneVsRow,
} from './role-tables.js';
import { roleProbFile, type RoleProbRow } from './role-prob.js';
import { pickRateFile, pickRateSamplesFile } from './pick-rate.js';
import type { ItemBuildRow } from './builds.js';
import type { RuneCtxRow } from './runes.js';
import {
  MAX_FILE_BYTES,
  type ExportFile,
  cleanupStaleExportDirs,
  createTempDir,
  oversizeWarning,
  publishTempDir,
  readStaticCatalogs,
  removeTempDir,
  STATIC_CATALOG_FILES,
  writeFile,
  writeFileAtomic,
} from './io.js';

/** Roles exported with the full role directory (D-097): SUPPORT, TOP and
 *  JUNGLE. ADC/MID (`MINIMAL_ROLES`, engine config) get `baseline.json` only —
 *  champion-level statistics, no pair/lane/rune/build files (BL-024). */
export const EXPORT_ROLES: readonly Role[] = ['SUPPORT', 'TOP', 'JUNGLE'];

export interface ExportOptions {
  config?: RankWeightingConfig;
  patch?: string;
  publicDir?: string;
  roles?: readonly Role[];
  maxFileBytes?: number;
  now?: () => Date;
  region?: string;
  /** @internal Runs after each file has been written to the temporary export. */
  hooks?: { afterWrite?(relativePath: string): void };
}

export interface ExportResult {
  patch: string;
  manifest: Manifest;
  files: ExportFile[];
  warnings: string[];
  skippedRunePages: number;
  /** Path of the written `latest.json`, or null when the pointer was left untouched. */
  latestPath: string | null;
}

/** Typed wrapper around `db.prepare(sql).all()` so query results are never
 *  cast with `as` at the call site. This is the project's single typed
 *  `all<T>()` helper for query results. */
function all<T>(db: Database.Database, sql: string, params: readonly unknown[] = []): T[] {
  const statement = db.prepare(sql);
  return (params.length === 0 ? statement.all() : statement.all(...params)) as T[];
}

/** Published manifest shapes the pointer guard accepts, newest first: the
 *  current schema, then the frozen v9 layout from before the BL-062 v10
 *  `queueId` bump, then the frozen v8 layout from before the BL-043b v9
 *  bump, then the frozen v7 layout from before the BL-031a v8 bump, then
 *  the frozen v6 layout from before the BL-052 v7 bump, then the frozen v5
 *  layout from before the BL-013a v6 bump, then the frozen v4 layout from
 *  before the BL-024 v5 bump. */
const PUBLISHED_MANIFEST_SCHEMAS = [
  manifestSchema,
  manifestSchemaV9,
  manifestSchemaV8,
  manifestSchemaV7,
  manifestSchemaV6,
  manifestSchemaV5,
  manifestSchemaV4,
] as const;

/** Latest-patch pointer already published in `publicDir`, or undefined when
 *  `latest.json` is absent or does not validate against latestSchema.
 *  `intact` is true only when the manifest the pointer references exists,
 *  validates against a known manifest schema, and names the same patch: a
 *  dangling or malformed pointer (e.g. after a partial restore) must not
 *  block recovery exports. */
function readPublishedPointer(publicDir: string): { patch: string; intact: boolean } | undefined {
  const latestPath = join(publicDir, 'latest.json');
  if (!existsSync(latestPath)) {
    return undefined;
  }
  let latest: Latest;
  try {
    const parsed = latestSchema.safeParse(JSON.parse(readFileSync(latestPath, 'utf8')));
    if (!parsed.success) {
      return undefined;
    }
    latest = parsed.data;
  } catch {
    return undefined;
  }
  const manifestPath = join(publicDir, latest.manifest);
  let intact = false;
  try {
    if (existsSync(manifestPath)) {
      const json: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
      for (const schema of PUBLISHED_MANIFEST_SCHEMAS) {
        const manifest = schema.safeParse(json);
        if (manifest.success) {
          intact = manifest.data.patch === latest.patch;
          break;
        }
      }
    }
  } catch {
    intact = false;
  }
  return { patch: latest.patch, intact };
}

export function exportJson(db: Database.Database, options: ExportOptions = {}): ExportResult {
  const config = options.config ?? DEFAULT_CONFIG;
  // C6: the invariant is enforced by the engine's rankWeightingConfigSchema;
  // assert it explicitly here so programmatic misuse throws a clear error
  // (exportJson keeps its plain Error, distinct from the CLI's UsageError).
  if (config.exportMinGames > config.minGames) {
    throw new Error(
      `exportMinGames (${config.exportMinGames}) must be <= minGames (${config.minGames})`,
    );
  }
  const exportMinGames = config.exportMinGames;
  const roles = options.roles ?? [...EXPORT_ROLES, ...MINIMAL_ROLES];
  const minimalRoles = roles.filter((role) => MINIMAL_ROLES.includes(role));
  const fullLayoutRoles = roles.filter((role) => !MINIMAL_ROLES.includes(role));
  const maxFileBytes = options.maxFileBytes ?? MAX_FILE_BYTES;
  const now = options.now ?? (() => new Date());

  if (options.patch !== undefined && !PATCH_PATTERN.test(options.patch)) {
    throw new Error(`Invalid patch "${options.patch}". Expected a format like "16.21".`);
  }

  const dbLatestPatch = latestPatch(db);
  const targetPatch = options.patch ?? dbLatestPatch;
  if (targetPatch === undefined) {
    throw new Error(
      'No patch found in the database; nothing to export. Run `pnpm etl matches` first.',
    );
  }
  const warnings: string[] = [];
  // Aggregate tables carry no patch column: the snapshot recorded by
  // `pnpm etl aggregate` says which patch they were computed for (B-134).
  const snapshotRead = readAggregateSnapshotState(db);
  const snapshotMeta = snapshotRead.state === 'ok' ? snapshotRead.meta : undefined;
  if (snapshotRead.state === 'invalid') {
    warnings.push(
      'export: the stored aggregate snapshot is not a valid patch-meta record; patch-meta.json omitted (run `pnpm etl aggregate`)',
    );
  }
  if (typeof snapshotMeta?.patch === 'string' && snapshotMeta.patch !== targetPatch) {
    warnings.push(
      `export: aggregates were computed for patch ${snapshotMeta.patch} but are exported as ${targetPatch}; ` +
        'run `pnpm etl aggregate` for the target patch first',
    );
  }
  if (dbLatestPatch !== undefined && targetPatch !== dbLatestPatch) {
    warnings.push(
      `export: requested patch ${targetPatch} differs from the latest patch in the database (${dbLatestPatch}); ` +
        'aggregate tables are not patch-scoped, so exported data reflects the last `pnpm etl aggregate` run',
    );
  }

  const publicDir = options.publicDir ?? process.env.DRAFTORB_PUBLIC_DIR ?? defaultPublicDataDir();
  cleanupStaleExportDirs(publicDir, targetPatch);
  const sourcePatchDir = join(publicDir, targetPatch);
  const roleSnapshots = ['champions.bootstrap.json', 'champions.derived.json']
    .filter((name) => existsSync(join(sourcePatchDir, name)))
    .map((name) => ({
      relativePath: name,
      content: readFileSync(join(sourcePatchDir, name), 'utf8'),
    }));

  // --- Query all aggregated tables (typed, ordered) ---
  const roleProbRows = all<RoleProbRow>(
    db,
    `SELECT champion_id AS championId, role AS role, games_w AS gamesW, games_w2 AS gamesW2, prob AS prob
     FROM role_prob ORDER BY champion_id, role`,
  );

  const baselineRows = all<BaselineRow>(db, TABLE_SPECS[0].sql);
  const allyPairRows = all<AllyPairRow>(db, TABLE_SPECS[1].sql);
  const enemyPairRows = all<EnemyPairRow>(db, TABLE_SPECS[2].sql);
  const laneVsRows = all<LaneVsRow>(db, TABLE_SPECS[3].sql);
  const laneFullRows = all<LaneFullRow>(db, TABLE_SPECS[4].sql);

  const runeRows = all<RuneCtxRow>(
    db,
    `SELECT champion_id AS championId, my_role AS myRole, rank_bucket AS rankBucket,
           context_key AS contextKey, context_level AS contextLevel,
           perks_hash AS perksHash, perks_json AS perksJson,
           wins_w AS winsW, games_w AS gamesW, games_w2 AS gamesW2, players AS players
     FROM rune_ctx ORDER BY champion_id, my_role, rank_bucket, context_key, context_level`,
  );

  const summonerRows = all<SummonerExportRow>(
    db,
    `SELECT champion_id AS championId, my_role AS myRole, rank_bucket AS rankBucket,
           context_key AS contextKey, context_level AS contextLevel,
           spell_pair AS spellPair,
           wins_w AS winsW, games_w AS gamesW, games_w2 AS gamesW2, players AS players
     FROM summoner_ctx ORDER BY champion_id, my_role, rank_bucket, context_key, context_level`,
  );

  const starterRows = all<StarterExportRow>(
    db,
    `SELECT champion_id AS championId, my_role AS myRole, rank_bucket AS rankBucket,
           context_key AS contextKey, context_level AS contextLevel,
           bundle_key AS bundleKey,
           wins_w AS winsW, games_w AS gamesW, games_w2 AS gamesW2, players AS players
     FROM starter_ctx ORDER BY champion_id, my_role, rank_bucket, context_key, context_level`,
  );

  const buildRows = all<ItemBuildRow & { decisionKind: string }>(
    db,
    `SELECT champion_id AS championId, my_role AS myRole, slot_idx AS slotIdx,
           time_bucket AS timeBucket, state_bucket AS stateBucket,
           profile_key AS profileKey, lane_key AS laneKey,
           decision_kind AS decisionKind,
           item_id AS itemId, wins_w AS winsW, games_w AS gamesW, games_w2 AS gamesW2,
           players AS players
     FROM item_build ORDER BY champion_id, my_role, slot_idx, time_bucket, state_bucket, profile_key, lane_key`,
  );
  // Path rows (quest rewards, jungle pet upgrades) export to build-paths/,
  // kept out of the item pick-share files (D-082/D-086).
  const itemBuildRows = buildRows.filter((r) => r.decisionKind !== 'path');
  const pathBuildRows = buildRows.filter((r) => r.decisionKind === 'path');

  // Champion tags for the lane-archetype backoff field (D-086).
  let championTags: ChampionTagsMap | undefined;
  try {
    championTags = championTagsMapSchema.parse(
      JSON.parse(readFileSync(join(defaultManualDataDir(), 'champion-tags.json'), 'utf8')),
    );
  } catch {
    warnings.push('export: champion-tags.json unavailable; laneArch fields omitted');
  }

  // --- Region (C5) ---
  const platformRows = all<{ platform: string }>(
    db,
    `SELECT DISTINCT platform AS platform FROM matches ORDER BY platform`,
  );
  const first = platformRows[0];
  const region = options.region ?? first?.platform ?? 'euw1';
  // Aggregates are never filtered by platform, so warn whenever data is mixed,
  // including when --region is given explicitly.
  if (platformRows.length > 1 && first !== undefined) {
    const label =
      options.region !== undefined
        ? `labelled as ${region}`
        : `using alphabetically first ${first.platform}`;
    warnings.push(
      `export: database contains ${platformRows.length} platforms (` +
        `${platformRows.map((r) => r.platform).join(', ')}); ${label}; aggregates combine all platforms`,
    );
  }

  // --- Queue identity (BL-062, D-141, archived Data Policies B3) ---
  // Aggregates are never filtered by queue_id either, so the manifest labels
  // the queue the same way `region` labels the platform: the stored queue
  // when unambiguous, the lowest queue_id when mixed, with a warning.
  const queueRows = all<{ queueId: number }>(
    db,
    `SELECT DISTINCT queue_id AS queueId FROM matches ORDER BY queue_id`,
  );
  const firstQueue = queueRows[0];
  const queueId = firstQueue?.queueId ?? RANKED_SOLO_QUEUE_ID;
  if (queueRows.length > 1 && firstQueue !== undefined) {
    warnings.push(
      `export: database contains ${queueRows.length} queues (` +
        `${queueRows.map((r) => r.queueId).join(', ')}); labelled as ${queueId}; aggregates combine all queues`,
    );
  }

  // --- Build file contents (compact JSON for data files; manifest uses null, 2) ---
  const filesToWrite: Array<{ relativePath: string; content: string }> = [];

  filesToWrite.push(roleProbFile(roleProbRows, exportMinGames));
  filesToWrite.push(pickRateFile(roleProbRows, exportMinGames));
  filesToWrite.push(pickRateSamplesFile(roleProbRows, exportMinGames));

  for (const role of roles) {
    filesToWrite.push(buildTableFile(TABLE_SPECS[0], baselineRows, role, exportMinGames));
    if (minimalRoles.includes(role)) continue;
    filesToWrite.push(
      buildTableFile(TABLE_SPECS[1], allyPairRows, role, exportMinGames),
      buildTableFile(TABLE_SPECS[2], enemyPairRows, role, exportMinGames),
      buildTableFile(TABLE_SPECS[3], laneVsRows, role, exportMinGames),
      buildTableFile(TABLE_SPECS[4], laneFullRows, role, exportMinGames),
    );
  }

  const runeResult = buildRuneFiles(
    runeRows,
    fullLayoutRoles,
    exportMinGames,
    config.evidenceMinDistinctPlayers,
  );
  filesToWrite.push(...runeResult.files);
  const skippedRunePages = runeResult.skippedRunePages;
  if (skippedRunePages > 0) {
    warnings.push(
      `export: skipped ${skippedRunePages} rune page(s) with unparseable or invalid perks_json`,
    );
  }

  const summonerResult = buildSummonerFiles(
    summonerRows,
    fullLayoutRoles,
    exportMinGames,
    config.evidenceMinDistinctPlayers,
  );
  filesToWrite.push(...summonerResult.files);
  if (summonerResult.skippedSpellPairs > 0) {
    warnings.push(
      `export: skipped ${summonerResult.skippedSpellPairs} summoner row(s) with malformed spell_pair`,
    );
  }

  const starterResult = buildStarterFiles(
    starterRows,
    fullLayoutRoles,
    exportMinGames,
    config.evidenceMinDistinctPlayers,
  );
  filesToWrite.push(...starterResult.files);
  if (starterResult.skippedBundles > 0) {
    warnings.push(
      `export: skipped ${starterResult.skippedBundles} starter row(s) with malformed bundle_key`,
    );
  }

  filesToWrite.push(
    ...buildBuildFiles(itemBuildRows, fullLayoutRoles, exportMinGames, {
      championTags,
      minDistinctPlayers: config.evidenceMinDistinctPlayers,
    }).files,
    ...buildBuildFiles(pathBuildRows, fullLayoutRoles, exportMinGames, {
      subdirectory: 'build-paths',
      championTags,
      minDistinctPlayers: config.evidenceMinDistinctPlayers,
    }).files,
  );

  // Item classes + state scale exports (D-082/B8).
  const itemClasses = loadItemClasses();
  if (itemClasses.size > 0) {
    const classesExport = itemClassesExportSchema.parse({
      patch: targetPatch,
      items: Object.fromEntries(
        [...itemClasses.entries()].map(([id, entry]) => [
          String(id),
          entry.laneFamily === undefined
            ? { cls: entry.cls }
            : { cls: entry.cls, laneFamily: entry.laneFamily },
        ]),
      ),
    });
    filesToWrite.push({
      relativePath: 'item-classes.json',
      content: JSON.stringify(classesExport),
    });
  } else {
    warnings.push('export: no item classes found; item-classes.json omitted');
  }

  // Observed finished-item order per role (D-177), read from the timelines.
  const priorResult = buildItemPriorFiles(db, {
    patchDir: sourcePatchDir,
    targetPatch,
    roles: fullLayoutRoles,
    classes: itemClasses,
    championTags,
    config,
  });
  filesToWrite.push(...priorResult.files);
  warnings.push(...priorResult.warnings);

  const scaleRows = all<{
    patch: string;
    timeBucket: string;
    sampleCount: number;
    goldSd: number;
  }>(
    db,
    `SELECT patch, time_bucket AS timeBucket, sample_count AS sampleCount, gold_sd AS goldSd
     FROM item_state_scale WHERE patch = ? ORDER BY time_bucket`,
    [targetPatch],
  );
  if (scaleRows.length > 0) {
    const scaleExport = stateScaleExportSchema.parse({
      patch: targetPatch,
      buckets: scaleRows.map((r) => ({
        timeBucket: r.timeBucket,
        sampleCount: r.sampleCount,
        goldSd: r.goldSd,
      })),
    });
    filesToWrite.push({
      relativePath: 'state-scale.json',
      content: JSON.stringify(scaleExport),
    });
  }

  // D-055: publish the patch-catalog state the aggregates were computed
  // against (patch_index, currentPatchIndex, catalog max) so the snapshot
  // stays explainable when `patches` later grows. Written only when an
  // aggregate run recorded it; older databases simply omit the file.
  if (snapshotMeta !== undefined) {
    filesToWrite.push({
      relativePath: 'patch-meta.json',
      content: JSON.stringify(snapshotMeta, null, 2),
    });
  }

  // --- Atomic write to a sibling temp dir, then publish (C4) ---
  const targetDir = join(publicDir, targetPatch);
  // Carry over static catalogs from `pnpm etl static` so publishing does not
  // delete them, and list them in the manifest.
  const staticCatalogs = readStaticCatalogs(targetDir);
  const required = new Set<string>(STATIC_CATALOG_FILES);
  if (staticCatalogs.filter((f) => required.has(f.relativePath)).length < required.size) {
    warnings.push(
      `export: missing static catalog(s) in ${targetDir}; run \`pnpm etl static ${targetPatch}\``,
    );
  }
  filesToWrite.push(...staticCatalogs);
  const tempDir = createTempDir(publicDir, targetPatch);
  let published = false;
  try {
    for (const { relativePath, content } of roleSnapshots) {
      writeFile(tempDir, relativePath, content);
    }

    const written: ExportFile[] = [];
    for (const { relativePath, content } of filesToWrite) {
      const entry = writeFile(tempDir, relativePath, content);
      options.hooks?.afterWrite?.(relativePath);
      const warn = oversizeWarning(relativePath, content, maxFileBytes);
      if (warn !== null) {
        warnings.push(warn);
      }
      written.push(entry);
    }
    // Manifest last, inside the temp dir.
    const generatedAt = now().toISOString();
    const manifest = buildManifest({
      patch: targetPatch,
      generatedAt,
      region,
      queueId,
      roles,
      minimalRoles,
      files: written,
    });
    const manifestEntry = writeFile(tempDir, 'manifest.json', JSON.stringify(manifest, null, 2));
    options.hooks?.afterWrite?.('manifest.json');
    written.push({ ...manifestEntry, relativePath: 'manifest.json' });

    const cleanupWarning = publishTempDir(tempDir, targetDir);
    published = true;
    if (cleanupWarning !== null) warnings.push(cleanupWarning);

    // D-051: write the latest-patch pointer last, after the patch dir is live.
    // Only when the exported patch IS the latest one: re-exporting an older
    // patch must not move the pointer backwards (the patch dir may not even
    // exist yet for a newer dbLatestPatch). A newer pointer already published
    // in publicDir also wins, e.g. after a database reset or restore — but
    // only while it is intact: a dangling pointer (missing or mismatched
    // manifest) does not block an eligible export from replacing it.
    let latestPath: string | null = null;
    const publishedPointer = readPublishedPointer(publicDir);
    const keepNewerPointer =
      publishedPointer !== undefined &&
      publishedPointer.intact &&
      comparePatches(publishedPointer.patch, targetPatch) > 0;
    if (keepNewerPointer) {
      warnings.push(
        `export: latest.json already points to newer patch ${publishedPointer.patch}; keeping it`,
      );
    } else {
      if (publishedPointer !== undefined && !publishedPointer.intact) {
        warnings.push(
          `export: latest.json points to ${publishedPointer.patch} but its manifest is missing or invalid`,
        );
      }
      if (dbLatestPatch === undefined || targetPatch === dbLatestPatch) {
        const latest = latestSchema.parse({
          schemaVersion: LATEST_SCHEMA_VERSION,
          patch: targetPatch,
          manifest: `${targetPatch}/manifest.json`,
          generatedAt,
        });
        latestPath = writeFileAtomic(publicDir, 'latest.json', JSON.stringify(latest, null, 2));
      }
    }

    return {
      patch: targetPatch,
      manifest,
      files: written.map((file) => ({ ...file, path: join(targetDir, file.relativePath) })),
      warnings,
      skippedRunePages,
      latestPath,
    };
  } finally {
    if (!published) {
      removeTempDir(tempDir);
    }
  }
}

export type { ExportFile };
