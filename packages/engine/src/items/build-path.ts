/**
 * When an item pays off (D-177): components are bought one by one at the
 * role's income, each adding its stats before the item is finished. The score
 * is the mean value over a fixed window, so an early spike beats the same
 * value bought late, and gold left over after completion still counts.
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
  readonly seconds: number;
  readonly gold: number;
  readonly finalValue: number;
  /** Integral of value over the window, completion included. */
  readonly area: number;
}

export interface PurchaseInput {
  readonly target: ItemId;
  readonly items: ItemsMap;
  /** Used when the catalog does not price the target. */
  readonly fallbackCost: number;
  readonly owned: readonly ItemId[];
  /** Value of an inventory, relative to the current one. */
  readonly value: (inventory: readonly ItemId[]) => number;
  readonly goldPerSecond: number;
  readonly windowSeconds: number;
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

export function planPurchase(input: PurchaseInput): Purchase {
  const root = tree(input.target, input.items, input.fallbackCost, 0);
  const others = [...input.owned];
  root.children.forEach((child) => consume(child, others));
  const inventory = (): ItemId[] => [...others, ...held(root)];

  const steps: PurchaseStep[] = [];
  let gold = 0;
  let value = input.value(inventory());
  let area = 0;
  let clock = 0;
  while (!root.bought) {
    const options = nodes(root)
      .filter((n) => !n.bought && n.children.every((c) => c.bought))
      .map((node) => {
        node.bought = true;
        const after = input.value(inventory());
        node.bought = false;
        return { node, after, rate: (after - value) / Math.max(node.cost, 1) };
      })
      .sort((a, b) => b.rate - a.rate || a.node.cost - b.node.cost || a.node.id - b.node.id);
    const best = options[0];
    if (best === undefined) break;
    gold += best.node.cost;
    const at = gold / input.goldPerSecond;
    area += value * Math.max(0, Math.min(at, input.windowSeconds) - clock);
    clock = Math.min(at, input.windowSeconds);
    best.node.bought = true;
    value = best.after;
    steps.push({ itemId: best.node.id, gold: best.node.cost, seconds: at });
  }
  area += value * Math.max(0, input.windowSeconds - clock);
  return { steps, seconds: gold / input.goldPerSecond, gold, finalValue: value, area };
}
