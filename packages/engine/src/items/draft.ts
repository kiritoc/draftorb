/**
 * @draftorb/engine — Next-item ranking for one exact game (D-177).
 *
 * Every item of the ranked shop is a candidate, bought by others or not.
 * For each one:
 *
 * 1. its value in this game: six term gains (`draft-value.ts`) averaged
 *    over the slot's horizon along its purchase path (`build-path.ts`, gold
 *    in hand first, then the role's income), weighted per role and champion
 *    class, the weights moved by my lead, my team's lead and what my team
 *    lacks; then standardised over the candidates (z);
 * 2. its prior: how often players of this champion, class and role bought
 *    it as this finished item (`draft-prior.ts`), backed off to the value,
 *    and the observed context lifts (enemy damage, team lead, my lead);
 * 3. score = log prior + lifts + analyticWeight x z + contextWeight x zc
 *    (the part of the value this game adds over an average enemy team)
 *    - affordWeight x minutes to finish + laneValueWeight x lane share
 *    (`combineScore`). Several channels see the same game fact (a lead
 *    moves the value weights and its observed lift); the weights are fitted
 *    jointly, which is what keeps that from counting twice.
 *
 * The score is a ranking, never a win rate. Reasons name the parts that
 * moved this item above the average candidate. Pure and deterministic.
 */

import type {
  ChampionId,
  ChampionProfiles,
  ChampionTagsMap,
  GameState,
  ItemId,
  ItemPriorsExport,
  ItemShop,
  ItemShopEntry,
  ItemsMap,
  Role,
} from '@draftorb/shared';

import { DEFAULT_ITEM_CONTEXT_CONFIG } from '../config.js';
import { planPurchase, type PurchaseStep } from './build-path.js';
import type { ItemLaneContext } from './context.js';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  VALUE_TERMS,
  type DraftItemConfig,
  type TermWeights,
  type ValueTerm,
} from './draft-config.js';
import { buildContext, leadLabel, type GameContext, type Lead } from './draft-context.js';
import {
  CONTEXT_KINDS,
  priorContextKeys,
  priorShares,
  type ContextKind,
  type PriorLevel,
  type PriorShare,
} from './draft-prior.js';
import { battlefield, termVector, valuer, type Battlefield, type Terms } from './draft-value.js';

export type { Lead } from './draft-context.js';

export interface DraftItemInput {
  readonly state: GameState;
  readonly shop: ItemShop;
  readonly profiles: ChampionProfiles;
  readonly items: ItemsMap;
  readonly championTags?: ChampionTagsMap;
  /** Champions the player wants taken into account more (fed or dangerous). */
  readonly focus?: readonly ChampionId[];
  /** Forces a scenario instead of reading the leads from the game. */
  readonly lead?: Lead;
  readonly config?: DraftItemConfig;
  readonly role?: Role;
  /** Roles of the other nine players, when the game reports them. */
  readonly lane?: ItemLaneContext;
  /** `starter` ranks starting items; default: finished items. */
  readonly stage?: 'starter' | 'finished';
  /** Ids never proposed (e.g. the support quest item outside SUPPORT). */
  readonly exclude?: readonly ItemId[];
  /** `roles/<ROLE>/item-priors.json` for `role`; absent: the value alone ranks. */
  readonly priors?: ItemPriorsExport;
  /** Also rank for "if you are ahead / behind" (cheap: same values, other weights). */
  readonly scenarios?: boolean;
}

export type DraftReason =
  | {
      readonly kind: 'observed';
      readonly share: number;
      readonly n: number;
      /** Distinct players behind the share (D-102). */
      readonly players: number;
      readonly level: Exclude<PriorLevel, 'model'>;
      readonly slot: number;
    }
  | { readonly kind: 'term'; readonly term: ValueTerm; readonly gain: number }
  /** Players buy it more often in this context (e.g. against an AP team). */
  | { readonly kind: 'context'; readonly context: string }
  /** Finished sooner than most candidates (owned components, gold in hand). */
  | { readonly kind: 'soon'; readonly seconds: number };

