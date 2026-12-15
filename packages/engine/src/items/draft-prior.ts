/**
 * @draftorb/engine — Observed finished-item order as the ranking prior (D-177).
 *
 * The probability that this champion buys an item as its next finished item
 * is estimated level by level, each level shrunk toward the next broader one
 * with a pseudo-count (Dirichlet back-off):
 *
 *   item value (softmax of the model's standardised value)
 *     <- role at this slot <- champion class at this slot <- champion.
 *
 * The broadest level is the model itself, so an item no one bought yet
 * (new this patch) still gets a share from what it does in this game.
 *
 * Context lifts: how much more (or less) often players bought each item in
 * this game's context (enemy damage profile, my team's lead, my own lead)
 * than at the same slot overall, at the role level and then the class level,
 * each shrunk toward 1. They move the champion prior in the direction
 * players move, by an amount the data supports.
 *
 * Counts are observations ("players bought it here"), never win rates. Pure.
 */

import type { ChampionClass, ChampionId, ItemId, ItemPriorsExport } from '@draftorb/shared';

import type { DraftItemConfig } from './draft-config.js';
import { leadLabel, type GameContext } from './draft-context.js';

export type PriorLevel = 'champion' | 'class' | 'role' | 'model';
export const CONTEXT_KINDS = ['profile', 'team', 'me'] as const;
export type ContextKind = (typeof CONTEXT_KINDS)[number];

export interface PriorShare {
  /** Probability after back-off (sums to 1 over the candidates). */
  readonly p: number;
  /** Most specific level with observations for this slot. */
  readonly level: PriorLevel;
  /** Observed share at that level, among the candidates (0 when unobserved). */
  readonly share: number;
  /** Purchases counted at that level. */
  readonly n: number;
  /** Distinct players behind that level (D-102); 0 at the model level. */
  readonly players: number;
  /** Log context lift per kind (0 = players buy it as often here as overall). */
  readonly lift: Readonly<Record<ContextKind, number>>;
}

type Counts = Readonly<Record<string, number>> | undefined;

const total = (counts: Counts, ids: readonly ItemId[]): number =>
  ids.reduce((s, id) => s + (counts?.[String(id)] ?? 0), 0);

/** Enemy damage profile bucket of a physical share (threat and lane weighted). */
export function damageProfileKey(physicalShare: number): 'AD' | 'AP' | 'mixed' {
  if (physicalShare >= 0.65) return 'AD';
  if (physicalShare <= 0.4) return 'AP';
  return 'mixed';
}

/** Context keys of a game, the same for the export and the live ranking. */
export function priorContextKeys(
  ctx: GameContext,
  config: DraftItemConfig,
): Readonly<Record<ContextKind, string>> {
  const physical =
    ctx.enemies.length === 0
      ? 0.5
      : ctx.enemies.reduce(
          (s, e) =>
            s + (e.profile.damage === 'AD' ? 1 : e.profile.damage === 'AP' ? 0 : 0.5) * e.weight,
          0,
        );
  return {
    profile: `profile:${ctx.enemies.length === 0 ? 'unknown' : damageProfileKey(physical)}`,
    team: `team:${leadLabel(ctx.teamLead, config)}`,
    me: `me:${leadLabel(ctx.myLead, config)}`,
  };
}

/** One Dirichlet step: counts shrunk toward `parent` (both over `ids`). */
function shrink(
  counts: Counts,
  parent: ReadonlyMap<ItemId, number>,
  ids: readonly ItemId[],
  k: number,
): Map<ItemId, number> | null {
  const n = total(counts, ids);
  if (counts === undefined || n <= 0) return null;
  return new Map(
    ids.map((id) => [id, ((counts[String(id)] ?? 0) + k * (parent.get(id) ?? 0)) / (n + k)]),
  );
}

function normalised(values: ReadonlyMap<ItemId, number>): Map<ItemId, number> {
  const sum = [...values.values()].reduce((s, v) => s + v, 0) || 1;
  return new Map([...values].map(([id, v]) => [id, v / sum]));
}

/**
 * Prior over `candidates` for the next finished item (or `slotKey` "boots").
 * `modelShare` is the broadest level (sums to 1 over the candidates).
 */
