/**
 * @draftorb/etl — State release helpers for `pnpm etl pull` (T-108, D-078/D-079).
 *
 * The scheduled ETL publishes its SQLite database and the `data/public`
 * exports as assets of `state-<UTC yyyymmddThhmm[ss]Z>` releases in a private
 * GitHub repo (default `draftorb-state`). `pull` downloads the newest such
 * release with the `gh` CLI — no new dependency, no token handling of its
 * own (gh uses the user's own auth).
 */

import { execFileSync } from 'node:child_process';

import { z } from '@draftorb/shared';

import { CliError, UsageError } from './cli-args';

export const STATE_RELEASE_TAG_PATTERN = /^state-\d{8}T\d{4,6}Z$/;
export const EXPORTS_ASSET_NAME = 'public-exports.tar.gz';
export const DB_ASSET_NAME = 'DraftOrb.sqlite.gz';
/** GitHub rejects release assets of 2 GiB or more: larger databases are split. */
export const DB_PART_BYTES = 1900 * 1024 * 1024;
const DB_PART_PATTERN = /^DraftOrb\.sqlite\.gz\.part-\d{3}$/;

export function dbPartName(index: number): string {
  return `${DB_ASSET_NAME}.part-${String(index).padStart(3, '0')}`;
}

export function isDbPartName(name: string): boolean {
  return DB_PART_PATTERN.test(name);
}

/** A split database counts as carrying the database asset. */
function hasAsset(assets: readonly string[], required: string): boolean {
  return (
    assets.includes(required) || (required === DB_ASSET_NAME && assets.includes(dbPartName(0)))
  );
}

export const DEFAULT_STATE_REPO_NAME = 'draftorb-state';
export const STATE_REPO_ENV = 'DRAFTORB_STATE_REPO';

/**
 * Chronological sort key for `state-YYYYMMDDTHHMM[SS]Z` tags. Seconds are
 * optional (a manually seeded tag may carry them); a missing pair sorts as
 * :00 — plain string order would misorder mixed widths ("T112306Z" < "T1123Z"
 * lexicographically, but 11:23:06 is later than 11:23:00).
 */
function stateTagSortKey(tag: string): string {
  return tag.slice(6, 14) + tag.slice(15, -1).padEnd(6, '0');
}

