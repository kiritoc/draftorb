/**
 * @draftorb/engine — Item model for one exact draft (D-177).
 *
 * Scores every item of the ranked shop, bought by others or not, from its
 * stats and effect categories:
 *
 *   score = (offense · damage gain + defense · effective-health gain
 *            + utility · utility gain + effect bonuses) / (cost / 3000)
 *
 * The value is then averaged over the purchase path (see `build-path.ts`),
 * so role income, components already owned and early spikes matter. Lane
 * opponents and the enemy jungler weigh more, mostly for the first item.
 *
 * Damage and effective health are computed on the champion's real base stats
 * and owned items, against the enemy damage mix and resistances, so items
 * combine (health with resistances, attack damage with critical strikes,
 * penetration with armoured enemies). The score is theoretical: it is never a
 * win rate. Pure and deterministic.
 */

import type {
  ChampionClass,
  ChampionId,
  ChampionProfile,
  ChampionProfiles,
  ChampionTagsMap,
  GameState,
  ItemId,
  ItemShop,
  ItemShopEntry,
  ItemsMap,
  ItemStatKey,
  ItemTrait,
  PlayerState,
  Role,
} from '@draftorb/shared';

import { computeThreatScores } from '../threat.js';
import { planPurchase, type PurchaseStep } from './build-path.js';
import type { ItemLaneContext } from './context.js';
import { DEFAULT_ITEMS_CONFIG } from './config.js';
import { DEFAULT_DRAFT_ITEM_CONFIG, type DraftItemConfig } from './draft-config.js';

export type Lead = 'ahead' | 'even' | 'behind';

export interface DraftItemInput {
  readonly state: GameState;
  readonly shop: ItemShop;
  readonly profiles: ChampionProfiles;
  readonly items: ItemsMap;
  readonly championTags?: ChampionTagsMap;
  /** Champions the player wants taken into account more (fed or dangerous). */
  readonly focus?: readonly ChampionId[];
  /** Forces a scenario instead of reading the lead from the game. */
  readonly lead?: Lead;
  readonly config?: DraftItemConfig;
  readonly role?: Role;
  /** Roles of the other nine players, when the game reports them. */
  readonly lane?: ItemLaneContext;
  /** `starter` ranks starting items; default: finished items. */
  readonly stage?: 'starter' | 'finished';
  /** Ids never proposed (e.g. the support quest item outside SUPPORT). */
  readonly exclude?: readonly ItemId[];
}

export type DraftReason =
  | { readonly kind: 'durability'; readonly gain: number }
  | { readonly kind: 'damage'; readonly gain: number }
  | { readonly kind: 'utility' }
  | { readonly kind: 'team'; readonly gain: number }
  | { readonly kind: 'lifeline'; readonly health: number }
  | { readonly kind: 'trait'; readonly trait: ItemTrait };

export interface DraftPick {
  readonly itemId: ItemId;
  readonly score: number;
  readonly reasons: readonly DraftReason[];
  readonly unmodeled: boolean;
  readonly seconds: number;
  readonly firstStep: PurchaseStep | null;
}

export interface DraftItemResult {
  readonly lead: Lead;
  /** Share of enemy damage that is physical, threat weighted. */
  readonly physicalShare: number;
  readonly fedEnemies: readonly ChampionId[];
  readonly fedAllies: readonly ChampionId[];
  /** Finished items, best first (boots apart). */
  readonly picks: readonly DraftPick[];
  /** Best boots, when none is owned. */
  readonly boots: DraftPick | null;
}

type Stats = Partial<Record<ItemStatKey, number>>;

const ARCHETYPE_CLASS: Readonly<Record<string, ChampionClass>> = {
  assassin: 'assassin',
  catcher: 'tank',
  diver: 'fighter',
  enchanter: 'enchanter',
  engage: 'tank',
  mage: 'mage',
  marksman: 'marksman',
  poke: 'mage',
  skirmisher: 'fighter',
  tank: 'tank',
  warden: 'tank',
};

const FALLBACK_PROFILE: ChampionProfile = {
  class: 'fighter',
  damage: 'MIXED',
  hp: { base: 620, perLevel: 100 },
  armor: { base: 30, perLevel: 4.5 },
  mr: { base: 31, perLevel: 1.7 },
  ad: { base: 60, perLevel: 3 },
};