export interface DraftPick {
  readonly itemId: ItemId;
  readonly score: number;
  /** Most important first; only parts that lifted this item above the average. */
  readonly reasons: readonly DraftReason[];
  /** Effects with no magnitude the model reads: given no value. */
  readonly unvalued: readonly string[];
  /**
   * Valued effects with an amount left unread or a part the model does not
   * value (an ally's share of a buff...): their value is a lower bound.
   */
  readonly partlyValued: readonly string[];
  /** Valued effects whose only unread numbers are counts (stacks, charges). */
  readonly unreadCounts: readonly string[];
  /** Effects whose condition this inventory does not meet: given no value. */
  readonly inactive: readonly string[];
  /** Seconds until finished, from the estimated gold in hand and income. */
  readonly seconds: number;
  readonly firstStep: PurchaseStep | null;
  readonly prior: PriorShare | null;
  /** Term gains of the finished inventory over the current one. */
  readonly gains: Terms;
  /** First item that cannot be finished before the lane phase ends (D-020). */
  readonly afterLane: boolean;
}

export interface DraftItemResult {
  /** My lead over my lane opponents, and my team's lead (they can disagree). */
  readonly myLead: Lead;
  readonly teamLead: Lead;
  /** Share of enemy damage that is physical, threat and lane weighted. */
  readonly physicalShare: number;
  readonly fedEnemies: readonly ChampionId[];
  readonly fedAllies: readonly ChampionId[];
  /** Next finished item (finished items owned + 1). */
  readonly slot: number;
  readonly goldInHand: number;
  /** Candidates, best first (`config.topItems` of them). */
  readonly picks: readonly DraftPick[];
  /** Best boots, when none is owned. */
  readonly boots: DraftPick | null;
  /** Top picks if ahead / if behind; present when `scenarios` was asked. */
  readonly scenarios?: { readonly ahead: readonly ItemId[]; readonly behind: readonly ItemId[] };
}

export type Kind = ItemShopEntry['kind'];

/** Role x class weights, before the game moves them (purchase paths use these). */
function baseWeights(ctx: GameContext, config: DraftItemConfig): TermWeights {
  const role = config.termWeights[ctx.role ?? 'TOP'];
  const klass = config.classScale[ctx.me.class];
  const w = {} as Record<ValueTerm, number>;
  for (const t of VALUE_TERMS) w[t] = role[t] * klass[t];
  return w;
}

/** The game moves the weights: leads (mine and my team's) and what my team lacks. */
export function gameWeights(
  base: TermWeights,
  myLead: number,
  teamLead: number,
  frontlineNeed: number,
  config: DraftItemConfig,
): TermWeights {
  const l = config.lead;
  const up = (v: number): number => Math.max(0, v);
  return {
    durability:
      base.durability *
      (1 + l.myDefenseGain * up(-myLead) + l.teamDefenseGain * up(-teamLead)) *
      (1 + config.teamNeedGain * frontlineNeed),
    damage: base.damage * (1 + l.myOffenseGain * up(myLead) + l.teamPushGain * up(teamLead)),
    allyProtect: base.allyProtect * (1 + l.teamDefenseGain * up(-teamLead)),
    teamAmp: base.teamAmp * (1 + l.teamPushGain * up(teamLead)),
    counter: base.counter,
    utility: base.utility,
  };
}

export interface Planned {
  readonly itemId: ItemId;
  readonly entry: ItemShopEntry;
  readonly mean: readonly number[];
  /** The same path's terms against an average enemy team, no lead. */
  readonly neutralMean: readonly number[];
  readonly final: readonly number[];
  readonly seconds: number;
  readonly firstStep: PurchaseStep | null;
}

const dot = (w: TermWeights, v: readonly number[]): number =>
  VALUE_TERMS.reduce((s, t, i) => s + w[t] * (v[i] ?? 0), 0);

interface Scored {
  readonly planned: Planned;
  readonly score: number;
  readonly prior: PriorShare | null;
  readonly z: number;
  readonly zc: number;
}

