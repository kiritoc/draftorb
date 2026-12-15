/**
 * @draftorb/etl — Calibration of the draft item model on recorded shop
 * decisions (D-177).
 *
 * Fits, by maximum likelihood of the item actually bought among all
 * candidates: the term weights and the analytic weight of each role, the
 * prior pseudo-counts and the value temperature. Protocol (no memorising):
 * the training patches are split by match parity; the priors are counted on
 * the even matches, the parameters fitted on the odd ones, and the result is
 * checked on later patches by `item-model-report` (priors from all training
 * matches, decisions never seen). Pure apart from the progress callback.
 */

import {
  DEFAULT_DRAFT_ITEM_CONFIG,
  CONTEXT_KINDS,
  gameWeights,
  laneShare,
  prepareDraft,
  priorContextKeys,
  priorShares,
  standardise,
  VALUE_TERMS,
  type DraftItemConfig,
  type TermWeights,
  type ValueTerm,
} from '@draftorb/engine';
import type { ChampionClass, ItemPriorsExport, Role } from '@draftorb/shared';

import type { ModelData } from '../item-model-report';
import { legendarySlot } from './report';
import type { DecisionRecord } from './types';

/** One decision, reduced to what the likelihood needs. */
export interface DecisionFeatures {
  readonly role: Role;
  readonly klass: ChampionClass;
  readonly myLead: number;
  readonly teamLead: number;
  readonly need: number;
  /** Candidate x term path-averaged values. */
  readonly mean: readonly (readonly number[])[];
  /** The same against an average enemy team. */
  readonly neutralMean: readonly (readonly number[])[];
  /** Candidate counts at role / class / champion level (prior side). */
  readonly counts: readonly (readonly [number, number, number])[];
  readonly totals: readonly [number, number, number];
  /** Candidate log context lifts, in `CONTEXT_KINDS` order. */
  readonly lifts: readonly (readonly number[])[];
  /** Candidate minutes until finished. */
  readonly minutes: readonly number[];
  /** Candidate lane value (`laneShare`). */
  readonly lane: readonly number[];
  /** Index of the item bought among the candidates. */
  readonly bought: number;
}

export function extractFeatures(
  record: DecisionRecord,
  data: ModelData,
  priors: ItemPriorsExport | undefined,
  config: DraftItemConfig,
  exclude: readonly number[],
): DecisionFeatures | null {
  const { goldDiff: _hidden, ...state } = record.state;
  const prep = prepareDraft({
    state,
    shop: data.shop,
    profiles: data.profiles,
    items: data.items,
    role: record.role,
    lane: record.lane,
    exclude,
    config,
    ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
  });
  const planned = prep.plan('legendary');
  const bought = planned.findIndex((p) => p.itemId === record.bought);
  if (bought < 0) return null;
  const slot = priors?.slots[String(Math.min(5, legendarySlot(record, data.shop)))];
  const levels = [
    slot?.role,
    slot?.classes[prep.ctx.me.class],
    slot?.champions[String(record.champ)],
  ] as const;
  const counts = planned.map(
    (p) =>
      levels.map((c) => c?.[String(p.itemId)] ?? 0) as unknown as readonly [number, number, number],
  );
  const totals = [0, 1, 2].map((l) => counts.reduce((s, c) => s + (c[l] ?? 0), 0)) as unknown as [
    number,
    number,
    number,
  ];
  const shares = priorShares({
    priors,
    slotKey: String(Math.min(5, legendarySlot(record, data.shop))),
    championId: record.champ,
    championClass: prep.ctx.me.class,
    candidates: planned.map((p) => p.itemId),
    modelShare: new Map(planned.map((p) => [p.itemId, 1 / planned.length])),
    contextKeys: priorContextKeys(prep.ctx, config),
    config,
  });
  return {
    role: record.role,
    klass: prep.ctx.me.class,
    lifts: planned.map((p) => CONTEXT_KINDS.map((k) => shares.get(p.itemId)?.lift[k] ?? 0)),
    minutes: planned.map((p) => p.seconds / 60),
    lane: planned.map((p) => laneShare(state.time, p.seconds, prep.ctx.laneFocus)),
    myLead: prep.ctx.myLead,
    teamLead: prep.ctx.teamLead,
    need: prep.ctx.frontlineNeed,
    mean: planned.map((p) => p.mean),
    neutralMean: planned.map((p) => p.neutralMean),
    counts,
    totals,
    bought,
  };
}