function profileOf(input: DraftItemInput, championId: ChampionId): ChampionProfile {
  const base = input.profiles[String(championId)] ?? FALLBACK_PROFILE;
  const tag = input.championTags?.[String(championId)];
  if (tag === undefined) return base;
  return {
    ...base,
    class: ARCHETYPE_CLASS[tag.archetype] ?? base.class,
    damage: tag.damageType === 'NONE' ? base.damage : tag.damageType,
  };
}

/** The game's level growth curve. */
function atLevel(growth: { base: number; perLevel: number }, level: number): number {
  const n = level - 1;
  return growth.base + growth.perLevel * n * (0.7025 + 0.0175 * n);
}

function levelOf(player: PlayerState, time: number): number {
  return player.level ?? Math.min(18, 1 + Math.floor(time / 110));
}

function statsOf(input: DraftItemInput, itemIds: readonly ItemId[]): Stats {
  const total: Stats = {};
  for (const id of itemIds) {
    const stats = input.shop.items[String(id)]?.stats ?? {};
    for (const [key, value] of Object.entries(stats) as [ItemStatKey, number][]) {
      total[key] = (total[key] ?? 0) + value;
    }
  }
  return total;
}

interface Battlefield {
  readonly physicalShare: number;
  readonly enemyArmor: number;
  readonly enemyMr: number;
}

function effectiveHealth(
  me: ChampionProfile,
  level: number,
  stats: Stats,
  field: Battlefield,
  extraHp = 0,
): number {
  const hp = atLevel(me.hp, level) + (stats.hp ?? 0) + extraHp;
  const physical = hp * (1 + (atLevel(me.armor, level) + (stats.armor ?? 0)) / 100);
  const magic = hp * (1 + (atLevel(me.mr, level) + (stats.mr ?? 0)) / 100);
  const p = field.physicalShare;
  return 1 / (p / physical + (1 - p) / magic);
}

function mitigation(resist: number, penPct: number, penFlat: number): number {
  return 100 / (100 + Math.max(0, resist * (1 - Math.min(100, penPct) / 100) - penFlat));
}

function damageOutput(
  me: ChampionProfile,
  level: number,
  stats: Stats,
  field: Battlefield,
  autoShare: number,
  config: DraftItemConfig,
): number {
  const haste = 1 + (stats.abilityHaste ?? 0) / 100;
  const physical = (): number => {
    const ad = atLevel(me.ad, level) + (stats.ad ?? 0);
    const crit = Math.min(100, stats.crit ?? 0) / 100;
    const autos = ad * (1 + (stats.attackSpeed ?? 0) / 100) * (1 + crit * 0.75);
    const output = autoShare * autos + (1 - autoShare) * ad * haste;
    return output * mitigation(field.enemyArmor, stats.armorPenPct ?? 0, stats.lethality ?? 0);
  };
  const magic = (): number =>
    (config.baseAbilityPower + (stats.ap ?? 0)) *
    haste *
    mitigation(field.enemyMr, stats.magicPenPct ?? 0, stats.magicPenFlat ?? 0);
  if (me.damage === 'AD') return physical();
  if (me.damage === 'AP') return magic();
  return (physical() + magic()) / 2;
}

function utilityOf(stats: Stats, championClass: ChampionClass): number {
  const healing = championClass === 'enchanter' ? 2 : 0.3;
  return (
    (stats.abilityHaste ?? 0) / 100 +
    (stats.moveSpeedFlat ?? 0) / 400 +
    (stats.moveSpeedPct ?? 0) / 100 +
    ((stats.healShieldPower ?? 0) / 100) * healing +
    (stats.tenacity ?? 0) / 200 +
    (stats.mana ?? 0) / 8000
  );
}

