/**
 * @draftorb/etl — `item-harness` command: writes completed-item decision
 * records (one JSON object per line) per patch, for the item-model report.
 *
 * Reads the SQLite database only (no migration, no write). Output goes to
 * data/raw/item-harness/decisions-<patch>.jsonl (gitignored). Each file is
 * written to a temporary path and renamed at the end, so a rerun replaces
 * it whole (idempotent). Logs carry counts only, never identifiers.
 */

import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

import { DEFAULT_CONFIG, DEFAULT_ITEM_CONTEXT_CONFIG } from '@draftorb/engine';
import {
  itemClassesFileSchema,
  roleSchema,
  type ItemClassEntry,
  type Role,
} from '@draftorb/shared';

import { UsageError } from '../cli-args';
import { dbPathFromEnv, defaultPublicDataDir, resolveRepoRoot } from '../config/paths';
import { openDb } from '../db';
import { runItemHarness } from '../item-harness/extract';
import type { DecisionRecord } from '../item-harness/types';
import { log, type Command } from './shared';

const USAGE =
  'item-harness [--patches=16.23,16.24] [--roles=SUPPORT,TOP,JUNGLE,ADC,MID] [--out=data/raw/item-harness] [--limit-matches=N]';
const DEFAULT_PATCHES = ['16.23', '16.24'] as const;
const ALL_ROLES: readonly Role[] = ['SUPPORT', 'TOP', 'JUNGLE', 'ADC', 'MID'];
/** One class export for every patch (assumption: classes are patch-stable). */
const CLASSES_PATCH = '16.24';
const PROGRESS_EVERY = 500;

interface HarnessArgs {
  patches: string[];
  roles: Role[];
  out: string;
  limitMatches?: number;
}

function parseHarnessArgs(args: readonly string[]): HarnessArgs {
  const values = new Map<string, string>();
  for (const arg of args) {
    const match = /^--(patches|roles|out|limit-matches)=(.*)$/.exec(arg);
    if (match === null || match[1] === undefined || match[2] === undefined) {
      throw new UsageError(`Unknown argument "${arg}".\nUsage: ${USAGE}`);
    }
    if (values.has(match[1])) throw new UsageError(`Duplicate --${match[1]}.\nUsage: ${USAGE}`);
    if (match[2] === '') throw new UsageError(`Missing value for --${match[1]}.\nUsage: ${USAGE}`);
    values.set(match[1], match[2]);
  }
  const list = (key: string): string[] | undefined =>
    values
      .get(key)
      ?.split(',')
      .map((v) => v.trim())
      .filter((v) => v !== '');
  const patches = list('patches') ?? [...DEFAULT_PATCHES];
  const bad = patches.filter((p) => !/^\d+\.\d+$/.test(p));
  if (bad.length > 0)
    throw new UsageError(`Invalid patch(es): ${bad.join(', ')}.\nUsage: ${USAGE}`);
  const rawRoles = list('roles')?.map((r) => r.toUpperCase()) ?? [...ALL_ROLES];
  const roles: Role[] = [];
  for (const r of rawRoles) {
    const parsed = roleSchema.safeParse(r);
    if (!parsed.success) {
      throw new UsageError(`Unknown role "${r}". Valid roles: ${ALL_ROLES.join(', ')}`);
    }
    if (!roles.includes(parsed.data)) roles.push(parsed.data);
  }
  const limitValue = values.get('limit-matches');
  let limitMatches: number | undefined;
  if (limitValue !== undefined) {
    limitMatches = Number(limitValue);
    if (!Number.isInteger(limitMatches) || limitMatches <= 0) {
      throw new UsageError(`--limit-matches must be a positive integer.\nUsage: ${USAGE}`);
    }
  }
  const out = resolve(values.get('out') ?? join(resolveRepoRoot(), 'data', 'raw', 'item-harness'));
  return { patches: [...new Set(patches)], roles, out, limitMatches };
}

function loadClasses(): Map<number, ItemClassEntry> {
  const path = join(defaultPublicDataDir(), CLASSES_PATCH, 'item-classes.json');
  const file = itemClassesFileSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  return new Map(Object.entries(file.items).map(([id, entry]) => [Number(id), entry]));
}

interface OutFile {
  fd: number | null;
  tmp: string;
  final: string;
  lines: number;
}

function runHarness(args: string[]): Promise<void> {
  const parsed = parseHarnessArgs(args);
  const dbPath = dbPathFromEnv();
  if (!existsSync(dbPath)) throw new UsageError(`No database at ${dbPath}`);
  mkdirSync(parsed.out, { recursive: true });

  const files = new Map<string, OutFile>();
  const counts = new Map<string, number>();
  const started = Date.now();
  const db = openDb(dbPath);
  try {
    for (const patch of parsed.patches) {
      const final = join(parsed.out, `decisions-${patch}.jsonl`);
      const tmp = `${final}.tmp`;
      files.set(patch, { fd: openSync(tmp, 'w'), tmp, final, lines: 0 });
    }
    const stats = runItemHarness(
      db,
      {
        classes: loadClasses(),
        roles: new Set(parsed.roles),
        starterWindowSeconds: DEFAULT_ITEM_CONTEXT_CONFIG.starterWindowSeconds,
        minChampGames: DEFAULT_CONFIG.minChampGames,
        minMasteryPoints: DEFAULT_CONFIG.minMasteryPoints,
      },
      {
        patches: parsed.patches,
        limitMatches: parsed.limitMatches,
        onProgress: (s, total) => {
          if (s.matches % PROGRESS_EVERY === 0 || s.matches === total) {
            log.detail(`${s.matches}/${total} matches, ${s.records} records`);
          }
        },
      },
      (record: DecisionRecord) => {
        const file = files.get(record.patch);
        if (file === undefined || file.fd === null) return;
        writeSync(file.fd, `${JSON.stringify(record)}\n`);
        file.lines += 1;
        const key = `${record.patch} ${record.role} slot ${record.slot}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      },
    );
    for (const file of files.values()) {
      if (file.fd !== null) closeSync(file.fd);
      file.fd = null;
      renameSync(file.tmp, file.final);
      log.detail(`${file.final}: ${file.lines} records`);
    }
    log.info(
      `item-harness: ${stats.matches} matches (${stats.matchesSkipped} skipped), ` +
        `${stats.records} records in ${((Date.now() - started) / 1000).toFixed(1)}s`,
    );
    log.detail(
      `undo-retracted ${stats.undoRetracted}, ADC boots skipped ${stats.adcBootsSkipped}, ` +
        `slot > 6 skipped ${stats.slotOver6Skipped}, decisionAt = boughtAt fallbacks ` +
        `${stats.decisionFallbacks}, participants without events ${stats.participantsNoEvents}, ` +
        `records with goldEarned ${stats.recordsWithGoldEarned}`,
    );
    if (stats.unclassifiedItemIds.size > 0) {
      log.detail(
        `${stats.unclassifiedItemIds.size} item id(s) missing from the ${CLASSES_PATCH} classes, treated as component`,
      );
    }
    for (const key of [...counts.keys()].sort()) log.detail(`${key}: ${counts.get(key) ?? 0}`);
  } finally {
    db.close();
    // On failure, drop the partial temporary files; finished files are kept.
    for (const file of files.values()) {
      if (file.fd === null) continue;
      closeSync(file.fd);
      rmSync(file.tmp, { force: true });
    }
  }
  return Promise.resolve();
}

export const itemHarnessCommand: Command = {
  name: 'item-harness',
  usage: USAGE,
  description:
    'Extract completed-item decision records (state at the shop decision + item bought) from stored timelines',
  run: runHarness,
};