/** Parameters the fit moves, in the config's own units. */
export interface FitParams {
  readonly termWeights: Readonly<Record<Role, TermWeights>>;
  readonly analyticWeight: Readonly<Record<Role, number>>;
  readonly contextWeight: Readonly<Record<Role, number>>;
  readonly affordWeight: Readonly<Record<Role, number>>;
  readonly laneValueWeight: Readonly<Record<Role, number>>;
  readonly liftWeight: { readonly profile: number; readonly team: number; readonly me: number };
  readonly priorStrength: {
    readonly role: number;
    readonly klass: number;
    readonly champion: number;
  };
  readonly analyticTemperature: number;
}

/** Log-likelihood of one decision and whether the item was in the top 3. */
export function decisionLikelihood(
  f: DecisionFeatures,
  params: FitParams,
  config: DraftItemConfig,
): { ll: number; top3: boolean; top: number } {
  const role = params.termWeights[f.role];
  const klass = config.classScale[f.klass];
  const base = {} as Record<ValueTerm, number>;
  for (const t of VALUE_TERMS) base[t] = role[t] * klass[t];
  const w = gameWeights(base, f.myLead, f.teamLead, f.need, config);
  const wv = VALUE_TERMS.map((t) => w[t]);
  const bv = VALUE_TERMS.map((t) => base[t]);
  const values = f.mean.map((m) => m.reduce((s, v, i) => s + v * (wv[i] ?? 0), 0));
  const neutral = f.neutralMean.map((m) => m.reduce((s, v, i) => s + v * (bv[i] ?? 0), 0));
  const { z, zc } = standardise(values, neutral);
  const t = params.analyticTemperature;
  const maxZ = Math.max(...z);
  const e = z.map((v) => Math.exp(t * (v - maxZ)));
  const sum = e.reduce((s, v) => s + v, 0);
  const ks = [params.priorStrength.role, params.priorStrength.klass, params.priorStrength.champion];
  const beta = params.analyticWeight[f.role];
  const gamma = params.contextWeight[f.role];
  const delta = params.affordWeight[f.role];
  const laneW = params.laneValueWeight[f.role];
  const alpha = CONTEXT_KINDS.map((k) => params.liftWeight[k]);
  const logits = z.map((zi, i) => {
    let p = (e[i] ?? 0) / sum;
    for (let l = 0; l < 3; l += 1) {
      const total = f.totals[l] ?? 0;
      if (total <= 0) continue;
      const k = ks[l] ?? 1;
      p = ((f.counts[i]?.[l] ?? 0) + k * p) / (total + k);
    }
    const lift = (f.lifts[i] ?? []).reduce((acc, v, j) => acc + v * (alpha[j] ?? 0), 0);
    return (
      Math.log(Math.max(p, 1e-12)) +
      lift +
      beta * zi +
      gamma * (zc[i] ?? 0) -
      delta * (f.minutes[i] ?? 0) +
      laneW * (f.lane[i] ?? 0)
    );
  });
  const top = Math.max(...logits);
  const lse = top + Math.log(logits.reduce((s, v) => s + Math.exp(v - top), 0));
  const mine = logits[f.bought] ?? -Infinity;
  const better = logits.filter((v) => v > mine).length;
  return { ll: mine - lse, top3: better < 3, top: logits.indexOf(top) };
}

