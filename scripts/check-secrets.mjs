#!/usr/bin/env node
/**
 * Secret-leak check (T-092, TESTING.md).
 *
 * Fails when a Riot API key shows up in files that can reach the repository
 * or the deployed site:
 *   - `RGAPI-` followed by 16+ consecutive alphanumerics (long unbroken
 *     tokens; the repo's placeholders and test fixtures use short runs or
 *     dashes, e.g. `RGAPI-xxxx-...`, `RGAPI-test-api-key-12345`),
 *   - `RGAPI-` followed by a dashed UUID, the documented key format (B-109),
 *     except the dummy keys on `ALLOWED_DUMMY_KEYS` (redaction fixtures),
 *   - the literal value of $RIOT_API_KEY when the variable is set,
 *   - PUUID-like identifiers (BL-008): a run of exactly 78 base64url characters
 *     with at least one letter and one digit. The boundaries exclude `+/` (and
 *     `=` on the right: base64 padding only trails) so segments of base64
 *     integrity hashes (pnpm-lock.yaml) never match, while `puuid=<id>` query
 *     strings still do; the letter+digit rule skips 78-dash Markdown table
 *     rules; 64-char sha256 hex digests are too short to match.
 *
 * Scans `git ls-files` (committed files; falls back to a recursive walk when
 * the root is not a git checkout, e.g. tests), `data/public` when it exists
 * (gitignored generated exports, T-110/D-079 — packed into the state release)
 * and `apps/desktop/ui/dist` when it exists. Matches are reported as
 * `path: <needle name>` — the secret value itself is never printed. Text
 * files are scanned in streamed 8 MiB pieces cut only at a character that
 * cannot belong to a secret, so large generated exports (the role pair tables
 * grow past 4 MiB) are scanned in full without loading them whole and no token
 * is ever split between two pieces. A text file above the 1 GiB sanity ceiling
 * is reported (`path: exceeds scan cap`) instead of being skipped; binary
 * files (a NUL byte in the first 8 KiB) are skipped.
 *
 * Usage: node scripts/check-secrets.mjs [--root DIR] [--dist DIR|off]
 */

import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StringDecoder } from 'node:string_decoder';

const RIOT_KEY_PATTERN = /RGAPI-[A-Za-z0-9]{16,}/;
const RIOT_UUID_KEY_PATTERN =
  /RGAPI-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** Documented dummy keys used by the B-010 redaction fixtures (lower case). */
const ALLOWED_DUMMY_KEYS = new Set([
  'RGAPI-' + '1a2b3c4d-1234-5678-9abc-def012345678'.toLowerCase(),
]);
const PUUID_PATTERN = /(?<![A-Za-z0-9_+/-])[A-Za-z0-9_-]{78}(?![A-Za-z0-9_+/=-])/g;
/** Sanity ceiling: larger text files are reported, never silently skipped. */
const MAX_FILE_BYTES = 1024 * 1024 * 1024;
/** Streamed read size; a piece is a little shorter (cut at a delimiter). */
const CHUNK_BYTES = 8 * 1024 * 1024;
/**
 * Characters a scanned token can be made of (RGAPI- keys, UUIDs, PUUIDs and
 * the lookaround sets of the PUUID pattern). A piece is cut right after a
 * character outside this set, so no token spans two pieces and the
 * lookarounds see the same neighbour as in a whole-file scan.
 */
const TOKEN_CHAR = /[A-Za-z0-9_+/=-]/;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.turbo', 'coverage']);

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** @param {string[]} argv @param {string} root */
export function parseArgs(argv, root = repoRoot) {
  /** @type {{ root: string, dist: string | null }} */
  const options = { root, dist: null };
  let distOverride;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root') options.root = resolve(argv[++i]);
    else if (argv[i] === '--dist') distOverride = argv[++i];
    else {
      throw new Error(`Unknown argument: ${argv[i]}`);
    }
  }
  options.dist =
    distOverride === undefined
      ? join(options.root, 'apps', 'desktop', 'ui', 'dist')
      : distOverride === 'off'
        ? null
        : resolve(distOverride);
  return options;
}

/** @param {string} text */
function hasUuidKey(text) {
  for (const [token] of text.matchAll(RIOT_UUID_KEY_PATTERN)) {
    const normalized = 'RGAPI-' + token.slice('RGAPI-'.length).toLowerCase();
    if (!ALLOWED_DUMMY_KEYS.has(normalized)) return true;
  }
  return false;
}

/** @param {string} text */
function hasPuuidLike(text) {
  for (const [token] of text.matchAll(PUUID_PATTERN)) {
    if (/[A-Za-z]/.test(token) && /[0-9]/.test(token)) return true;
  }
  return false;
}

/**
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ name: string, test: (text: string) => boolean, overlap?: number }[]}
 *   a needle with `overlap` can match across a piece boundary (it may contain
 *   delimiters), so the scan hands it the previous `overlap` characters too.
 */
export function secretNeedles(env = process.env) {
  /** @type {{ name: string, test: (text: string) => boolean, overlap?: number }[]} */
  const needles = [
    { name: 'RGAPI- key pattern', test: (text) => RIOT_KEY_PATTERN.test(text) },
    { name: 'RGAPI- UUID key', test: hasUuidKey },
    { name: 'PUUID-like identifier', test: hasPuuidLike },
  ];
  const key = env.RIOT_API_KEY;
  if (typeof key === 'string' && key.length >= 8) {
    needles.push({
      name: 'RIOT_API_KEY value',
      test: (text) => text.includes(key),
      overlap: key.length - 1,
    });
  }
  return needles;
}

