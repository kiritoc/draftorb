/**
 * @draftorb/engine — "Stands out in this game" (D-177, PROPOSED, measurement
 * only). The ranking keeps the observed order; with priors a situational
 * item rarely reaches the shown options. This pick looks elsewhere: among
 * the candidates the screen does not show, the item whose value this game
 * raises most over its value against the neutral field.
 *
 * - Candidates: those the ranking plans (purchasable, not owned, not
 *   excluded, no blocking uniqueness group), minus the shown options. At the
 *   first item the lane rule holds: an item finished only after the lane
 *   phase is never the pick while enough items can be finished in lane.
 *   Affordability is what the ranking already uses: the value is averaged
 *   over the slot's horizon along the purchase path, so a late item earns
 *   little of it.
 * - Context part: value in this game (game weights, real field) minus value
 *   against the neutral field (base weights, no lead), in standard
 *   deviations of the candidates' game values (the scale of `z` and `zc`).
 * - The pick exists only above `threshold`.
 * - Reason, from the engine's numbers: the value term with the largest
 *   context part, and what moves that term most: a Battlefield signal (its
 *   part is what the term loses when that signal alone is set to its
 *   neutral value) or a weight (my lead, my team's lead, the team's
 *   frontline need).
 *
 * Pure. Not used by the ranking or the screen.
 */

import type { ItemId } from '@draftorb/shared';

import { DEFAULT_ITEM_CONTEXT_CONFIG } from '../config.js';
import { planPurchase } from './build-path.js';
import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  VALUE_TERMS,
  type TermWeights,
  type ValueTerm,
} from './draft-config.js';
import { gameWeights, prepareDraft, type DraftItemInput, type Kind } from './draft.js';
import { neutralField, termVector, valuer, type Battlefield } from './draft-value.js';

/** The Battlefield signals the neutral field replaces (its own test checks the list). */
export const STANDOUT_SIGNALS = [
  'physicalShare',
  'healing',
  'shields',
  'burst',
  'crowdControl',
  'autoReliance',
  'critShare',
  'allyHealing',
  'allyShielding',
  'alliesPhysical',
  'alliesBring',
] as const satisfies readonly (keyof Battlefield)[];

export type StandoutSignal =
  (typeof STANDOUT_SIGNALS)[number] | 'myLead' | 'teamLead' | 'frontlineNeed';

export interface StandoutOptions {
  /** Item ids the screen shows (the picks and the boots); never the pick. */
  readonly shown: readonly ItemId[];
  /** Minimum context part, in standard deviations of the game values. */
  readonly threshold: number;
  /** Measurement: the same game against the neutral field, with no lead. */
  readonly neutralGame?: boolean;
}

export interface StandoutPick {
  readonly itemId: ItemId;
  /** Context part, in standard deviations of the candidates' game values. */
  readonly context: number;
  /** Context part per value term (they sum to `context`). */
  readonly terms: Readonly<Record<ValueTerm, number>>;
  /** The term with the largest context part. */
  readonly term: ValueTerm;
  /** Part of that term's context part each source carries. */
  readonly signals: Readonly<Record<StandoutSignal, number>>;
  /** The source with the largest part. */
  readonly signal: StandoutSignal;
  readonly seconds: number;
  /** Finished only after the lane phase (first item); never true for a pick in lane. */
  readonly afterLane: boolean;
}

const dot = (w: TermWeights, v: readonly number[]): number =>
  VALUE_TERMS.reduce((s, t, i) => s + w[t] * (v[i] ?? 0), 0);

/** Largest entry, ties broken by key order. */
function argmax<K extends string>(values: Readonly<Record<K, number>>, keys: readonly K[]): K {
  let best = keys[0] as K;
  for (const k of keys) if (values[k] > values[best]) best = k;
  return best;
}