/** Context weights scaled by `m` (lifts and the matchup/lead part of the value). */
export function scaleContext(
  params: FitParams,
  m: { lift: number; value: number; lane?: number },
): FitParams {
  const contextWeight = Object.fromEntries(
    Object.entries(params.contextWeight).map(([r, v]) => [r, v * m.value]),
  ) as Record<Role, number>;
  const laneValueWeight = Object.fromEntries(
    Object.entries(params.laneValueWeight).map(([r, v]) => [r, v * (m.lane ?? 1)]),
  ) as Record<Role, number>;
  return {
    ...params,
    contextWeight,
    laneValueWeight,
    liftWeight: {
      profile: params.liftWeight.profile * m.lift,
      team: params.liftWeight.team * m.lift,
      me: params.liftWeight.me * m.lift,
    },
  };
}

export interface SweepRow {
  readonly lift: number;
  readonly value: number;
  readonly lane?: number;
  readonly ll: number;
  readonly top3: number;
  /** Share of decisions whose top pick differs from the same model without context. */
  readonly changed: number;
}

/**
 * Validation trade-off between agreement with purchases and context weight:
 * for each multiplier pair, the mean log-likelihood, top-3 agreement and how
 * often the context changes the top pick.
 */
export function sweepContext(
  features: readonly DecisionFeatures[],
  params: FitParams,
  config: DraftItemConfig,
  multipliers: readonly { lift: number; value: number; lane?: number }[],
): SweepRow[] {
  const none = scaleContext(params, { lift: 0, value: 0 });
  const plain = features.map((f) => decisionLikelihood(f, none, config).top);
  return multipliers.map((m) => {
    const scaled = scaleContext(params, m);
    let ll = 0;
    let top3 = 0;
    let changed = 0;
    features.forEach((f, i) => {
      const r = decisionLikelihood(f, scaled, config);
      ll += r.ll;
      if (r.top3) top3 += 1;
      if (r.top !== plain[i]) changed += 1;
    });
    const n = Math.max(features.length, 1);
    return { ...m, ll: ll / n, top3: top3 / n, changed: changed / n };
  });
}

export function meanLikelihood(
  features: readonly DecisionFeatures[],
  params: FitParams,
  config: DraftItemConfig,
): { ll: number; top3: number } {
  let ll = 0;
  let top3 = 0;
  for (const f of features) {
    const r = decisionLikelihood(f, params, config);
    ll += r.ll;
    if (r.top3) top3 += 1;
  }
  const n = Math.max(features.length, 1);
  return { ll: ll / n, top3: top3 / n };
}

const ROLES: readonly Role[] = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];

/** Log-space parameter vector <-> FitParams (weights stay positive). */
function unpack(theta: readonly number[], roles: readonly Role[], start: FitParams): FitParams {
  let i = 0;
  const next = (): number => theta[i++] ?? 0;
  const termWeights = { ...start.termWeights } as Record<Role, TermWeights>;
  const analyticWeight = { ...start.analyticWeight } as Record<Role, number>;
  const contextWeight = { ...start.contextWeight } as Record<Role, number>;
  const affordWeight = { ...start.affordWeight } as Record<Role, number>;
  const laneValueWeight = { ...start.laneValueWeight } as Record<Role, number>;
  for (const role of roles) {
    const raw = VALUE_TERMS.map(() => Math.exp(next()));
    const scale = VALUE_TERMS.length / raw.reduce((s, v) => s + v, 0);
    const w = {} as Record<ValueTerm, number>;
    VALUE_TERMS.forEach((t, j) => (w[t] = (raw[j] ?? 1) * scale));
    termWeights[role] = w;
    analyticWeight[role] = Math.exp(next());
    contextWeight[role] = Math.exp(next());
    affordWeight[role] = Math.exp(next());
    laneValueWeight[role] = Math.exp(next());
  }
  return {
    termWeights,
    analyticWeight,
    contextWeight,
    affordWeight,
    laneValueWeight,
    liftWeight: { profile: Math.exp(next()), team: Math.exp(next()), me: Math.exp(next()) },
    priorStrength: { role: Math.exp(next()), klass: Math.exp(next()), champion: Math.exp(next()) },
    analyticTemperature: Math.exp(next()),
  };
}