/** @param {string} root */
function gitTrackedFiles(root) {
  try {
    const out = execFileSync('git', ['-C', root, 'ls-files', '-z'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.split('\0').filter((p) => p.length > 0);
  } catch {
    return null;
  }
}

/** @param {string} dir @param {string[]} acc */
function walkFiles(dir, acc) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walkFiles(path, acc);
    } else if (entry.isFile()) {
      acc.push(path);
    }
  }
}

/**
 * @param {string} root
 * @param {string | null} distDir
 * @returns {string[]} absolute file paths to scan
 */
export function collectFiles(root, distDir) {
  const files = new Set();
  const tracked = gitTrackedFiles(root);
  if (tracked !== null) {
    for (const rel of tracked) files.add(join(root, rel));
  } else {
    const walked = [];
    walkFiles(root, walked);
    for (const file of walked) files.add(file);
  }
  // data/public is gitignored (D-079) so git ls-files never lists it; walk it
  // explicitly so generated exports are scanned before they are packed into
  // the state release (T-110). The Set dedupes the non-git fallback walk.
  const publicDataDir = join(root, 'data', 'public');
  if (existsSync(publicDataDir)) {
    const walked = [];
    walkFiles(publicDataDir, walked);
    for (const file of walked) files.add(file);
  }
  if (distDir !== null && existsSync(distDir)) {
    const walked = [];
    walkFiles(distDir, walked);
    for (const file of walked) files.add(file);
  }
  return [...files];
}

/**
 * @param {string} path
 * @param {number} maxFileBytes
 * @returns {'binary' | 'oversized' | 'text'} binary files (or unreadable ones)
 *   are skipped; oversized text files are reported, never silently skipped.
 */
function classifyFile(path, maxFileBytes) {
  let fd;
  try {
    fd = openSync(path, 'r');
    const head = Buffer.alloc(8192);
    const read = readSync(fd, head, 0, head.length, 0);
    if (head.subarray(0, read).includes(0)) return 'binary';
    return statSync(path).size > maxFileBytes ? 'oversized' : 'text';
  } catch {
    return 'binary';
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** @param {string} text index after the last character that cannot belong to a token, or 0 */
function cutPoint(text) {
  for (let i = text.length - 1; i >= 0; i -= 1) {
    if (!TOKEN_CHAR.test(text[i] ?? '')) return i + 1;
  }
  return 0;
}

/**
 * Streams a text file through the needles in pieces (see the file header).
 * @param {string} path
 * @param {{ name: string, test: (text: string) => boolean, overlap?: number }[]} needles
 * @param {number} chunkBytes
 * @returns {string[]} names of the needles that matched (each once)
 */
function scanFile(path, needles, chunkBytes) {
  const hits = new Set();
  /** Tail of the text already scanned, for needles that can span a boundary. */
  let carry = '';
  const scanPiece = (/** @type {string} */ piece) => {
    for (const needle of needles) {
      if (hits.has(needle.name)) continue;
      const overlap = needle.overlap;
      if (overlap === undefined) {
        if (needle.test(piece)) hits.add(needle.name);
      } else if (needle.test(carry + piece)) {
        hits.add(needle.name);
      }
    }
    const maxOverlap = Math.max(0, ...needles.map((needle) => needle.overlap ?? 0));
    carry = maxOverlap === 0 ? '' : (carry + piece).slice(-maxOverlap);
  };

  const fd = openSync(path, 'r');
  try {
    const decoder = new StringDecoder('utf8');
    const buffer = Buffer.allocUnsafe(chunkBytes);
    let pending = '';
    for (;;) {
      const read = readSync(fd, buffer, 0, chunkBytes, null);
      const eof = read === 0;
      pending += eof ? decoder.end() : decoder.write(buffer.subarray(0, read));
      // Not at the end: scan up to the last delimiter and keep the rest for the
      // next read. With no delimiter yet (one huge unbroken run) keep reading.
      const end = eof ? pending.length : cutPoint(pending);
      if (end > 0) {
        scanPiece(pending.slice(0, end));
        pending = pending.slice(end);
      }
      if (eof) break;
    }
  } finally {
    closeSync(fd);
  }
  return needles.map((needle) => needle.name).filter((name) => hits.has(name));
}

/**
 * @param {string} root
 * @param {string | null} distDir
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{ chunkBytes?: number, maxFileBytes?: number }} [options] test hooks
 * @returns {string[]} human-readable findings (never containing secret values)
 */
export function findSecretLeaks(root, distDir, env = process.env, options = {}) {
  const chunkBytes = options.chunkBytes ?? CHUNK_BYTES;
  const maxFileBytes = options.maxFileBytes ?? MAX_FILE_BYTES;
  const needles = secretNeedles(env);
  const findings = [];
  for (const file of collectFiles(root, distDir)) {
    if (!existsSync(file) || !statSync(file).isFile()) continue;
    const kind = classifyFile(file, maxFileBytes);
    if (kind === 'binary') continue;
    const name = relative(root, file) || file;
    if (kind === 'oversized') {
      findings.push(`${name}: exceeds scan cap`);
      continue;
    }
    let matched;
    try {
      matched = scanFile(file, needles, chunkBytes);
    } catch {
      continue;
    }
    for (const needleName of matched) findings.push(`${name}: contains ${needleName}`);
  }
  return findings;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const findings = findSecretLeaks(options.root, options.dist);
    if (findings.length > 0) {
      console.error('Secret leak check FAILED:');
      for (const finding of findings) console.error(`  ${finding}`);
      process.exit(1);
    }
    console.log('Secret leak check passed.');
  } catch (error) {
    console.error(`Secret leak check error: ${error instanceof Error ? error.message : error}`);
    process.exit(2);
  }
}
