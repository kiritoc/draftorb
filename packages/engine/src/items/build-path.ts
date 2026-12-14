/**
 * When an item pays off (D-177): its missing components are bought one by
 * one, first from the gold in hand, then at the role's income, each adding
 * its stats before the item is finished. The value of every term is averaged
 * over a horizon that starts now, so an item finished sooner, or half-built
 * already, beats the same value bought later. Pure.
 */

import type { ItemId, ItemsMap } from '@draftorb/shared';

interface Node {
  readonly id: ItemId;
  readonly cost: number;
  readonly children: Node[];
  bought: boolean;
}

export interface PurchaseStep {
  readonly itemId: ItemId;
  readonly gold: number;
  /** Seconds from now until affordable. */
  readonly seconds: number;
}

export interface Purchase {
  readonly steps: readonly PurchaseStep[];
  /** Seconds from now until the item is finished. */
  readonly seconds: number;
  /** Gold still to pay for the item (owned components deducted). */
  readonly gold: number;
  /** Term values of the finished inventory, relative to the current one. */
  readonly final: readonly number[];
  /** Term values averaged over the horizon, purchase path included. */
  readonly mean: readonly number[];
}

export interface PurchaseInput {
  readonly target: ItemId;
  readonly items: ItemsMap;
  /** Used when the catalog does not price the target. */
  readonly fallbackCost: number;
  readonly owned: readonly ItemId[];
  /** Term values of an inventory, relative to the current one. */
  readonly value: (inventory: readonly ItemId[]) => readonly number[];
  /** Weights that turn term values into one number to pick the next component. */
  readonly weights: readonly number[];
  readonly goldInHand: number;
  readonly goldPerSecond: number;
  readonly horizonSeconds: number;
}

function tree(id: ItemId, items: ItemsMap, fallback: number, depth: number): Node {
  const item = items[String(id)];
  const total = item?.goldTotal ?? fallback;
  const children =
    depth < 4 ? (item?.from ?? []).map((c) => tree(Number(c), items, 0, depth + 1)) : [];
  const parts = children.reduce((s, c) => s + (items[String(c.id)]?.goldTotal ?? 0), 0);
  return { id, cost: Math.max(0, total - parts), children, bought: false };
}

/** Marks what is already owned (with everything under it) and frees its slot. */
function consume(node: Node, pool: ItemId[]): void {
  const at = pool.indexOf(node.id);
  if (at >= 0) {
    pool.splice(at, 1);
    const mark = (n: Node): void => {
      n.bought = true;
      n.children.forEach(mark);
    };
    mark(node);
    return;
  }
  node.children.forEach((child) => consume(child, pool));
}

const nodes = (node: Node): Node[] => [node, ...node.children.flatMap(nodes)];
/** Bought nodes not yet merged into a bought parent. */
const held = (node: Node): ItemId[] => (node.bought ? [node.id] : node.children.flatMap(held));
const dot = (a: readonly number[], b: readonly number[]): number =>
  a.reduce((s, v, i) => s + v * (b[i] ?? 0), 0);

export function planPurchase(input: PurchaseInput): Purchase {
  const root = tree(input.target, input.items, input.fallbackCost, 0);
  const others = [...input.owned];
  root.children.forEach((child) => consume(child, others));
  const inventory = (): ItemId[] => [...others, ...held(root)];
  const horizon = Math.max(1, input.horizonSeconds);
  const rate = Math.max(input.goldPerSecond, 0.01);
  const at = (gold: number): number => Math.max(0, gold - input.goldInHand) / rate;

  const steps: PurchaseStep[] = [];
  let gold = 0;
  let value = input.value(inventory());
  const area = value.map(() => 0);
  let clock = 0;
  const accrue = (until: number): void => {
    const end = Math.min(until, horizon);
    value.forEach((v, i) => {
      area[i] = (area[i] ?? 0) + v * Math.max(0, end - clock);
    });
    clock = Math.max(clock, end);
  };
  while (!root.bought) {
    const best = nodes(root)
      .filter((n) => !n.bought && n.children.every((c) => c.bought))
      .map((node) => {
        node.bought = true;
        const after = input.value(inventory());
        node.bought = false;
        const gain = dot(after, input.weights) - dot(value, input.weights);
        return { node, after, rate: gain / Math.max(node.cost, 1) };
      })
      .sort((a, b) => b.rate - a.rate || a.node.cost - b.node.cost || a.node.id - b.node.id)[0];
    if (best === undefined) break;
    gold += best.node.cost;
    const seconds = at(gold);
    accrue(seconds);
    best.node.bought = true;
    value = best.after;
    steps.push({ itemId: best.node.id, gold: best.node.cost, seconds });
  }
  accrue(horizon);
  return {
    steps,
    seconds: at(gold),
    gold,
    final: value,
    mean: area.map((a) => a / horizon),
  };
}