export function compareStateTags(a: string, b: string): number {
  const ka = stateTagSortKey(a);
  const kb = stateTagSortKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

/**
 * Picks the newest `state-<UTC yyyymmddThhmm[ss]Z>` tag from a release tag
 * list, ordered chronologically. Other `state-*` tags are ignored.
 */
export function pickNewestStateTag(tags: readonly string[]): string | null {
  const stateTags = tags
    .filter((tag) => STATE_RELEASE_TAG_PATTERN.test(tag))
    .sort(compareStateTags);
  return stateTags.length > 0 ? (stateTags[stateTags.length - 1] ?? null) : null;
}

export interface StateReleaseSummary {
  readonly tag: string;
  readonly assets: readonly string[];
}

/**
 * Picks the newest `state-*` tag whose release carries `requiredAsset`.
 * A failed pipeline run publishes a DB-only release (D-078); pull must skip
 * those so it never restores exports from a release that has none.
 */
export function pickNewestStateTagWithAssets(
  releases: readonly StateReleaseSummary[],
  requiredAsset: string,
): string | null {
  const tags = releases
    .filter(
      (release) =>
        STATE_RELEASE_TAG_PATTERN.test(release.tag) && hasAsset(release.assets, requiredAsset),
    )
    .map((release) => release.tag)
    .sort(compareStateTags);
  return tags.length > 0 ? (tags[tags.length - 1] ?? null) : null;
}

/**
 * State releases `publish` may delete (B-121): everything but the newest
 * `keep` tags (chronological order, mixed-width safe), and never the newest
 * release carrying `protectedAsset` (the database backup), so exports-only
 * publishes cannot prune away the last restorable database. `keep <= 0`
 * disables pruning. Returned oldest first.
 */
export function selectStateReleasesToPrune(
  releases: readonly StateReleaseSummary[],
  keep: number,
  protectedAsset: string,
): string[] {
  if (keep <= 0) return [];
  const state = releases
    .filter((release) => STATE_RELEASE_TAG_PATTERN.test(release.tag))
    .sort((a, b) => compareStateTags(a.tag, b.tag));
  const kept = new Set(state.slice(Math.max(0, state.length - keep)).map((r) => r.tag));
  const newestProtected = pickNewestStateTagWithAssets(state, protectedAsset);
  if (newestProtected !== null) kept.add(newestProtected);
  return state.map((release) => release.tag).filter((tag) => !kept.has(tag));
}

/** `owner/name` validation for --repo / DRAFTORB_STATE_REPO values. */
export function isValidRepoSlug(value: string): boolean {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
}

/**
 * Resolves the state repo slug (`owner/name`). A bare repo name is resolved
 * under the owner of the current git checkout's `origin` remote; a full
 * `owner/name` is used as-is. `explicit` (--repo) wins over
 * DRAFTORB_STATE_REPO, which wins over the default name.
 */
export function resolveStateRepo(
  explicit: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
  originOwner?: string,
): string {
  const candidate = explicit ?? env[STATE_REPO_ENV] ?? DEFAULT_STATE_REPO_NAME;
  if (candidate.includes('/')) {
    if (!isValidRepoSlug(candidate)) {
      throw new UsageError(
        `Invalid state repo "${candidate}". Expected "owner/name" or a bare repo name.`,
      );
    }
    return candidate;
  }
  if (!/^[A-Za-z0-9_.-]+$/.test(candidate)) {
    throw new UsageError(`Invalid state repo name "${candidate}". Expected a GitHub repo name.`);
  }
  if (originOwner === undefined || originOwner === '') {
    throw new UsageError(
      `Cannot determine the repository owner for state repo "${candidate}". ` +
        'Pass --repo=owner/name or set DRAFTORB_STATE_REPO.',
    );
  }
  return `${originOwner}/${candidate}`;
}

/** Extracts `owner` from a git remote URL (https or ssh form). */
export function parseOriginOwner(remoteUrl: string): string | undefined {
  const match = /[:/]([^/\s:]+)\/[^/\s:]+(?:\.git)?\/?$/.exec(remoteUrl.trim());
  return match?.[1];
}

function runGh(args: readonly string[]): string {
  try {
    return execFileSync('gh', [...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    const stderr =
      error instanceof Error && 'stderr' in error
        ? String((error as { stderr?: unknown }).stderr ?? '')
        : '';
    const detail = stderr.trim().split('\n').pop() ?? '';
    throw new CliError(
      `gh CLI call failed: gh ${args[0] ?? ''} ${args[1] ?? ''}` + (detail ? ` — ${detail}` : ''),
    );
  }
}

/** Visibility (`PRIVATE`, `PUBLIC`, `INTERNAL`) reported by `gh repo view` (BL-007, D-122). */
export function fetchRepoVisibility(repo: string): string {
  const parsed: unknown = JSON.parse(runGh(['repo', 'view', repo, '--json', 'visibility']));
  const visibility =
    typeof parsed === 'object' && parsed !== null && 'visibility' in parsed
      ? (parsed as { visibility?: unknown }).visibility
      : undefined;
  if (typeof visibility !== 'string') {
    throw new CliError(`gh repo view ${repo} returned no visibility field.`);
  }
  return visibility;
}

/** True when the `gh` binary exists and is authenticated. */
export function ghReady(): { ok: boolean; problem?: string } {
  try {
    execFileSync('gh', ['--version'], { stdio: 'ignore' });
  } catch {
    return {
      ok: false,
      problem:
        'The gh CLI is not installed. Install the GitHub CLI and run `gh auth login`, ' +
        'then retry `pnpm etl pull`.',
    };
  }
  try {
    execFileSync('gh', ['auth', 'status'], { stdio: 'ignore' });
  } catch {
    return {
      ok: false,
      problem:
        'The gh CLI is not authenticated. Run `gh auth login` (the account needs ' +
        'read access to the private state repo), then retry `pnpm etl pull`.',
    };
  }
  return { ok: true };
}

/** Lists release tag names of a repo via the gh CLI. */
export function listReleaseTags(repo: string, limit = 100): string[] {
  return listStateReleases(repo, limit).map((release) => release.tag);
}

/** Lists releases (tag + asset names) of a repo via the gh CLI. */
export function listStateReleases(repo: string, limit = 100): StateReleaseSummary[] {
  // `gh release list --json` has no `assets` field; the REST endpoint returns
  // asset names inline in a single call.
  const out = runGh([
    'api',
    `repos/${repo}/releases`,
    '--method',
    'GET',
    '-f',
    `per_page=${limit}`,
  ]);
  return parseStateReleases(out);
}

const releasesResponseSchema = z.array(
  z.object({
    tag_name: z.string().optional(),
    draft: z.boolean().optional(),
    assets: z.array(z.object({ name: z.string().optional() })).optional(),
  }),
);

/**
 * Parses the GitHub releases REST response into tag + asset names, skipping
 * drafts (B-129). A response of the wrong shape (an error object, for
 * example) is a `CliError`, not a silent empty list.
 */
export function parseStateReleases(json: string): StateReleaseSummary[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new CliError('GitHub releases response is not JSON.');
  }
  const parsed = releasesResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CliError(`Unexpected GitHub releases response: ${parsed.error.message}`);
  }
  return parsed.data.flatMap((release) => {
    if (release.draft === true || release.tag_name === undefined) return [];
    const assets = (release.assets ?? []).flatMap((asset) =>
      asset.name === undefined ? [] : [asset.name],
    );
    return [{ tag: release.tag_name, assets }];
  });
}

/**
 * Downloads release assets matching `patterns` into `dir`. Fails with a
 * clear message when the tag or an asset is missing.
 */
export function downloadReleaseAssets(
  repo: string,
  tag: string,
  dir: string,
  patterns: readonly string[],
): void {
  const args = ['release', 'download', tag, '--repo', repo, '--dir', dir, '--clobber'];
  for (const pattern of patterns) args.push('--pattern', pattern);
  try {
    execFileSync('gh', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    const stderr =
      error instanceof Error && 'stderr' in error
        ? String((error as { stderr?: unknown }).stderr ?? '')
        : '';
    const detail = stderr.trim().split('\n').pop() ?? '';
    throw new CliError(
      `Could not download ${patterns.join(', ')} from release ${tag} in ${repo}` +
        (detail ? ` — ${detail}` : ''),
    );
  }
}
