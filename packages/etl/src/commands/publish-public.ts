/**
 * @draftorb/etl — `publish-public` command (BL-004, D-111): packs the shared
 * aggregates (`data/public/latest.json` + `data/public/<patch>/` plus the
 * manual `data/manual/champion-tags.json` at the archive root) into a
 * single tar.gz and publishes it as a release asset on the PUBLIC repo, so
 * the desktop app can download data at launch with no token.
 *
 * `profiles/` and any SQLite file are excluded and the publishable set is
 * scanned for PUUID-like identifiers before packing — the public artifact
 * must never carry private data (AUDIT §5e, scripts/check-public-paths.mjs).
 *
 * The release uses a rolling tag (`data-latest` by default): each publish
 * replaces the asset, so `releases/download/data-latest/aggregates.tar.gz`
 * is a stable URL for the app. `--dry-run` builds and scans the artifact
 * without touching GitHub.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { parseArgs } from 'node:util';

import { latestSchema, manifestSchema } from '@draftorb/shared';

import { CliError, UsageError } from '../cli-args';
import { defaultPublicDataDir, resolveRepoRoot } from '../config/paths';
import { ghReady } from '../state-release';
import { createTarGz, type TarFileEntry } from '../tar-create';
import { execGh, log, originRepoSlug, walkFiles, type Command } from './shared';

const USAGE = 'publish-public [--repo=owner/name] [--tag=data-latest] [--dry-run] [--out=path]';

export const PUBLIC_RELEASE_TAG = 'data-latest';
export const PUBLIC_ASSET_NAME = 'aggregates.tar.gz';

/** PUUID heuristic mirrored from scripts/check-secrets.mjs (BL-008): exactly
 * 78 base64url chars with at least one letter and one digit, bounded so
 * base64 integrity-hash segments never match. Keep in sync with that script
 * and with scripts/check-public-paths.mjs (the path-level twin). */
const PUUID_PATTERN = /(?<![A-Za-z0-9_+/-])[A-Za-z0-9_-]{78}(?![A-Za-z0-9_+/=-])/g;
/** Canonical dashed UUID form of a PUUID (8-4-4-4-12 hex). */
const PUUID_DASHED_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const RIOT_KEY_PATTERN = /RGAPI-[A-Za-z0-9]{16,}/;
const SQLITE_FILE = /\.(sqlite3?|db)(\.gz)?$|\.sqlite-(wal|shm)$/;
/** Publishable files are scanned in streamed pieces so generated exports can
 * outgrow any fixed cap (B-183 — the role pair tables already passed 8 MiB,
 * the same failure B-177 fixed in check-secrets): a piece is cut right after
 * a char outside the secret alphabet, so no token is split and the pattern
 * lookarounds see the same neighbours as a whole-file scan. The 1 GiB figure
 * is a sanity ceiling only — above it the file is reported, never skipped. */
const SCAN_CHUNK_BYTES = 8 * 1024 * 1024;
const MAX_SCAN_FILE_BYTES = 1024 * 1024 * 1024;
const TOKEN_CHAR = /[A-Za-z0-9_+/=-]/;

interface PublishPublicOptions {
  repo?: string;
  tag: string;
  dryRun: boolean;
  out?: string;
}

export function parsePublishPublicArgs(args: string[]): PublishPublicOptions {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: false,
      strict: true,
      options: {
        repo: { type: 'string' },
        tag: { type: 'string' },
        'dry-run': { type: 'boolean', default: false },
        out: { type: 'string' },
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UsageError(`${message}\nUsage: etl ${USAGE}`);
  }
  const { values } = parsed;
  return {
    repo: typeof values.repo === 'string' ? values.repo : undefined,
    tag: typeof values.tag === 'string' ? values.tag : PUBLIC_RELEASE_TAG,
    dryRun: values['dry-run'] === true,
    out: typeof values.out === 'string' ? values.out : undefined,
  };
}

/**
 * Path-level exclusion for the public artifact: any `profiles/` directory
 * segment or SQLite file name. Mirrors scripts/check-public-paths.mjs —
 * keep the two rules in sync.
 */
