/**
 * @draftorb/shared — Types and zod schemas (single source of truth).
 *
 * This package exports all shared types, constants, and validation schemas
 * used across the DraftOrb monorepo. Schemas are organized by domain under
 * `schemas/` and re-exported here.
 */

export { z } from './schemas/core.js';
export {
  SHARED_VERSION,
  MANIFEST_SCHEMA_VERSION,
  DRAFT_RESULT_SCHEMA_VERSION,
  RUNE_RESULT_SCHEMA_VERSION,
  SUMMONER_RESULT_SCHEMA_VERSION,
  STARTER_RESULT_SCHEMA_VERSION,
  PROFILE_CONFIG_SCHEMA_VERSION,
  PROFILE_EXPORT_SCHEMA_VERSION,
  PERSONAL_RESULT_SCHEMA_VERSION,
  SETUP_RESULT_SCHEMA_VERSION,
  SETUP_SPELLS_RESULT_SCHEMA_VERSION,
  SETUP_STARTERS_RESULT_SCHEMA_VERSION,
} from './schemas/core.js';
export { RUNE_CONTEXT_LEVELS } from './rune-context.js';

export {
  roleSchema,
  rankSchema,
  rankBucketSchema,
  championIdSchema,
  itemIdSchema,
  damageTypeSchema,
  championRangeSchema,
} from './schemas/core.js';
export type {
  Role,
  Rank,
  RankBucket,
  ChampionId,
  ItemId,
  DamageType,
  ChampionRange,
} from './schemas/core.js';

export {
  reasonTypeSchema,
  reasonLevelSchema,
  reasonSchema,
  reliabilitySchema,
  recommendationSchema,
} from './schemas/reasons.js';
export type {
  ReasonType,
  ReasonLevel,
  Reason,
  Reliability,
  Recommendation,
} from './schemas/reasons.js';

export {
  slotSchema,
  draftInputSchema,
  championPoolSchema,
  insufficientDataEntrySchema,
  poolUnavailableEntrySchema,
  draftResultSchema,
} from './schemas/draft.js';
export type {
  Slot,
  DraftInput,
  ChampionPool,
  InsufficientDataEntry,
  PoolUnavailableEntry,
  DraftResult,
} from './schemas/draft.js';

export {
  compNeedCategorySchema,
  warningCodeSchema,
  COUNTERED_BY_WARNING,
  OFF_ROLE_WARNING,
} from './schemas/codes.js';
export type { CompNeedCategory, WarningCode } from './schemas/codes.js';

export { recommendDataSchema } from './schemas/recommend-data.js';
export type { RecommendData } from './schemas/recommend-data.js';

export { personalizedEntrySchema, personalizedResultSchema } from './schemas/personalized.js';
export type { PersonalizedEntry, PersonalizedResult } from './schemas/personalized.js';

export { playerStateSchema, gameStateSchema } from './schemas/game.js';
export type { PlayerState, GameState } from './schemas/game.js';

export {
  championSchema,
  championsMapSchema,
  championRoleProbabilitiesSchema,
  pickRateSchema,
  pickRateSamplesSchema,
} from './schemas/champions.js';
export type {
  Champion,
  ChampionsMap,
  ChampionRoleProbabilities,
  PickRate,
  PickRateSamples,
} from './schemas/champions.js';

export {
  championTagsScalingSchema,
  championTagsSchema,
  championTagsMapSchema,
} from './schemas/tags.js';
export type { ChampionTagsScaling, ChampionTags, ChampionTagsMap } from './schemas/tags.js';

export {
  manifestFileSchema,
  manifestSchema,
  manifestSchemaV4,
  manifestSchemaV5,
  manifestSchemaV6,
  manifestSchemaV7,
  manifestSchemaV8,
  manifestSchemaV9,
} from './schemas/manifest.js';
export type {
  Manifest,
  ManifestV4,
  ManifestV5,
  ManifestV6,
  ManifestV7,
  ManifestV8,
  ManifestV9,
} from './schemas/manifest.js';
export { LATEST_SCHEMA_VERSION, latestSchema, patchMetaSchema } from './schemas/manifest.js';
export type { Latest, PatchMeta } from './schemas/manifest.js';

export {
  supportBaselineEntrySchema,
  supportBaselineTableSchema,
  supportPairEntrySchema,
  supportPairTableSchema,
  baselineEntrySchema,
  baselineTableSchema,
  allyPairEntrySchema,
  allyPairTableSchema,
  enemyPairEntrySchema,
  enemyPairTableSchema,
  laneVsEntrySchema,
  laneVsTableSchema,
  laneFullEntrySchema,
  laneFullTableSchema,
} from './schemas/tables.js';
export type {
  SupportBaselineEntry,
  SupportBaselineTable,
  SupportPairEntry,
  SupportPairTable,
  BaselineEntry,
  BaselineTable,
  AllyPairEntry,
  AllyPairTable,
  EnemyPairEntry,
  EnemyPairTable,
  LaneVsEntry,
  LaneVsTable,
  LaneFullEntry,
  LaneFullTable,
} from './schemas/tables.js';