/** Which effect categories matter in this game, given what is already owned. */
function relevantTraits(
  input: DraftItemInput,
  me: ChampionProfile,
  field: Battlefield,
  alliesPhysicalShare: number,
  fedAlly: boolean,
): Partial<Record<ItemTrait, number>> {
  const owned = new Set(
    input.state.me.items.flatMap((id) => input.shop.items[String(id)]?.traits ?? []),
  );
  const enemyItems = input.state.enemies.flatMap((p) =>
    p.items.map((id) => input.shop.items[String(id)]),
  );
  const enemyHeals = enemyItems.some(
    (e) => (e?.stats.lifeSteal ?? 0) > 0 || (e?.stats.omnivamp ?? 0) > 0,
  );
  const enemyShields = enemyItems.some((e) => e?.traits.includes('selfShield') === true);
  const protector = me.class === 'enchanter' || me.class === 'tank';
  const deals = (type: 'AD' | 'AP') => me.damage === type || me.damage === 'MIXED';
  const wanted: Partial<Record<ItemTrait, number>> = {
    antiHeal: enemyHeals ? 1 : 0,
    antiShield: enemyShields ? 1 : 0,
    armorShred: deals('AD') || protector ? alliesPhysicalShare : 0,
    magicShred: deals('AP') || protector ? 1 - alliesPhysicalShare : 0,
    damageAmp: 1,
    allySupport: protector ? (fedAlly ? 2 : 1) : 0,
    damageReduction: 1,
    spellShield: 1 - field.physicalShare,
    selfShield: 1,
  };
  const config = input.config ?? DEFAULT_DRAFT_ITEM_CONFIG;
  for (const key of Object.keys(wanted) as ItemTrait[]) {
    wanted[key] = owned.has(key) ? 0 : (wanted[key] ?? 0) * config.traitBonus[key];
  }
  return wanted;
}

function teamGold(input: DraftItemInput, players: readonly PlayerState[]): number {
  return players
    .flatMap((p) => p.items)
    .reduce((sum, id) => sum + (input.items[String(id)]?.goldTotal ?? 0), 0);
}

/** Ahead or behind from kills and from the value of everyone's visible items. */
function readLead(input: DraftItemInput, config: DraftItemConfig): Lead {
  const { state } = input;
  const gold =
    state.goldDiff ?? teamGold(input, [state.me, ...state.allies]) - teamGold(input, state.enemies);
  const kills = state.kills ?? 0;
  if (gold >= config.goldDiffThreshold || kills >= config.killDiffThreshold) return 'ahead';
  if (gold <= -config.goldDiffThreshold || kills <= -config.killDiffThreshold) return 'behind';
  return 'even';
}

/** Threat shares with highlighted champions boosted, and who is fed. */
function threatsOf(
  input: DraftItemInput,
  team: readonly PlayerState[],
  config: DraftItemConfig,
  weightOf: (championId: ChampionId) => number,
): { shares: number[]; fed: ChampionId[] } {
  if (team.length === 0) return { shares: [], fed: [] };
  const focus = new Set(input.focus ?? []);
  const base = computeThreatScores(team, input.state.time, input.items, input.championTags).shares;
  const boosted = team.map(
    (p, i) =>
      (base[i] || 1 / team.length) *
      weightOf(p.championId) *
      (focus.has(p.championId) ? config.focusWeight : 1),
  );
  const total = boosted.reduce((sum, v) => sum + v, 0);
  const equal = 1 / team.length;
  const fedShare = Math.max(
    DEFAULT_ITEMS_CONFIG.fedMinShare,
    equal * DEFAULT_ITEMS_CONFIG.fedEqualShareMult,
  );
  return {
    shares: boosted.map((v) => v / total),
    fed: team
      .filter((p, i) => focus.has(p.championId) || (base[i] ?? 0) >= fedShare)
      .map((p) => p.championId),
  };
}

function physicalPart(profile: ChampionProfile): number {
  return profile.damage === 'AD' ? 1 : profile.damage === 'AP' ? 0 : 0.5;
}