export function priorShares(input: {
  readonly priors: ItemPriorsExport | undefined;
  readonly slotKey: string;
  readonly championId: ChampionId;
  readonly championClass: ChampionClass;
  readonly candidates: readonly ItemId[];
  readonly modelShare: ReadonlyMap<ItemId, number>;
  readonly contextKeys?: Readonly<Record<ContextKind, string>>;
  readonly config: DraftItemConfig;
}): Map<ItemId, PriorShare> {
  const { candidates, config } = input;
  const slot = input.priors?.slots[input.slotKey];
  const strength = config.priorStrength;
  const model = new Map(candidates.map((id) => [id, input.modelShare.get(id) ?? 0]));
  const role = shrink(slot?.role, model, candidates, strength.role) ?? model;
  const klass =
    shrink(slot?.classes[input.championClass], role, candidates, strength.klass) ?? role;
  const champion =
    shrink(slot?.champions[String(input.championId)], klass, candidates, strength.champion) ??
    klass;
  const deepest = [
    { level: 'champion' as const, counts: slot?.champions[String(input.championId)] },
    { level: 'class' as const, counts: slot?.classes[input.championClass] },
    { level: 'role' as const, counts: slot?.role },
  ].find((l) => total(l.counts, candidates) > 0);

  // Context lifts: role level first, then class level shrunk toward it.
  const lifts = new Map<ItemId, Record<ContextKind, number>>(
    candidates.map((id) => [id, { profile: 0, team: 0, me: 0 }]),
  );
  // The baseline of a context is the sum of its siblings (every value of the
  // same kind), counted under the same D-102 gate, so an item thinned out by
  // the gate is not read as "bought less in this context".
  for (const kind of CONTEXT_KINDS) {
    const key = input.contextKeys?.[kind];
    const rows = key === undefined ? undefined : slot?.contexts?.[key];
    if (rows === undefined || slot === undefined) continue;
    const siblings = Object.entries(slot.contexts)
      .filter(([k]) => k.startsWith(`${kind}:`))
      .map(([, v]) => v);
    const k = config.liftStrength;
    // Lift = share in this context / share over its siblings, the context
    // share shrunk toward the sibling share (times the broader level's lift).
    // An item never bought at this level carries no information: lift 1.
    const lift = (
      own: Counts,
      sum: (row: (typeof siblings)[number]) => Counts,
      parentLift: ReadonlyMap<ItemId, number>,
    ): Map<ItemId, number> => {
      const base = new Map(
        candidates.map((id) => [id, siblings.reduce((s, r) => s + (sum(r)?.[String(id)] ?? 0), 0)]),
      );
      const nBase = [...base.values()].reduce((s, v) => s + v, 0);
      if (nBase <= 0) return new Map(parentLift);
      const nOwn = total(own, candidates);
      const prior = normalised(
        new Map(
          candidates.map((id) => [id, ((base.get(id) ?? 0) / nBase) * (parentLift.get(id) ?? 1)]),
        ),
      );
      return new Map(
        candidates.map((id) => {
          const b = (base.get(id) ?? 0) / nBase;
          if (b <= 0) return [id, parentLift.get(id) ?? 1];
          const c = ((own?.[String(id)] ?? 0) + k * (prior.get(id) ?? 0)) / (nOwn + k);
          return [id, c / b];
        }),
      );
    };
    const ones = new Map(candidates.map((id) => [id, 1]));
    const roleLift = lift(rows.role, (r) => r.role, ones);
    const classLift = lift(
      rows.classes[input.championClass],
      (r) => r.classes[input.championClass],
      roleLift,
    );
    for (const id of candidates) {
      const entry = lifts.get(id);
      if (entry !== undefined) entry[kind] = Math.log(Math.max(classLift.get(id) ?? 1, 1e-12));
    }
  }

  const result = new Map<ItemId, PriorShare>();
  for (const id of candidates) {
    result.set(id, {
      p: champion.get(id) ?? 0,
      level: deepest?.level ?? 'model',
      share:
        deepest === undefined
          ? 0
          : (deepest.counts?.[String(id)] ?? 0) / total(deepest.counts, candidates),
      n: deepest === undefined ? 0 : total(deepest.counts, candidates),
      players:
        deepest === undefined || slot === undefined
          ? 0
          : deepest.level === 'champion'
            ? (slot.championPlayers?.[String(input.championId)] ?? 0)
            : deepest.level === 'class'
              ? (slot.classPlayers?.[input.championClass] ?? 0)
              : slot.players,
      lift: lifts.get(id) ?? { profile: 0, team: 0, me: 0 },
    });
  }
  return result;
}