/**
 * Standardised values over the candidates: `z` for the item's value in this
 * game, `zc` for the part this game adds over an average enemy team and no
 * lead (both on the scale of the game values, so their weights compare).
 */
export function standardise(
  values: readonly number[],
  neutralValues: readonly number[],
): { z: number[]; zc: number[]; sd: number } {
  const n = Math.max(values.length, 1);
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / n) || 1;
  const deltas = values.map((v, i) => v - (neutralValues[i] ?? v));
  const meanDelta = deltas.reduce((s, v) => s + v, 0) / n;
  return {
    z: values.map((v) => (v - mean) / sd),
    zc: deltas.map((d) => (d - meanDelta) / sd),
    sd,
  };
}

/** Score parts of one candidate; the ranking score is their sum. */
export function combineScore(
  logPrior: number,
  lift: Readonly<Record<ContextKind, number>> | null,
  z: number,
  zc: number,
  minutes: number,
  lane: number,
  role: Role,
  config: DraftItemConfig,
): number {
  const l = config.liftWeight;
  const lifts = lift === null ? 0 : l.profile * lift.profile + l.team * lift.team + l.me * lift.me;
  return (
    logPrior +
    lifts +
    config.analyticWeight[role] * z +
    config.contextWeight[role] * zc -
    config.affordWeight[role] * minutes +
    config.laneValueWeight[role] * lane
  );
}

/**
 * Lane value of an item (D-177): the share of the lane phase still left when
 * it is finished (D-020 `laneEndSeconds`), times how lane-focused the slot
 * is. 0 for an item finished after the lane ends or once the lane is over,
 * so a first item that only pays off after the laning phase loses it.
 */
export function laneShare(
  now: number,
  seconds: number,
  laneFocus: number,
  laneEnd: number = DEFAULT_ITEM_CONTEXT_CONFIG.laneEndSeconds,
): number {
  const left = laneEnd - now;
  if (left <= 0 || laneFocus <= 0) return 0;
  return laneFocus * Math.min(1, Math.max(0, (left - seconds) / Math.max(left, 60)));
}

function score(
  planned: readonly Planned[],
  weights: TermWeights,
  neutralWeights: TermWeights,
  priorFor: (modelShare: ReadonlyMap<ItemId, number>) => Map<ItemId, PriorShare> | null,
  role: Role,
  config: DraftItemConfig,
  now: number,
  laneFocus: number,
  /** Slot horizon / timing-adjusted horizon: a scaling team waits more easily. */
  waitScale: number,
): { scored: Scored[]; sd: number } {
  const temperature = config.analyticTemperature;
  const { z, zc, sd } = standardise(
    planned.map((p) => dot(weights, p.mean)),
    planned.map((p) => dot(neutralWeights, p.neutralMean)),
  );
  const top = Math.max(...z, 0);
  const exp = z.map((v) => Math.exp(temperature * (v - top)));
  const sum = exp.reduce((s, v) => s + v, 0) || 1;
  const modelShare = new Map(planned.map((p, i) => [p.itemId, (exp[i] ?? 0) / sum]));
  const priors = priorFor(modelShare);
  const scored = planned.map((p, i) => {
    const prior = priors?.get(p.itemId) ?? null;
    const zi = z[i] ?? 0;
    const zci = zc[i] ?? 0;
    const logPrior = Math.log(Math.max(prior?.p ?? modelShare.get(p.itemId) ?? 0, 1e-9));
    return {
      planned: p,
      prior,
      z: zi,
      zc: zci,
      score: combineScore(
        logPrior,
        prior?.lift ?? null,
        zi,
        zci,
        (p.seconds / 60) * waitScale,
        laneShare(now, p.seconds, laneFocus),
        role,
        config,
      ),
    };
  });
  scored.sort((a, b) => b.score - a.score || a.planned.itemId - b.planned.itemId);
  return { scored, sd };
}

