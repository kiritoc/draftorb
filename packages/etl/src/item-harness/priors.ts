/**
 * @draftorb/etl — Observed finished-item order per role, from shop decisions
 * (D-177): the `roles/<ROLE>/item-priors.json` export and the calibration
 * prior are built by the same function.
 *
 * Counts each expert's purchases of a finished item at its slot (finished
 * items owned + 1, slots past 5 merged into 5; tier-2 boots apart under
 * "boots") at three levels: role, champion class, champion. Each player
 * counts at most `cap` times per row and a row needs `minPlayers` distinct
 * players (D-102), so a thin champion has no row and the engine backs off.
 */

import { buildContext, DEFAULT_DRAFT_ITEM_CONFIG, priorContextKeys } from '@draftorb/engine';
import type {
  ChampionClass,
  ChampionProfiles,
  ChampionTagsMap,
  ItemPriorsExport,
  ItemShop,
  ItemsMap,
  Role,
} from '@draftorb/shared';
import { itemPriorsExportSchema } from '@draftorb/shared';

import { isLegendaryDecision, legendarySlot } from './report';
import type { DecisionRecord } from './types';

export interface PriorOptions {
  readonly shop: ItemShop;
  readonly classOf: (championId: number) => ChampionClass;
  /** Context keys of the decision (the engine's `priorContextKeys`). */
  readonly contextOf: (record: DecisionRecord) => readonly string[];
  readonly patch: string;
  readonly patches: readonly string[];
  readonly role: Role;
  /** D-102 per-player cap per row. */
  readonly cap: number;
  /** D-102 minimum distinct players per row. */
  readonly minPlayers: number;
  /** D-022 expert rule (on by default, as for every other item export). */
  readonly expertOnly: boolean;
}

/** Slot key of a decision, or null when it is neither a finished item nor tier-2 boots. */
export function priorSlotKey(record: DecisionRecord, shop: ItemShop): string | null {
  const entry = shop.items[String(record.bought)];
  if (entry?.kind === 'boots' && entry.cost > 300) return 'boots';
  if (!isLegendaryDecision(record, shop)) return null;
  return String(Math.min(5, legendarySlot(record, shop)));
}

interface Row {
  readonly perPlayer: Map<number, number>;
}

/** Incremental form, so the export can stream the database match by match. */
export function createPriorAccumulator(options: Omit<PriorOptions, 'role'>): {
  add: (record: DecisionRecord) => void;
  finish: (role: Role) => ItemPriorsExport;
} {
  const rows = new Map<string, Row>();
  const slotPlayers = new Map<string, Set<number>>();
  const add = (key: string, player: number): void => {
    const row = rows.get(key) ?? { perPlayer: new Map<number, number>() };
    row.perPlayer.set(player, (row.perPlayer.get(player) ?? 0) + 1);
    rows.set(key, row);
  };
  return {
    add: (r) => {
      if (options.expertOnly && !r.expert) return;
      const slot = priorSlotKey(r, options.shop);
      if (slot === null) return;
      for (const playersKey of [
        `${r.role}|${slot}`,
        `${r.role}|${slot}|class|${options.classOf(r.champ)}`,
        `${r.role}|${slot}|champion|${String(r.champ)}`,
      ]) {
        const players = slotPlayers.get(playersKey) ?? new Set<number>();
        players.add(r.player);
        slotPlayers.set(playersKey, players);
      }
      add(`${r.role}|${slot}|role||${String(r.bought)}`, r.player);
      add(`${r.role}|${slot}|class|${options.classOf(r.champ)}|${String(r.bought)}`, r.player);
      add(`${r.role}|${slot}|champion|${String(r.champ)}|${String(r.bought)}`, r.player);
      for (const context of options.contextOf(r)) {
        add(`${r.role}|${slot}|ctxrole|${context}|${String(r.bought)}`, r.player);
        add(
          `${r.role}|${slot}|ctxclass|${context}#${options.classOf(r.champ)}|${String(r.bought)}`,
          r.player,
        );
      }
    },
    finish: (role) => {
      const slots: ItemPriorsExport['slots'] = {};
      for (const [key, row] of [...rows].sort(([a], [b]) => a.localeCompare(b))) {
        const [rowRole = '', slot = '', level = '', group = '', item = ''] = key.split('|');
        if (rowRole !== role || row.perPlayer.size < options.minPlayers) continue;
        const count = [...row.perPlayer.values()].reduce((s, n) => s + Math.min(n, options.cap), 0);
        const entry = (slots[slot] ??= {
          role: {},
          classes: {},
          champions: {},
          contexts: {},
          players: slotPlayers.get(`${role}|${slot}`)?.size ?? 0,
          classPlayers: {},
          championPlayers: {},
        });
        if (level === 'role') entry.role[item] = count;
        else if (level === 'class') {
          (entry.classes[group as ChampionClass] ??= {})[item] = count;
          entry.classPlayers[group as ChampionClass] =
            slotPlayers.get(`${role}|${slot}|class|${group}`)?.size ?? 0;
        } else if (level === 'champion') {
          (entry.champions[group] ??= {})[item] = count;
          entry.championPlayers[group] =
            slotPlayers.get(`${role}|${slot}|champion|${group}`)?.size ?? 0;
        } else if (level === 'ctxrole') {
          (entry.contexts[group] ??= { role: {}, classes: {} }).role[item] = count;
        } else {
          const [context = '', klass = ''] = group.split('#');
          const rows = (entry.contexts[context] ??= { role: {}, classes: {} });
          (rows.classes[klass as ChampionClass] ??= {})[item] = count;
        }
      }
      return itemPriorsExportSchema.parse({
        schemaVersion: 1,
        patch: options.patch,
        myRole: role,
        patches: [...options.patches],
        slots,
      });
    },
  };
}

export function buildItemPriors(
  records: Iterable<DecisionRecord>,
  options: PriorOptions,
): ItemPriorsExport {
  const accumulator = createPriorAccumulator(options);
  for (const r of records) if (r.role === options.role) accumulator.add(r);
  return accumulator.finish(options.role);
}

/**
 * The engine's context keys for a recorded decision, computed from the state
 * the live game would give (no team gold), so the export and the live
 * ranking bucket games the same way.
 */
export function engineContextOf(data: {
  readonly shop: ItemShop;
  readonly profiles: ChampionProfiles;
  readonly items: ItemsMap;
  readonly championTags?: ChampionTagsMap;
}): (record: DecisionRecord) => string[] {
  return (record) => {
    const { goldDiff: _hidden, ...state } = record.state;
    const ctx = buildContext(
      {
        state,
        shop: data.shop,
        profiles: data.profiles,
        items: data.items,
        role: record.role,
        lane: record.lane,
        ...(data.championTags !== undefined ? { championTags: data.championTags } : {}),
      },
      DEFAULT_DRAFT_ITEM_CONFIG,
    );
    return Object.values(priorContextKeys(ctx, DEFAULT_DRAFT_ITEM_CONFIG));
  };
}