export {
  itemSchema,
  itemsMapSchema,
  itemTagsSchema,
  itemTagsMapSchema,
  itemBuildStateBucketSchema,
  itemBuildProfileKeySchema,
  itemBuildEntrySchema,
  itemBuildContextSchema,
  itemBuildExportSchema,
  itemClassNameSchema,
  itemClassEntrySchema,
  itemClassesFileSchema,
  itemClassesExportSchema,
  stateScaleExportSchema,
} from './schemas/items.js';
export type {
  Item,
  ItemsMap,
  ItemTags,
  ItemTagsMap,
  ItemBuildStateBucket,
  ItemBuildProfileKey,
  ItemBuildEntry,
  ItemBuildContext,
  ItemBuildExport,
  ItemClassName,
  ItemClassEntry,
  ItemClassesFile,
  ItemClassesExport,
  StateScaleExport,
} from './schemas/items.js';

export {
  runePerkSchema,
  runeTreeSchema,
  runeTreesSchema,
  runePageSchema,
  runeContextPageSchema,
  runeContextEntrySchema,
  runeExportSchema,
  runeRecommendDataSchema,
  enemyDamageMixSchema,
  runePagePickSchema,
  runeAdaptationHintSchema,
  runeRecommendationResultSchema,
} from './schemas/runes.js';
export type {
  RunePerk,
  RuneTree,
  RuneTrees,
  RunePage,
  RuneContextPage,
  RuneContextEntry,
  RuneExport,
  RuneRecommendData,
  EnemyDamageMix,
  RunePagePick,
  RuneAdaptationHint,
  RuneRecommendationResult,
} from './schemas/runes.js';

export {
  summonerPairExportSchema,
  summonerContextEntrySchema,
  summonerExportSchema,
  summonerRecommendDataSchema,
  summonerPairPickSchema,
  summonerRecommendationResultSchema,
} from './schemas/summoners.js';
export type {
  SummonerPairExport,
  SummonerContextEntry,
  SummonerExport,
  SummonerRecommendData,
  SummonerPairPick,
  SummonerRecommendationResult,
} from './schemas/summoners.js';

export {
  starterBundleItemSchema,
  starterBundlePickSchema,
  starterContextEntrySchema,
  starterChampionExportSchema,
  starterRoleExportSchema,
  starterRecommendDataSchema,
  starterPickSchema,
  starterRecommendationResultSchema,
} from './schemas/starters.js';
export type {
  StarterBundleItem,
  StarterBundlePick,
  StarterContextEntry,
  StarterChampionExport,
  StarterRoleExport,
  StarterRecommendData,
  StarterPick,
  StarterRecommendationResult,
} from './schemas/starters.js';

export {
  setupModeSchema,
  setupDataSourceSchema,
  setupPageSourceSchema,
  setupExpertEvidenceSchema,
  setupProfileEvidenceSchema,
  setupEvidenceSchema,
  setupRunePageSchema,
  setupBroaderStatisticSchema,
  setupRuneResultSchema,
  setupSpellPickSchema,
  setupSpellsResultSchema,
  setupStarterSourceSchema,
  setupStarterPickSchema,
  setupStartersResultSchema,
} from './schemas/setup.js';
export type {
  SetupMode,
  SetupDataSource,
  SetupPageSource,
  SetupExpertEvidence,
  SetupProfileEvidence,
  SetupEvidence,
  SetupRunePage,
  SetupBroaderStatistic,
  SetupRuneResult,
  SetupSpellPick,
  SetupSpellsResult,
  SetupStarterSource,
  SetupStarterPick,
  SetupStartersResult,
} from './schemas/setup.js';

export {
  profileIdSchema,
  profileOptionsSchema,
  profileConfigEntrySchema,
  profileConfigSchema,
  profileGameRunesSchema,
  profileGameSchema,
  profileMasteryEntrySchema,
  profileFavoritesSchema,
  profileFavoritesByRoleSchema,
  profileExportSchema,
  profileIndexEntrySchema,
  profileIndexSchema,
} from './schemas/profiles.js';
export type {
  ProfileId,
  ProfileRiotId,
  ProfileOptions,
  ProfileConfigEntry,
  ProfileConfig,
  ProfileGameRunes,
  ProfileGame,
  ProfileMasteryEntry,
  ProfileFavorites,
  ProfileFavoritesByRole,
  ProfileExport,
  ProfileIndexEntry,
  ProfileIndex,
} from './schemas/profiles.js';

export {
  POOL_CONFIG_SCHEMA_VERSION,
  POOL_CONFIG_MAX_PER_ROLE,
  poolConfigEntrySchema,
  poolConfigSchema,
} from './schemas/pool-config.js';
export type { PoolConfigEntry, PoolConfig } from './schemas/pool-config.js';

export * from './schemas/shop.js';
export * from './schemas/item-priors.js';
