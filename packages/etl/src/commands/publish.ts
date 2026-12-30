/**
 * @draftorb/etl — `publish` command (D-091, T-128): local state publisher.
 *
 * Creates a `state-<UTC yyyymmddThhmmssZ>` release in the private state repo
 * via the `gh` CLI (the user's own auth — no token handling, no new
 * dependency). Two asset tiers per D-091:
 *   - `public-exports.tar.gz` always (small; keeps `pnpm etl pull` working),
 *   - `DraftOrb.sqlite.gz` only with `--db` (periodic backups; it is
 *     large, split into parts past the 2 GiB asset cap — never publish it every run).
 * Old `state-*` releases are pruned to `--keep` (default 8, 0 disables).
 */

import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import Database from 'better-sqlite3';

import { CliError, UsageError } from '../cli-args';
import { defaultPublicDataDir, resolveDbPath } from '../config/paths';
import {
  DB_ASSET_NAME,
  EXPORTS_ASSET_NAME,
  fetchRepoVisibility,
  ghReady,
  listStateReleases,
  parseOriginOwner,
  resolveStateRepo,
  selectStateReleasesToPrune,
} from '../state-release';
import { splitDbAsset } from '../db-asset';
import { createTarGz } from '../tar-create';
import { assertPrivate } from './check-state-private';
import { execGh, log, originRemoteUrl, walkFiles, type Command } from './shared';

const USAGE = 'publish [--db] [--vacuum] [--repo=owner/name] [--note=text] [--keep=N]';

interface PublishOptions {
  withDb: boolean;
  vacuum: boolean;
  repo?: string;
  note?: string;
  keep: number;
}

function parsePublishArgs(args: string[]): PublishOptions {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: false,
      strict: true,
      options: {
        db: { type: 'boolean', default: false },
        vacuum: { type: 'boolean', default: false },
        repo: { type: 'string' },
        note: { type: 'string' },
        keep: { type: 'string' },
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UsageError(`${message}\nUsage: etl ${USAGE}`);
  }
  const keepRaw = parsed.values.keep;
  const keepText = typeof keepRaw === 'string' ? keepRaw : undefined;
  // Strict digits only (B-171): parseInt accepted "8x".
  const keep = keepText === undefined ? 8 : /^\d+$/.test(keepText) ? Number(keepText) : NaN;
  if (!Number.isInteger(keep) || keep < 0) {
    throw new UsageError(`Invalid --keep value "${keepRaw}".\nUsage: etl ${USAGE}`);
  }
  return {
    withDb: parsed.values.db === true,
    vacuum: parsed.values.vacuum === true,
    repo: typeof parsed.values.repo === 'string' ? parsed.values.repo : undefined,
    note: typeof parsed.values.note === 'string' ? parsed.values.note : undefined,
    keep,
  };
}

function stateTag(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `state-${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}` +
    `T${p(now.getUTCHours())}${p(now.getUTCMinutes())}${p(now.getUTCSeconds())}Z`
  );
}

/** Checkpoint + integrity-check (+ optional VACUUM) the DB, then stream-gzip it. */
async function backupDatabase(dbPath: string, vacuum: boolean, dest: string): Promise<void> {
  const db = new Database(dbPath);
  try {
    db.pragma('busy_timeout = 30000');
    db.pragma('wal_checkpoint(TRUNCATE)');
    const rows = db.pragma('integrity_check') as Array<{ integrity_check: string }>;
    if (rows.length !== 1 || rows[0]?.integrity_check !== 'ok') {
      throw new CliError(`PRAGMA integrity_check failed: ${JSON.stringify(rows)}`);
    }
    if (vacuum) db.exec('VACUUM');
  } finally {
    db.close();
  }
  await pipeline(createReadStream(dbPath), createGzip({ level: 6 }), createWriteStream(dest));
}

async function runPublish(args: string[]): Promise<void> {
  const options = parsePublishArgs(args);
  const ready = ghReady();
  if (!ready.ok) throw new CliError(ready.problem ?? 'gh CLI is not ready.');

  const repo = resolveStateRepo(options.repo, process.env, parseOriginOwner(originRemoteUrl()));
  // The database holds player data: never upload it to a non-private repo (D-078, D-122, B-171).
  if (options.withDb) assertPrivate(repo, fetchRepoVisibility(repo));

  const tag = stateTag();
  const existing = listStateReleases(repo).map((r) => r.tag);
  if (existing.includes(tag)) {
    throw new CliError(`Release tag ${tag} already exists; retry in a second.`);
  }

  // Unpredictable, owner-only temp directory for the database backup (B-171).
  const workDir = mkdtempSync(join(tmpdir(), 'draftorb-publish-'));
  const assets: string[] = [];
  try {
    // 1. exports tarball
    const publicDir = defaultPublicDataDir();
    if (!existsSync(publicDir)) {
      throw new CliError(`No exports at ${publicDir}; run \`pnpm etl export\` first.`);
    }
    const entries = [...walkFiles(publicDir)].map((file) => ({
      name: `public/${relative(publicDir, file).split(sep).join('/')}`,
      data: readFileSync(file),
    }));
    const exportsPath = join(workDir, EXPORTS_ASSET_NAME);
    writeFileSync(exportsPath, createTarGz(entries));
    assets.push(exportsPath);
    log.info(`Packed ${entries.length} export file(s) into ${EXPORTS_ASSET_NAME}`);

    // 2. optional DB backup
    if (options.withDb) {
      const dbPath = resolveDbPath();
      if (!existsSync(dbPath)) throw new CliError(`No database at ${dbPath}.`);
      log.info('Checkpointing, verifying and gzipping the database (this can take a while)...');
      const gzPath = join(workDir, DB_ASSET_NAME);
      await backupDatabase(dbPath, options.vacuum, gzPath);
      log.info(`Database backup written (${(statSync(gzPath).size / 1048576).toFixed(0)} MiB)`);
      assets.push(...(await splitDbAsset(gzPath, workDir)));
    }

    // 3. create release
    const note = options.note ?? (options.withDb ? 'exports + DB backup' : 'exports only');
    execGh(['release', 'create', tag, '--repo', repo, '--title', tag, '--notes', note, ...assets]);
    log.info(`Published ${tag} to ${repo} (${assets.length} asset(s))`);

    // 4. prune old state releases; the newest database backup is never
    // pruned (B-121), even after many exports-only publishes.
    if (options.keep > 0) {
      const excess = selectStateReleasesToPrune(
        listStateReleases(repo),
        options.keep,
        DB_ASSET_NAME,
      );
      for (const old of excess) {
        execGh(['release', 'delete', old, '--repo', repo, '--cleanup-tag', '--yes']);
        log.info(`Pruned old release ${old}`);
      }
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

export const publishCommand: Command = {
  name: 'publish',
  usage: USAGE,
  description:
    'Publish data/public exports (and optionally a DB backup) as a state-* release ' +
    'in the private state repo via gh (D-091). --db adds DraftOrb.sqlite.gz; ' +
    '--vacuum compacts the DB first; --keep prunes old state releases (default 8).',
  run: runPublish,
};