export function standoutPick(input: DraftItemInput, options: StandoutOptions): StandoutPick | null {
  const neutralGame = options.neutralGame === true;
  const settings = input.config ?? DEFAULT_DRAFT_ITEM_CONFIG;
  const prep = prepareDraft(
    input,
    neutralGame ? { field: (built) => neutralField(built, settings) } : {},
  );
  const { ctx, config, base, value, owned, field } = prep;
  const lead = (my: number, team: number, need: number): TermWeights =>
    gameWeights(base, my, team, need, config);
  const myLead = neutralGame ? 0 : ctx.myLead;
  const teamLead = neutralGame ? 0 : ctx.teamLead;
  const weights = lead(myLead, teamLead, ctx.frontlineNeed);

  const kind: Kind = input.stage === 'starter' ? 'starter' : 'legendary';
  const planned = prep.plan(kind);
  if (planned.length === 0) return null;
  const values = planned.map((p) => dot(weights, p.mean));
  const n = values.length;
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / n) || 1;

  // The ranking's first-item rule.
  const laneEnd = DEFAULT_ITEM_CONTEXT_CONFIG.laneEndSeconds;
  const firstItem = ctx.slot === 1 && input.stage !== 'starter' && input.state.time < laneEnd;
  const afterLane = (seconds: number): boolean => firstItem && input.state.time + seconds > laneEnd;
  const inLane = planned.filter((p) => !afterLane(p.seconds)).length;
  const laneRule = firstItem && inLane >= config.topItems;

  const shown = new Set(options.shown);
  const termParts = (p: (typeof planned)[number]): Record<ValueTerm, number> => {
    const out = {} as Record<ValueTerm, number>;
    VALUE_TERMS.forEach((t, i) => {
      out[t] = (weights[t] * (p.mean[i] ?? 0) - base[t] * (p.neutralMean[i] ?? 0)) / sd;
    });
    return out;
  };
  let best: { p: (typeof planned)[number]; context: number } | null = null;
  for (const p of planned) {
    if (shown.has(p.itemId) || (laneRule && afterLane(p.seconds))) continue;
    const context = (dot(weights, p.mean) - dot(base, p.neutralMean)) / sd;
    if (
      best === null ||
      context > best.context ||
      (context === best.context && p.itemId < best.p.itemId)
    ) {
      best = { p, context };
    }
  }
  if (best === null || !(best.context >= options.threshold)) return null;

  const { p } = best;
  const terms = termParts(p);
  const term = argmax(terms, VALUE_TERMS);
  const i = VALUE_TERMS.indexOf(term);
  const meanT = p.mean[i] ?? 0;

  // Weights: the part of the term a lead or the frontline need adds.
  const signals = {} as Record<StandoutSignal, number>;
  signals.myLead = ((weights[term] - lead(0, teamLead, ctx.frontlineNeed)[term]) * meanT) / sd;
  signals.teamLead = ((weights[term] - lead(myLead, 0, ctx.frontlineNeed)[term]) * meanT) / sd;
  signals.frontlineNeed = ((weights[term] - lead(myLead, teamLead, 0)[term]) * meanT) / sd;

  // Field: what the term loses when one signal alone takes its neutral value,
  // along the same purchase path (chosen on the real terms, as the ranking does).
  const neutral = neutralField(field, config);
  const baseVector = [...VALUE_TERMS.map((t) => base[t]), ...VALUE_TERMS.map(() => 0)];
  for (const s of STANDOUT_SIGNALS) {
    const alone = valuer(ctx, input.shop, owned, config, false, { [s]: neutral[s] }, field);
    const purchase = planPurchase({
      target: p.itemId,
      items: input.items,
      fallbackCost: p.entry.cost,
      owned,
      value: (inventory) => [
        ...termVector(value.terms(inventory)),
        ...termVector(alone.terms(inventory)),
      ],
      weights: baseVector,
      goldInHand: ctx.goldInHand,
      goldPerSecond: ctx.goldPerSecond,
      horizonSeconds: ctx.horizonSeconds,
    });
    const without = purchase.mean[VALUE_TERMS.length + i] ?? 0;
    signals[s] = (weights[term] * (meanT - without)) / sd;
  }
  const sources: readonly StandoutSignal[] = [
    ...STANDOUT_SIGNALS,
    'myLead',
    'teamLead',
    'frontlineNeed',
  ];
  return {
    itemId: p.itemId,
    context: best.context,
    terms,
    term,
    signals,
    signal: argmax(signals, sources),
    seconds: p.seconds,
    afterLane: afterLane(p.seconds),
  };
}