export function recommendDraftItems(input: DraftItemInput): DraftItemResult {
  const config = input.config ?? DEFAULT_DRAFT_ITEM_CONFIG;
  const { state, shop, role } = input;
  const me = profileOf(input, state.me.championId);
  const level = levelOf(state.me, state.time);
  const weights = config.classWeights[me.class];
  const lead = input.lead ?? readLead(input, config);

  const owned = state.me.items.map(Number);
  const entryOf = (id: ItemId): ItemShopEntry | undefined => shop.items[String(id)];
  const ownedEntries = owned.flatMap((id) => entryOf(id) ?? []);
  const firstItem = !ownedEntries.some((e) => e.kind === 'legendary');

  const roleOf = new Map(
    [...(input.lane?.allies ?? []), ...(input.lane?.enemies ?? [])].map((p) => [
      p.championId,
      p.role,
    ]),
  );
  if (role !== undefined) roleOf.set(state.me.championId, role);
  const roleDamage = (id: ChampionId): number => {
    const r = roleOf.get(id);
    return r === undefined ? 1 : config.roleDamage[r];
  };
  const opponents: readonly Role[] =
    role === undefined ? [] : role === 'ADC' || role === 'SUPPORT' ? ['ADC', 'SUPPORT'] : [role];
  const phase = firstItem ? config.laneWeight.firstItem : config.laneWeight.later;
  const laneWeight = (id: ChampionId): number => {
    const r = roleOf.get(id);
    if (r !== undefined && opponents.includes(r)) return phase.opponent;
    return r === 'JUNGLE' && role !== 'JUNGLE' ? phase.jungler : 1;
  };

  const enemy = threatsOf(input, state.enemies, config, (id) => roleDamage(id) * laneWeight(id));
  const allies = threatsOf(input, [state.me, ...state.allies], config, roleDamage);
  const enemyStats = state.enemies.map((p) => ({
    profile: profileOf(input, p.championId),
    stats: statsOf(input, p.items),
    level: levelOf(p, state.time),
  }));
  const weighted = (of: (e: (typeof enemyStats)[number]) => number, fallback: number): number =>
    enemyStats.length === 0
      ? fallback
      : enemyStats.reduce((s, e, i) => s + of(e) * (enemy.shares[i] ?? 0), 0);
  const field: Battlefield = {
    physicalShare: weighted((e) => physicalPart(e.profile), 0.5),
    enemyArmor: weighted((e) => atLevel(e.profile.armor, e.level) + (e.stats.armor ?? 0), 60),
    enemyMr: weighted((e) => atLevel(e.profile.mr, e.level) + (e.stats.mr ?? 0), 40),
  };
  const teamPhysical = [state.me, ...state.allies].reduce(
    (s, p, i) => s + physicalPart(profileOf(input, p.championId)) * (allies.shares[i] ?? 0),
    0,
  );
  const fedAllies = allies.fed.filter((id) => id !== state.me.championId);
  const traits = relevantTraits(input, me, field, teamPhysical, fedAllies.length > 0);

  const support = role === 'SUPPORT';
  const offenseWeight =
    weights.offense * (lead === 'ahead' ? config.aheadOffenseMult : 1) * (support ? 0.6 : 1);
  const defenseWeight = weights.defense * (lead === 'behind' ? config.behindDefenseMult : 1);
  const utilityWeight = weights.utility * (support ? 1.5 : 1);

  /** Team-wide effects someone else already brings are worth nothing twice. */
  const allyEntries = state.allies.flatMap((p) => p.items.flatMap((id) => entryOf(id) ?? []));
  const teamEffect = (entries: readonly ItemShopEntry[]): number => {
    const best = (key: 'enemyMagicTaken' | 'enemyPhysicalTaken' | 'armorShred' | 'magicShred') =>
      allyEntries.some((e) => e.effects?.[key] !== undefined)
        ? 0
        : Math.max(0, ...entries.map((e) => e.effects?.[key] ?? 0));
    const shredGain = (resist: number, shred: number): number =>
      mitigation(resist, shred * 100, 0) / mitigation(resist, 0, 0) - 1;
    const magic = best('enemyMagicTaken') + shredGain(field.enemyMr, best('magicShred'));
    const physical = best('enemyPhysicalTaken') + shredGain(field.enemyArmor, best('armorShred'));
    return ((1 - teamPhysical) * magic + teamPhysical * physical) * config.effectUptime;
  };
  const lifelineHealth = (entries: readonly ItemShopEntry[], stats: Stats): number => {
    const life = entries.find((e) => e.effects?.lifeline !== undefined)?.effects?.lifeline;
    if (life === undefined) return 0;
    const heal = life.healMin + ((life.healMax - life.healMin) * (level - 1)) / 17;
    return (
      (life.health + heal + life.armorRatio * (stats.armor ?? 0) + life.mrRatio * (stats.mr ?? 0)) *
      config.effectUptime
    );
  };

  const current = statsOf(input, owned);
  const health = effectiveHealth(me, level, current, field, lifelineHealth(ownedEntries, current));
  const damage = damageOutput(me, level, current, field, weights.autoShare, config);
  const ownedUtility = utilityOf(current, me.class);
  const ownedTeam = teamEffect(ownedEntries);

  /** An inventory compared with the current one. */
  const assess = (inventory: readonly ItemId[]) => {
    const entries = inventory.flatMap((id) => entryOf(id) ?? []);
    const stats = statsOf(input, inventory);
    const lifeline = lifelineHealth(entries, stats);
    const durability = effectiveHealth(me, level, stats, field, lifeline) / health - 1;
    const output = damageOutput(me, level, stats, field, weights.autoShare, config) / damage - 1;
    const utility = utilityOf(stats, me.class) - ownedUtility;
    const team = teamEffect(entries) - ownedTeam;
    const effects = [...new Set(entries.flatMap((e) => e.traits))].flatMap((trait) => {
      const bonus = traits[trait] ?? 0;
      return bonus > 0 ? [{ trait, bonus }] : [];
    });
    const value =
      offenseWeight * output +
      defenseWeight * durability +
      utilityWeight * utility +
      config.teamEffectWeight * team +
      effects.reduce((s, e) => s + e.bonus, 0);
    return { value, durability, output, utility, team, effects, lifeline };
  };

  const income = (role === undefined ? 390 : config.goldPerMinute[role]) / 60;
  const plan = (itemId: ItemId, entry: ItemShopEntry) => ({
    itemId,
    entry,
    purchase: planPurchase({
      target: itemId,
      items: input.items,
      fallbackCost: entry.cost,
      owned,
      value: (inventory) => assess(inventory).value,
      goldPerSecond: income,
      windowSeconds: config.windowSeconds,
    }),
  });

  const groups = new Set(ownedEntries.flatMap((e) => e.groups));
  const hasBoots = ownedEntries.some((e) => e.kind === 'boots' && e.cost > 300);

  const ranked = (kind: ItemShopEntry['kind']): DraftPick[] => {
    const plans = Object.entries(shop.items)
      .filter(
        ([id, entry]) =>
          entry.kind === kind &&
          !owned.includes(Number(id)) &&
          !(input.exclude ?? []).includes(Number(id)) &&
          !entry.groups.some((g) => groups.has(g)) &&
          (kind !== 'boots' || entry.cost > 300),
      )
      .map(([id, entry]) => plan(Number(id), entry));
    // Typical value of one gold, to price what a cheaper item leaves over.
    const rates = plans
      .map((p) => p.purchase.finalValue / Math.max(p.purchase.gold, 300))
      .sort((a, b) => a - b);
    const rate = rates[Math.floor(rates.length / 2)] ?? 0;
    return plans
      .map(({ itemId, entry, purchase }) => {
        const rest = Math.max(0, config.windowSeconds - purchase.seconds);
        const score = (purchase.area + (rate * income * rest * rest) / 2) / config.windowSeconds;
        const owns = [...owned, itemId];
        const full = assess(owns);
        const reasons: DraftReason[] = [];
        if (full.durability >= 0.05 && defenseWeight > 0.2) {
          reasons.push({ kind: 'durability', gain: full.durability });
        }
        if (full.output >= 0.05 && offenseWeight > 0.2) {
          reasons.push({ kind: 'damage', gain: full.output });
        }
        if (full.team >= 0.01) reasons.push({ kind: 'team', gain: full.team });
        if (entry.effects?.lifeline !== undefined) {
          reasons.push({ kind: 'lifeline', health: full.lifeline / config.effectUptime });
        }
        if (utilityWeight * full.utility >= 0.04) reasons.push({ kind: 'utility' });
        for (const { trait } of full.effects) reasons.push({ kind: 'trait', trait });
        return {
          itemId,
          score,
          reasons,
          unmodeled: entry.unmodeled,
          seconds: purchase.seconds,
          firstStep: purchase.steps.length > 1 ? (purchase.steps[0] ?? null) : null,
        };
      })
      .sort((a, b) => b.score - a.score || a.itemId - b.itemId);
  };

  return {
    lead,
    physicalShare: field.physicalShare,
    fedEnemies: enemy.fed,
    fedAllies,
    picks: ranked(input.stage === 'starter' ? 'starter' : 'legendary').slice(0, config.topItems),
    boots: hasBoots || input.stage === 'starter' ? null : (ranked('boots')[0] ?? null),
  };
}