function pack(params: FitParams, roles: readonly Role[]): number[] {
  const theta: number[] = [];
  for (const role of roles) {
    for (const t of VALUE_TERMS) theta.push(Math.log(Math.max(params.termWeights[role][t], 1e-3)));
    theta.push(Math.log(Math.max(params.analyticWeight[role], 1e-3)));
    theta.push(Math.log(Math.max(params.contextWeight[role], 1e-3)));
    theta.push(Math.log(Math.max(params.affordWeight[role], 1e-3)));
    theta.push(Math.log(Math.max(params.laneValueWeight[role], 1e-3)));
  }
  theta.push(
    Math.log(Math.max(params.liftWeight.profile, 1e-3)),
    Math.log(Math.max(params.liftWeight.team, 1e-3)),
    Math.log(Math.max(params.liftWeight.me, 1e-3)),
    Math.log(params.priorStrength.role),
    Math.log(params.priorStrength.klass),
    Math.log(params.priorStrength.champion),
    Math.log(Math.max(params.analyticTemperature, 1e-3)),
  );
  return theta;
}

/** Per-role parameter count in the packed vector (term weights, analytic, context, afford). */
const ROLE_PARAMS = VALUE_TERMS.length + 4;

/**
 * Adam on central finite differences of the mean log-likelihood. A role's
 * own parameters only move that role's decisions, so their differences are
 * taken on that role's subset (same gradient, a fraction of the cost).
 */
export function fit(
  features: readonly DecisionFeatures[],
  start: FitParams,
  config: DraftItemConfig = DEFAULT_DRAFT_ITEM_CONFIG,
  options: { steps: number; lr: number; onStep?: (step: number, ll: number) => void } = {
    steps: 60,
    lr: 0.08,
  },
): FitParams {
  const roles = ROLES.filter((r) => features.some((f) => f.role === r));
  const byRole = roles.map((r) => features.filter((f) => f.role === r));
  let theta = pack(start, roles);
  const sumLl = (th: readonly number[], subset: readonly DecisionFeatures[]): number => {
    const params = unpack(th, roles, start);
    let ll = 0;
    for (const f of subset) ll += decisionLikelihood(f, params, config).ll;
    return ll;
  };
  const n = Math.max(features.length, 1);
  const m = theta.map(() => 0);
  const v = theta.map(() => 0);
  const h = 1e-3;
  for (let step = 1; step <= options.steps; step += 1) {
    const grad = theta.map((_, j) => {
      const roleIndex = Math.floor(j / ROLE_PARAMS);
      const subset = roleIndex < roles.length ? (byRole[roleIndex] ?? []) : features;
      const up = [...theta];
      const down = [...theta];
      up[j] = (up[j] ?? 0) + h;
      down[j] = (down[j] ?? 0) - h;
      return (sumLl(up, subset) - sumLl(down, subset)) / (2 * h * n);
    });
    theta = theta.map((x, j) => {
      const g = grad[j] ?? 0;
      m[j] = 0.9 * (m[j] ?? 0) + 0.1 * g;
      v[j] = 0.999 * (v[j] ?? 0) + 0.001 * g * g;
      const mh = (m[j] ?? 0) / (1 - 0.9 ** step);
      const vh = (v[j] ?? 0) / (1 - 0.999 ** step);
      return x + (options.lr * mh) / (Math.sqrt(vh) + 1e-8);
    });
    if (options.onStep !== undefined && step % 10 === 0) {
      options.onStep(step, sumLl(theta, features) / n);
    }
  }
  return unpack(theta, roles, start);
}

export function startParams(config: DraftItemConfig = DEFAULT_DRAFT_ITEM_CONFIG): FitParams {
  return {
    termWeights: config.termWeights,
    analyticWeight: config.analyticWeight,
    contextWeight: config.contextWeight,
    affordWeight: config.affordWeight,
    laneValueWeight: config.laneValueWeight,
    liftWeight: config.liftWeight,
    priorStrength: config.priorStrength,
    analyticTemperature: config.analyticTemperature,
  };
}

export function withParams(config: DraftItemConfig, params: FitParams): DraftItemConfig {
  return { ...config, ...params };
}