/** Candidates of one kind with their path-averaged term values (shared with calibration). */
export interface DraftPreparation {
  readonly ctx: GameContext;
  readonly config: DraftItemConfig;
  readonly base: TermWeights;
  readonly value: ReturnType<typeof valuer>;
  readonly owned: readonly ItemId[];
  readonly hasBoots: boolean;
  readonly plan: (kind: Kind) => Planned[];
  /** The real enemy field the candidates were valued on. */
  readonly field: Battlefield;
}

export interface PrepareOptions {
  /**
   * Measurement only (D-177 stand-out pick): replaces the real field the
   * candidates are valued on (e.g. the neutral field). The ranking never
   * passes it.
   */
  readonly field?: (built: Battlefield) => Battlefield;
}

export function prepareDraft(
  input: DraftItemInput,
  options: PrepareOptions = {},
): DraftPreparation {
  const config = input.config ?? DEFAULT_DRAFT_ITEM_CONFIG;
  const { state, shop } = input;
  const ctx = buildContext(input, config);
  const owned = state.me.items.map(Number);
  const ownedEntries = owned.flatMap((id) => shop.items[String(id)] ?? []);
  // Recipe tree of an item (its components, recursively).
  const tree = (id: ItemId, depth = 0): ItemId[] =>
    depth > 4
      ? []
      : (input.items[String(id)]?.from ?? []).flatMap((c) => [
          Number(c),
          ...tree(Number(c), depth + 1),
        ]);
  // A uniqueness group blocks a candidate unless the owned member is one of
  // its own components (building an owned Tear into its upgrade is allowed).
  const blocked = (id: ItemId, entry: ItemShopEntry): boolean => {
    const parts = new Set(tree(id));
    return owned.some(
      (o) =>
        !parts.has(o) &&
        (shop.items[String(o)]?.groups ?? []).some((g) => entry.groups.includes(g)),
    );
  };
  const hasBoots = ownedEntries.some((e) => e.kind === 'boots' && e.cost > 300);
  // The enemy field is built once per decision; the neutral one starts from it.
  const built = battlefield(ctx, shop);
  const field = options.field === undefined ? built : options.field(built);
  const value = valuer(ctx, shop, owned, config, false, undefined, field);
  const neutral = valuer(ctx, shop, owned, config, true, undefined, field);
  const base = baseWeights(ctx, config);
  // The path is chosen on the real game; the neutral terms ride along at zero weight.
  const baseVector = [...VALUE_TERMS.map((t) => base[t]), ...VALUE_TERMS.map(() => 0)];
  const size = VALUE_TERMS.length;
  const exclude = new Set(input.exclude ?? []);
  const plan = (kind: Kind): Planned[] =>
    Object.entries(shop.items)
      .filter(
        ([id, entry]) =>
          entry.kind === kind &&
          // A quest reward is never bought (B-195); owned, it still counts.
          entry.purchasable !== false &&
          !owned.includes(Number(id)) &&
          !exclude.has(Number(id)) &&
          !blocked(Number(id), entry) &&
          (kind !== 'boots' || entry.cost > 300),
      )
      .map(([id, entry]) => {
        const itemId = Number(id);
        const purchase = planPurchase({
          target: itemId,
          items: input.items,
          fallbackCost: entry.cost,
          owned,
          value: (inventory) => [
            ...termVector(value.terms(inventory)),
            ...termVector(neutral.terms(inventory)),
          ],
          weights: baseVector,
          goldInHand: ctx.goldInHand,
          goldPerSecond: ctx.goldPerSecond,
          horizonSeconds: ctx.horizonSeconds,
        });
        return {
          itemId,
          entry,
          mean: purchase.mean.slice(0, size),
          neutralMean: purchase.mean.slice(size),
          final: purchase.final.slice(0, size),
          seconds: purchase.seconds,
          firstStep: purchase.steps.length > 1 ? (purchase.steps[0] ?? null) : null,
        };
      });
  return { ctx, config, base, value, owned, hasBoots, plan, field };
}