export function isForbiddenPublishPath(relPath: string): boolean {
  const segments = relPath.replace(/\\/g, '/').split('/');
  const base = segments[segments.length - 1] ?? '';
  return segments.slice(0, -1).includes('profiles') || SQLITE_FILE.test(base);
}

/** Content-level scan: PUUID-like tokens and Riot key patterns. */
export function findSecretViolations(text: string): string[] {
  const violations: string[] = [];
  if (RIOT_KEY_PATTERN.test(text)) violations.push('RGAPI- key pattern');
  if (PUUID_DASHED_PATTERN.test(text)) violations.push('PUUID-like identifier');
  for (const [token] of text.matchAll(PUUID_PATTERN)) {
    if (/[A-Za-z]/.test(token) && /[0-9]/.test(token)) {
      violations.push('PUUID-like identifier');
      break;
    }
  }
  return violations;
}

/** Index just after the last char that cannot belong to a secret token, or 0
 * when the whole pending text is one unbroken token-alphabet run. */
function scanCutPoint(text: string): number {
  for (let i = text.length - 1; i >= 0; i -= 1) {
    if (!TOKEN_CHAR.test(text[i] ?? '')) return i + 1;
  }
  return 0;
}

/**
 * Streams a publishable file through {@link findSecretViolations} in
 * delimiter-cut pieces (the B-177 check-secrets pattern). Returns each
 * violation kind once; an empty array means clean. `chunkBytes` is a test
 * hook — production callers use the default.
 */
export function scanFileForViolations(path: string, chunkBytes = SCAN_CHUNK_BYTES): string[] {
  const found = new Set<string>();
  const fd = openSync(path, 'r');
  try {
    const decoder = new StringDecoder('utf8');
    const buffer = Buffer.allocUnsafe(chunkBytes);
    let pending = '';
    const scanPiece = (piece: string): void => {
      for (const violation of findSecretViolations(piece)) found.add(violation);
    };
    for (;;) {
      const read = readSync(fd, buffer, 0, chunkBytes, null);
      const eof = read === 0;
      pending += eof ? decoder.end() : decoder.write(buffer.subarray(0, read));
      // Not at the end: scan up to the last delimiter and keep the rest for
      // the next read. With no delimiter yet keep reading (bounded by the
      // caller's size ceiling).
      const end = eof ? pending.length : scanCutPoint(pending);
      if (end > 0) {
        scanPiece(pending.slice(0, end));
        pending = pending.slice(end);
      }
      if (eof) break;
    }
  } finally {
    closeSync(fd);
  }
  return [...found];
}

export interface PublishFile {
  /** Path relative to `data/public`, posix separators. */
  rel: string;
  abs: string;
  size: number;
}

/** JSON.parse that yields undefined on malformed input so zod reports the
 * validation error instead of a raw SyntaxError escaping. */
