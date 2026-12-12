/**
 * @draftorb/engine — Pure scoring and recommendation logic.
 *
 * This package is environment-agnostic: no DOM, no Node APIs, no network,
 * no file I/O, no randomness without a seed.
 * It takes data objects in and returns results out.
 */

export * from './config.js';
export * from './weighting.js';
export * from './levels.js';
export * from './roles.js';
export * from './roles-types.js';
export * from './comp.js';
export * from './recommend.js';
export { resolveKnownSlots } from './recommend-slots.js';
export {
  createRecommendIndexes,
  indexBaselines,
  type BucketIndexes,
  type RecommendIndexes,
} from './recommend-indexes.js';
export * from './personalize.js';
export * from './matchup-context.js';
export * from './profile-setup.js';
export * from './setup.js';
export * from './runes.js';
export * from './summoners.js';
export * from './starters.js';
export * from './threat.js';
export * from './item-context.js';
export * from './items/index.js';