export function recommendDraftItems(input: DraftItemInput): DraftItemResult {
  const { ctx, config, base, value, owned, hasBoots, plan } = prepareDraft(input);
  const { state } = input;
  const weights = gameWeights(base, ctx.myLead, ctx.teamLead, ctx.frontlineNeed, config);
  const role: Role = ctx.role ?? 'TOP';
  const beta = config.analyticWeight[role];
  const gamma = config.contextWeight[role];
  const contextKeys = priorContextKeys(ctx, config);

  const priorsFor =
    (slotKey: string, planned: readonly Planned[], keys = contextKeys) =>
    (modelShare: ReadonlyMap<ItemId, number>): Map<ItemId, PriorShare> | null =>
      input.priors === undefined || input.priors.myRole !== input.role
        ? null
        : priorShares({
            priors: input.priors,
            slotKey,
            championId: state.me.championId,
            championClass: ctx.me.class,
            candidates: planned.map((p) => p.itemId),
            modelShare,
            contextKeys: keys,
            config,
          });

  const slotKey = String(Math.min(ctx.slot, 5));
  // The first item is a lane item (D-177): one that cannot be finished
  // before the lane phase ends (D-020 laneEndSeconds) at this role's income
  // and the estimated gold in hand ranks after those that can, as long as
  // enough of them remain to fill the picks. Later slots are not affected.
  const laneEnd = DEFAULT_ITEM_CONTEXT_CONFIG.laneEndSeconds;
  const firstItem = ctx.slot === 1 && input.stage !== 'starter' && state.time < laneEnd;
  const afterLane = (p: Planned): boolean => firstItem && state.time + p.seconds > laneEnd;
  const laneFirst = (scored: readonly Scored[]): Scored[] => {
    const inLane = scored.filter((x) => !afterLane(x.planned));
    if (!firstItem || inLane.length < config.topItems) return [...scored];
    return [...inLane, ...scored.filter((x) => afterLane(x.planned))];
  };
  const waitScale = ctx.baseHorizonSeconds / Math.max(ctx.horizonSeconds, 1);
  const toPick = (s: Scored, all: readonly Scored[], sd: number, w: TermWeights): DraftPick => {
    const p = s.planned;
    const reasons: { weight: number; reason: DraftReason }[] = [];
    const logs = all.map((x) => Math.log(Math.max(x.prior?.p ?? 1e-9, 1e-9)));
    const meanLog = logs.reduce((a, b) => a + b, 0) / Math.max(logs.length, 1);
    if (s.prior !== null && s.prior.level !== 'model' && s.prior.share > 0) {
      const lift = Math.log(Math.max(s.prior.p, 1e-9)) - meanLog;
      if (lift > 0) {
        reasons.push({
          weight: lift,
          reason: {
            kind: 'observed',
            share: s.prior.share,
            n: s.prior.n,
            players: s.prior.players,
            level: s.prior.level,
            slot: Math.min(ctx.slot, 5),
          },
        });
      }
    }
    CONTEXT_KINDS.forEach((kind) => {
      const lift = (s.prior?.lift[kind] ?? 0) * config.liftWeight[kind];
      if (lift > 0.15) {
        reasons.push({ weight: lift, reason: { kind: 'context', context: contextKeys[kind] } });
      }
    });
    // Finishing soon and while the lane lasts: both timing parts of the score.
    const timing = (x: Planned): number =>
      config.laneValueWeight[role] * laneShare(state.time, x.seconds, ctx.laneFocus) -
      config.affordWeight[role] * (x.seconds / 60) * waitScale;
    const meanTiming = all.reduce((acc, x) => acc + timing(x.planned), 0) / Math.max(all.length, 1);
    const sooner = timing(p) - meanTiming;
    if (sooner > 0.3)
      reasons.push({ weight: sooner, reason: { kind: 'soon', seconds: p.seconds } });
    // Each term's share of this item's lead over the average candidate.
    VALUE_TERMS.forEach((t, i) => {
      const own = (x: Planned): number =>
        (beta + gamma) * w[t] * (x.mean[i] ?? 0) - gamma * base[t] * (x.neutralMean[i] ?? 0);
      const avg = all.reduce((acc, x) => acc + own(x.planned), 0) / Math.max(all.length, 1);
      const lift = (own(p) - avg) / sd;
      const gain = p.final[i] ?? 0;
      if (lift > 0.1 && gain > 0.005) {
        reasons.push({ weight: lift, reason: { kind: 'term', term: t, gain } });
      }
    });
    reasons.sort((a, b) => b.weight - a.weight);
    const after = [...owned, p.itemId];
    const status = value.status(after);
    const own = (names: readonly string[]): string[] => {
      const mine = new Set(
        p.entry.effects.map(
          (e) => e.name ?? `${p.entry.name} (${e.active ? 'active' : 'passive'})`,
        ),
      );
      return names.filter((n) => mine.has(n));
    };
    const gains = {} as Record<ValueTerm, number>;
    VALUE_TERMS.forEach((t, i) => (gains[t] = p.final[i] ?? 0));
    return {
      itemId: p.itemId,
      score: s.score,
      reasons: reasons.slice(0, 3).map((r) => r.reason),
      unvalued: own(status.unvalued),
      partlyValued: own(status.partlyValued),
      unreadCounts: own(status.unreadCounts),
      inactive: own(status.inactive),
      seconds: p.seconds,
      firstStep: p.firstStep,
      prior: s.prior,
      gains,
      afterLane: afterLane(p),
    };
  };

  const rank = (
    kind: Kind,
    key: string,
    w: TermWeights,
    planned: readonly Planned[],
    keys = contextKeys,
  ) => {
    const { scored, sd } = score(
      planned,
      w,
      base,
      priorsFor(key, planned, keys),
      role,
      config,
      state.time,
      ctx.laneFocus,
      waitScale,
    );
    return { scored, sd };
  };

  const mainKind: Kind = input.stage === 'starter' ? 'starter' : 'legendary';
  const mainPlanned = plan(mainKind);
  const ranked = rank(mainKind, slotKey, weights, mainPlanned);
  const main = { ...ranked, scored: laneFirst(ranked.scored) };
  const picks = main.scored
    .slice(0, config.topItems)
    .map((s) => toPick(s, main.scored, main.sd, weights));

  let boots: DraftPick | null = null;
  if (!hasBoots && input.stage !== 'starter') {
    const bootsPlanned = plan('boots');
    const ranked = rank('boots', 'boots', weights, bootsPlanned);
    const best = ranked.scored[0];
    boots = best === undefined ? null : toPick(best, ranked.scored, ranked.sd, weights);
  }

  const scenarios =
    input.scenarios === true && input.stage !== 'starter'
      ? (() => {
          const forced = (sign: number): ItemId[] => {
            const v = sign * config.lead.scenario;
            const w = gameWeights(base, v, v, ctx.frontlineNeed, config);
            // The observed lifts follow the forced lead too, not the real one.
            const label = leadLabel(v, config);
            const keys = { ...contextKeys, team: `team:${label}`, me: `me:${label}` };
            return laneFirst(rank(mainKind, slotKey, w, mainPlanned, keys).scored)
              .slice(0, config.topItems)
              .map((s) => s.planned.itemId);
          };
          return { ahead: forced(1), behind: forced(-1) };
        })()
      : undefined;

  const field = ctx.enemies.reduce(
    (s, e) => s + (e.profile.damage === 'AD' ? 1 : e.profile.damage === 'AP' ? 0 : 0.5) * e.weight,
    0,
  );
  return {
    myLead: leadLabel(ctx.myLead, config),
    teamLead: leadLabel(ctx.teamLead, config),
    physicalShare: ctx.enemies.length === 0 ? 0.5 : field,
    fedEnemies: ctx.fedEnemies,
    fedAllies: ctx.fedAllies.filter((id) => id !== state.me.championId),
    slot: ctx.slot,
    goldInHand: ctx.goldInHand,
    picks,
    boots,
    ...(scenarios !== undefined ? { scenarios } : {}),
  };
}