function readJsonLenient(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Lists the publishable set under `publicDir`: `latest.json` plus the
 * manifest-covered tree of the patch `latest.json` selects (other patches
 * and unlisted root-level files are not packed; the optional
 * `backtest-draft.json` report is, when present — B-080), minus forbidden
 * paths. Throws when
 * `latest.json` is invalid, the patch dir is missing, the manifest it points
 * to is missing, invalid or for another patch (e.g. invalidated by a
 * same-patch `pnpm etl static`), or a manifest-listed file is absent.
 *
 * The patch tree is filtered by `manifest.files`: the manifest is the trust
 * root the desktop loader verifies against, and internal files the exporter
 * preserves but does not list (e.g. `champions.bootstrap.json` /
 * `champions.derived.json` role-derivation snapshots, DATA_MODEL.md) must
 * never reach the public archive (B-076).
 */
export function collectPublishFiles(publicDir: string): PublishFile[] {
  const latestPath = join(publicDir, 'latest.json');
  if (!existsSync(latestPath)) {
    throw new CliError(`No latest.json at ${publicDir}; run \`pnpm etl export\` first.`);
  }
  const latestResult = latestSchema.safeParse(readJsonLenient(latestPath));
  if (!latestResult.success) {
    throw new CliError(`latest.json is invalid: ${latestPath}; run \`pnpm etl export\`.`);
  }
  const latest = latestResult.data;
  const patchDir = join(publicDir, latest.patch);
  if (!existsSync(patchDir)) {
    throw new CliError(
      `Patch dir ${latest.patch}/ missing from ${publicDir}; run \`pnpm etl export ${latest.patch}\`.`,
    );
  }
  const rerun = `run \`pnpm etl export ${latest.patch}\``;
  const manifestAbs = join(publicDir, latest.manifest);
  if (!existsSync(manifestAbs)) {
    throw new CliError(`Manifest ${latest.manifest} missing from ${publicDir}; ${rerun}.`);
  }
  const manifest = manifestSchema.safeParse(readJsonLenient(manifestAbs));
  if (!manifest.success || manifest.data.patch !== latest.patch) {
    throw new CliError(
      `Manifest ${latest.manifest} is invalid or not for ${latest.patch}; ${rerun}.`,
    );
  }
  // Archive-root entries (`/...`) are added to the manifest copy by
  // augmentManifestWithRootFiles, not read from the patch dir.
  const covered = new Set(
    manifest.data.files.filter((f) => !f.path.startsWith('/')).map((f) => f.path),
  );
  const patchPrefix = `${latest.patch}/`;
  const files: PublishFile[] = [
    { rel: 'latest.json', abs: latestPath, size: statSync(latestPath).size },
  ];
  const present = new Set<string>();
  for (const abs of walkFiles(patchDir)) {
    const rel = relative(publicDir, abs).split(sep).join('/');
    if (isForbiddenPublishPath(rel)) continue;
    const patchRel = rel.startsWith(patchPrefix) ? rel.slice(patchPrefix.length) : rel;
    present.add(patchRel);
    if (rel !== latest.manifest && !covered.has(patchRel)) continue;
    files.push({ rel, abs, size: statSync(abs).size });
  }
  // Optional archive-root reports: `pnpm etl backtest draft` writes
  // `backtest-draft.json` at the data/public root (B-080). It ships next to
  // `latest.json` only when present — the apps gate the matchup layers on
  // its content (D-133) and treat a missing report as "matchup off".
  for (const name of OPTIONAL_ARCHIVE_ROOT_FILES) {
    const abs = join(publicDir, name);
    if (existsSync(abs)) {
      files.push({ rel: name, abs, size: statSync(abs).size });
    }
  }
  for (const path of covered) {
    if (!present.has(path)) {
      throw new CliError(
        `Manifest lists ${latest.patch}/${path} but the file is missing from ${publicDir}; ${rerun}.`,
      );
    }
  }
  return files;
}

/**
 * Scans the publishable set. Returns violation strings `rel: needle`;
 * an empty array means safe to publish.
 */
export function scanPublishSet(files: readonly PublishFile[]): string[] {
  const violations: string[] = [];
  for (const file of files) {
    if (isForbiddenPublishPath(file.rel)) {
      violations.push(`${file.rel}: forbidden path`);
      continue;
    }
    if (file.size > MAX_SCAN_FILE_BYTES) {
      violations.push(`${file.rel}: exceeds ${MAX_SCAN_FILE_BYTES} scan cap`);
      continue;
    }
    for (const needle of scanFileForViolations(file.abs)) {
      violations.push(`${file.rel}: ${needle}`);
    }
  }
  return violations;
}

/** tar entries mirroring `data/public` layout minus forbidden paths. */
export function toTarEntries(files: readonly PublishFile[]): TarFileEntry[] {
  return files.map((file) => ({ name: file.rel, data: readFileSync(file.abs) }));
}

/** Archive-root files the desktop surfaces as patch/freshness: they sit next
 * to `latest.json` in the tarball, outside the `<patch>/` tree the on-disk
 * manifest lists. */
const ARCHIVE_ROOT_FILES = ['latest.json', 'champion-tags.json'] as const;

/** Optional archive-root files packed only when present in `data/public`
 * (B-080): the backtest report `pnpm etl backtest draft` writes. Unlike
 * ARCHIVE_ROOT_FILES they are not required — a publish without a fresh
 * report is valid and simply leaves the matchup layers off (D-133). */
const OPTIONAL_ARCHIVE_ROOT_FILES = ['backtest-draft.json'] as const;

/**
 * Returns tar entries whose manifest copy also lists the archive-root files.
 *
 * The on-disk `<patch>/manifest.json` only covers files under `<patch>/`, but
 * the tarball also carries `latest.json` and `champion-tags.json` at the root
 * — the very files the app displays as patch and freshness. The manifest copy
 * inside the archive therefore gains one entry per root file, pathed
 * `/name` (archive-relative) to stay unambiguous beside the patch-relative
 * paths. `manifest.json` itself stays the trust root and is not self-listed;
 * the desktop loader rejects any tar entry the manifest does not cover.
 */
export function augmentManifestWithRootFiles(entries: readonly TarFileEntry[]): TarFileEntry[] {
  const manifestIndex = entries.findIndex((e) => /(^|\/)manifest\.json$/.test(e.name));
  if (manifestIndex === -1) {
    throw new CliError('publish set has no manifest.json to augment');
  }
  const manifestEntry = entries[manifestIndex];
  if (manifestEntry === undefined) throw new CliError('publish set has no manifest.json');
  const manifest = manifestSchema.parse(JSON.parse(manifestEntry.data.toString('utf8')));
  const rootEntries = ARCHIVE_ROOT_FILES.map((name) => {
    const entry = entries.find((e) => e.name === name);
    if (entry === undefined) throw new CliError(`publish set is missing ${name}`);
    return {
      path: `/${name}`,
      sha256: createHash('sha256').update(entry.data).digest('hex'),
    };
  });
  // Optional root files (e.g. `backtest-draft.json`, B-080) join the manifest
  // copy only when the publish set actually carries them, so the desktop
  // loader's fail-closed coverage check accepts their absence too.
  for (const name of OPTIONAL_ARCHIVE_ROOT_FILES) {
    const entry = entries.find((e) => e.name === name);
    if (entry !== undefined) {
      rootEntries.push({
        path: `/${name}`,
        sha256: createHash('sha256').update(entry.data).digest('hex'),
      });
    }
  }
  const merged = manifestSchema.parse({
    ...manifest,
    files: [...manifest.files, ...rootEntries].sort((a, b) => a.path.localeCompare(b.path)),
  });
  const data = Buffer.from(JSON.stringify(merged, null, 2), 'utf8');
  return entries.map((e, i) => (i === manifestIndex ? { ...e, data } : e));
}

function releaseExists(repo: string, tag: string): boolean {
  try {
    execFileSync('gh', ['release', 'view', tag, '--repo', repo], {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return true;
  } catch {
    return false;
  }
}

async function runPublishPublic(args: string[]): Promise<void> {
  const options = parsePublishPublicArgs(args);
  const publicDir = defaultPublicDataDir();
  if (!existsSync(publicDir)) {
    throw new CliError(`No exports at ${publicDir}; run \`pnpm etl export\` first.`);
  }

  const files = collectPublishFiles(publicDir);
  // Manual champion tags are public curated data the engine needs
  // (`RecommendData.tags`); they live outside data/public, at the archive root.
  const tagsPath = join(resolveRepoRoot(), 'data', 'manual', 'champion-tags.json');
  if (!existsSync(tagsPath)) {
    throw new CliError(`Missing manual champion tags at ${tagsPath}.`);
  }
  files.push({
    rel: 'champion-tags.json',
    abs: tagsPath,
    size: statSync(tagsPath).size,
  });
  const violations = scanPublishSet(files);
  if (violations.length > 0) {
    throw new CliError(
      `Publishable set failed the safety scan; refusing to publish:\n  - ${violations.join('\n  - ')}`,
    );
  }

  const entries = augmentManifestWithRootFiles(toTarEntries(files));
  const tarball = createTarGz(entries);
  const treeBytes = files.reduce((sum, f) => sum + f.size, 0);
  log.info(
    `Packed ${entries.length} file(s), ${(treeBytes / 1048576).toFixed(1)} MiB tree -> ` +
      `${PUBLIC_ASSET_NAME} (${(tarball.length / 1048576).toFixed(1)} MiB)`,
  );
  const largest = [...files].sort((a, b) => b.size - a.size).slice(0, 5);
  for (const f of largest) {
    log.detail(`${f.rel}: ${(f.size / 1048576).toFixed(2)} MiB`);
  }

  // Stage under a fresh temp dir: the uploaded file is always the literal
  // `aggregates.tar.gz` (gh runs with cwd=stagingDir), so --out can neither
  // rename the asset nor smuggle a `#label` suffix into gh's path parsing.
  const stagingDir = mkdtempSync(join(tmpdir(), 'draftorb-public-'));
  try {
    const treeDir = join(stagingDir, 'tree');
    for (const file of files) {
      const target = join(treeDir, ...file.rel.split('/'));
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(file.abs, target);
    }
    runPublicPathsCheck(treeDir);

    writeFileSync(join(stagingDir, PUBLIC_ASSET_NAME), tarball);
    if (options.out !== undefined) {
      mkdirSync(dirname(options.out), { recursive: true });
      writeFileSync(options.out, tarball);
      log.info(`Artifact written to ${options.out}`);
    }

    if (options.dryRun) {
      log.info('Dry run: nothing uploaded.');
      return;
    }
    publishStaged(stagingDir, options);
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
  }
}

/** Mandatory privacy gate (WORKFLOW.md): scripts/check-public-paths.mjs --dir. */
function runPublicPathsCheck(dir: string): void {
  const script = join(resolveRepoRoot(), 'scripts', 'check-public-paths.mjs');
  try {
    execFileSync(process.execPath, [script, '--dir', dir], { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error: unknown) {
    const out =
      error instanceof Error && 'stderr' in error
        ? String((error as { stderr?: unknown }).stderr ?? '').trim()
        : '';
    throw new CliError(`check-public-paths failed; refusing to publish.${out ? `\n${out}` : ''}`);
  }
}

function publishStaged(stagingDir: string, options: PublishPublicOptions): void {
  const ready = ghReady();
  if (!ready.ok) throw new CliError(ready.problem ?? 'gh CLI is not ready.');
  const repo = options.repo ?? originRepoSlug();
  if (repo === undefined || !/^[^/\s]+\/[^/\s]+$/.test(repo)) {
    throw new UsageError(
      'Cannot determine the public repo. Pass --repo=owner/name (it must be the PUBLIC repo, not the state repo).',
    );
  }

  const notes =
    'Public shared aggregates for DraftOrb (D-111): latest.json + the patch export tree. ' +
    'No profiles/, no SQLite, no credentials. Regenerate with `pnpm etl publish-public`.';
  if (releaseExists(repo, options.tag)) {
    execGh(
      ['release', 'upload', options.tag, PUBLIC_ASSET_NAME, '--repo', repo, '--clobber'],
      stagingDir,
    );
    log.info(`Updated asset ${PUBLIC_ASSET_NAME} on release ${options.tag} in ${repo}`);
  } else {
    execGh(
      [
        'release',
        'create',
        options.tag,
        PUBLIC_ASSET_NAME,
        '--repo',
        repo,
        '--title',
        'Public aggregates',
        '--notes',
        notes,
      ],
      stagingDir,
    );
    log.info(`Created release ${options.tag} in ${repo}`);
  }
}

export const publishPublicCommand: Command = {
  name: 'publish-public',
  usage: USAGE,
  description:
    'Pack data/public aggregates (no profiles/) into aggregates.tar.gz and publish ' +
    'it on the public repo release (default rolling tag data-latest). --dry-run builds ' +
    'the artifact and runs the safety scan without uploading.',
  run: runPublishPublic,
};
