/**
 * publish-public tests (BL-004, D-111): the public aggregates artifact must
 * contain latest.json + the patch tree and never profiles/, SQLite files or
 * PUUID-like content.
 */

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MANIFEST_SCHEMA_VERSION } from '@draftorb/shared';
import { afterEach, describe, expect, it } from 'vitest';

import { createHash } from 'node:crypto';

import {
  augmentManifestWithRootFiles,
  collectPublishFiles,
  findSecretViolations,
  isForbiddenPublishPath,
  parsePublishPublicArgs,
  scanFileForViolations,
  scanPublishSet,
  toTarEntries,
  type PublishFile,
} from './publish-public';
import { parseOriginRepo } from './shared';

const tempDirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'publish-public-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Narrows a possibly-undefined lookup in tests (no-non-null-assertion). */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) {
    throw new Error('expected a defined value');
  }
  return value;
}

function touch(root: string, rel: string, content = '{}'): void {
  const abs = join(root, ...rel.split('/'));
  mkdirSync(join(abs, '..'), { recursive: true });
  writeFileSync(abs, content);
}

function latestJson(patch = '16.22'): string {
  return JSON.stringify({
    schemaVersion: 1,
    patch,
    manifest: `${patch}/manifest.json`,
    generatedAt: 'x',
  });
}

function manifestJson(
  patch = '16.22',
  files: Array<{ path: string; sha256?: string }> = [],
): string {
  return JSON.stringify({
    patch,
    generatedAt: 'x',
    region: 'EUW1',
    rankBuckets: [],
    roles: [],
    minimalRoles: [],
    queueId: 420,
    files,
    schemaVersion: MANIFEST_SCHEMA_VERSION,
  });
}

function makePublicDir(): string {
  const dir = tempDir();
  touch(dir, 'latest.json', latestJson());
  touch(dir, '16.22/manifest.json', manifestJson('16.22', [{ path: 'champions.json' }]));
  touch(dir, '16.22/champions.json', '[]');
  touch(dir, 'profiles/index.json', '{}');
  touch(dir, 'profiles/kirito.json', '{}');
  return dir;
}

describe('parsePublishPublicArgs', () => {
  it('defaults tag to data-latest and dryRun to false', () => {
    expect(parsePublishPublicArgs([])).toEqual({
      repo: undefined,
      tag: 'data-latest',
      dryRun: false,
      out: undefined,
    });
  });

  it('parses flags', () => {
    expect(
      parsePublishPublicArgs(['--repo', 'o/r', '--tag', 't', '--dry-run', '--out', 'a/b.gz']),
    ).toEqual({ repo: 'o/r', tag: 't', dryRun: true, out: 'a/b.gz' });
  });

  it('rejects unknown flags', () => {
    expect(() => parsePublishPublicArgs(['--nope'])).toThrow('Usage: etl');
  });
});

describe('parseOriginRepo', () => {
  it.each([
    ['https://github.com/kiritoc/draftorb.git', 'kiritoc/draftorb'],
    ['git@github.com:kiritoc/draftorb.git', 'kiritoc/draftorb'],
    ['https://github.com/kiritoc/draftorb', 'kiritoc/draftorb'],
  ])('%s -> %s', (url, expected) => {
    expect(parseOriginRepo(url)).toBe(expected);
  });
});

describe('isForbiddenPublishPath', () => {
  it.each([
    'profiles/index.json',
    'data/public/profiles/x.json',
    'a/profiles/b.json',
    'DraftOrb.sqlite',
    'x/y.sqlite3.gz',
    'x/y.db',
  ])('flags %s', (p) => expect(isForbiddenPublishPath(p)).toBe(true));

  it.each(['latest.json', '16.22/champions.json', 'data/profiles.config.json'])('allows %s', (p) =>
    expect(isForbiddenPublishPath(p)).toBe(false),
  );
});

describe('findSecretViolations', () => {
  it('flags a PUUID-like token (78 base64url chars, letter+digit)', () => {
    const puuid = 'A1_'.repeat(26);
    expect(findSecretViolations(`{"puuid":"${puuid}"}`)).toContain('PUUID-like identifier');
  });

  it('flags a dashed UUID (canonical PUUID form)', () => {
    expect(findSecretViolations('{"puuid":"0123abcd-4567-89ab-cdef-0123456789ab"}')).toContain(
      'PUUID-like identifier',
    );
  });

  it('flags an RGAPI- key pattern', () => {
    const key = `RGAPI-${'a'.repeat(16)}`;
    expect(findSecretViolations(`key ${key} here`)).toContain('RGAPI- key pattern');
  });

  it('passes clean JSON and sha256-length hashes', () => {
    expect(findSecretViolations('{"sha256":"' + 'a'.repeat(64) + '"}')).toEqual([]);
  });
});

describe('collectPublishFiles', () => {
  it('collects latest.json + patch tree and excludes profiles/', () => {
    const files = collectPublishFiles(makePublicDir());
    const rels = files.map((f) => f.rel).sort();
    expect(rels).toEqual(['16.22/champions.json', '16.22/manifest.json', 'latest.json']);
  });

  it('fails without latest.json', () => {
    const dir = tempDir();
    touch(dir, '16.22/x.json');
    expect(() => collectPublishFiles(dir)).toThrow('No latest.json');
  });

  it('fails when the patch dir is missing', () => {
    const dir = tempDir();
    touch(dir, 'latest.json', latestJson());
    touch(dir, '16.21/x.json');
    expect(() => collectPublishFiles(dir)).toThrow('Patch dir 16.22/ missing');
  });

  it('fails on an invalid latest.json', () => {
    const dir = tempDir();
    touch(dir, 'latest.json', '{"patch":"16.22"}');
    expect(() => collectPublishFiles(dir)).toThrow('latest.json is invalid');
  });

  it('fails cleanly on malformed JSON instead of a raw SyntaxError', () => {
    const dir = tempDir();
    touch(dir, 'latest.json', '{not json');
    expect(() => collectPublishFiles(dir)).toThrow('latest.json is invalid');
  });

  it('fails when the manifest is missing (e.g. after a static refresh)', () => {
    const dir = tempDir();
    touch(dir, 'latest.json', latestJson());
    touch(dir, '16.22/champions.json', '[]');
    expect(() => collectPublishFiles(dir)).toThrow('Manifest 16.22/manifest.json missing');
  });

  it('fails when the manifest is for another patch', () => {
    const dir = tempDir();
    touch(dir, 'latest.json', latestJson());
    touch(dir, '16.22/manifest.json', manifestJson('16.21'));
    expect(() => collectPublishFiles(dir)).toThrow('invalid or not for 16.22');
  });

  it('excludes older patches and root-level reports', () => {
    const dir = makePublicDir();
    touch(dir, '16.21/manifest.json', manifestJson('16.21'));
    touch(dir, 'backtest-report.json', '{}');
    const rels = collectPublishFiles(dir).map((f) => f.rel);
    expect(rels.some((r) => r.startsWith('16.21/'))).toBe(false);
    expect(rels).not.toContain('backtest-report.json');
  });

  it('packs backtest-draft.json at the archive root when present (B-080)', () => {
    const dir = makePublicDir();
    touch(dir, 'backtest-draft.json', '{"validationStatus":"validated"}');
    touch(dir, 'other-report.json', '{}');
    const rels = collectPublishFiles(dir).map((f) => f.rel);
    expect(rels).toContain('backtest-draft.json');
    expect(rels).not.toContain('other-report.json');
  });

  it('publishes fine without backtest-draft.json (matchup stays off)', () => {
    const rels = collectPublishFiles(makePublicDir()).map((f) => f.rel);
    expect(rels).not.toContain('backtest-draft.json');
  });

  it('packs only manifest-covered patch files (B-076)', () => {
    const dir = makePublicDir();
    touch(dir, '16.22/champions.bootstrap.json', '{}');
    touch(dir, '16.22/champions.derived.json', '{}');
    touch(dir, '16.22/reports/extra.json', '{}');
    const rels = collectPublishFiles(dir)
      .map((f) => f.rel)
      .sort();
    expect(rels).toEqual(['16.22/champions.json', '16.22/manifest.json', 'latest.json']);
  });

  it('fails when the manifest lists a file missing from the patch dir', () => {
    const dir = tempDir();
    touch(dir, 'latest.json', latestJson());
    touch(dir, '16.22/manifest.json', manifestJson('16.22', [{ path: 'missing.json' }]));
    touch(dir, '16.22/champions.json', '[]');
    expect(() => collectPublishFiles(dir)).toThrow('missing.json');
  });
});

describe('augmentManifestWithRootFiles', () => {
  function archiveEntries(): ReturnType<typeof toTarEntries> {
    const dir = makePublicDir();
    const tagsPath = join(dir, 'champion-tags.json');
    writeFileSync(tagsPath, '{"tags":{}}');
    const files: PublishFile[] = [
      ...collectPublishFiles(dir),
      { rel: 'champion-tags.json', abs: tagsPath, size: 11 },
    ];
    return toTarEntries(files);
  }

  it('adds sha256 entries for the archive-root files to the manifest copy', () => {
    const entries = augmentManifestWithRootFiles(archiveEntries());
    const manifest = entries.find((e) => e.name === '16.22/manifest.json');
    expect(manifest).toBeDefined();
    const parsed = JSON.parse(must(manifest).data.toString('utf8')) as {
      files: Array<{ path: string; sha256?: string }>;
    };
    const byPath = new Map(parsed.files.map((f) => [f.path, f.sha256]));
    const latest = must(entries.find((e) => e.name === 'latest.json'));
    const tags = must(entries.find((e) => e.name === 'champion-tags.json'));
    const sha = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');
    expect(byPath.get('/latest.json')).toBe(sha(latest.data));
    expect(byPath.get('/champion-tags.json')).toBe(sha(tags.data));
    // The fixture manifest lists only champions.json, so the archive copy
    // adds the two root files on top of it.
    expect(parsed.files).toHaveLength(3);
    // The manifest does not list itself.
    expect(parsed.files.some((f) => f.path.includes('manifest.json'))).toBe(false);
  });

  it('covers every archive entry except manifest.json, even with unlisted snapshots (B-076)', () => {
    const dir = makePublicDir();
    touch(dir, '16.22/champions.bootstrap.json', '{}');
    touch(dir, '16.22/champions.derived.json', '{}');
    const tagsPath = join(dir, 'champion-tags.json');
    writeFileSync(tagsPath, '{"tags":{}}');
    const entries = augmentManifestWithRootFiles(
      toTarEntries([
        ...collectPublishFiles(dir),
        { rel: 'champion-tags.json', abs: tagsPath, size: 11 },
      ]),
    );
    const manifest = must(entries.find((e) => e.name === '16.22/manifest.json'));
    const parsed = JSON.parse(manifest.data.toString('utf8')) as {
      files: Array<{ path: string }>;
    };
    // Mirrors verifyArchive: `/x` entries are archive-root, others patch-relative.
    const covered = new Set(
      parsed.files.map((f) => (f.path.startsWith('/') ? f.path.slice(1) : `16.22/${f.path}`)),
    );
    const uncovered = entries
      .map((e) => e.name)
      .filter((name) => name !== '16.22/manifest.json' && !covered.has(name));
    expect(uncovered).toEqual([]);
  });

  it('covers an optional backtest-draft.json root entry when present (B-080)', () => {
    const dir = makePublicDir();
    touch(dir, 'backtest-draft.json', '{"validationStatus":"validated"}');
    const tagsPath = join(dir, 'champion-tags.json');
    writeFileSync(tagsPath, '{"tags":{}}');
    // collectPublishFiles already picks up backtest-draft.json from the root.
    const entries = augmentManifestWithRootFiles(
      toTarEntries([
        ...collectPublishFiles(dir),
        { rel: 'champion-tags.json', abs: tagsPath, size: 11 },
      ]),
    );
    const manifest = must(entries.find((e) => e.name === '16.22/manifest.json'));
    const parsed = JSON.parse(manifest.data.toString('utf8')) as {
      files: Array<{ path: string; sha256?: string }>;
    };
    const report = must(entries.find((e) => e.name === 'backtest-draft.json'));
    const sha = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');
    const entry = parsed.files.find((f) => f.path === '/backtest-draft.json');
    expect(entry?.sha256).toBe(sha(report.data));
  });

  it('fails when a root file is missing from the publish set', () => {
    const entries = toTarEntries(collectPublishFiles(makePublicDir()));
    expect(() => augmentManifestWithRootFiles(entries)).toThrow('missing champion-tags.json');
  });
});

describe('scanPublishSet', () => {
  it('passes a clean publishable set', () => {
    expect(scanPublishSet(collectPublishFiles(makePublicDir()))).toEqual([]);
  });

  it('flags PUUID-like content inside a publishable file', () => {
    const dir = tempDir();
    touch(dir, 'latest.json', latestJson());
    touch(dir, '16.22/manifest.json', manifestJson('16.22', [{ path: 'leak.json' }]));
    const puuid = 'Qw1_'.repeat(19) + 'Qw';
    touch(dir, '16.22/leak.json', `{"id":"${puuid}"}`);
    const violations = scanPublishSet(collectPublishFiles(dir));
    expect(violations.some((v) => v.includes('PUUID-like identifier'))).toBe(true);
  });

  it('scans a clean file above the old 8 MiB cap instead of refusing it (B-183)', () => {
    const dir = tempDir();
    // JSON-ish filler keeps delimiter characters throughout so pieces cut cleanly.
    const chunk = `{"k":"${'y'.repeat(1024)}"},\n`;
    const body = chunk.repeat(Math.ceil((9 * 1024 * 1024) / chunk.length));
    const abs = join(dir, 'big.json');
    writeFileSync(abs, body);
    const file: PublishFile = { rel: 'big.json', abs, size: Buffer.byteLength(body) };
    expect(file.size).toBeGreaterThan(8 * 1024 * 1024);
    expect(scanPublishSet([file])).toEqual([]);
  });

  it('still catches a secret planted beyond the first scan chunk (B-183)', () => {
    const dir = tempDir();
    const filler = `{"k":"${'y'.repeat(1024)}"},\n`.repeat(8300);
    const puuid = 'Qw1_'.repeat(19) + 'Qw';
    const abs = join(dir, 'big-leak.json');
    writeFileSync(abs, `${filler}{"id":"${puuid}"}}`);
    const file: PublishFile = { rel: 'big-leak.json', abs, size: Buffer.byteLength(filler) + 200 };
    const violations = scanPublishSet([file]);
    expect(violations.some((v) => v.includes('PUUID-like identifier'))).toBe(true);
  });

  it('reports a file above the 1 GiB sanity ceiling without reading it (B-183)', () => {
    const dir = tempDir();
    const abs = join(dir, 'huge.json');
    writeFileSync(abs, '{}');
    const file: PublishFile = { rel: 'huge.json', abs, size: 2 * 1024 * 1024 * 1024 };
    const violations = scanPublishSet([file]);
    expect(violations).toEqual([`huge.json: exceeds ${1024 * 1024 * 1024} scan cap`]);
  });
});

describe('scanFileForViolations', () => {
  it('detects every needle type across tiny streamed pieces (B-183)', () => {
    const dir = tempDir();
    const abs = join(dir, 'mixed.json');
    const puuid = 'Qw1_'.repeat(19) + 'Qw';
    const body = [
      `{"a":"${puuid}"}`,
      `{"b":"${'c'.repeat(78)}"}`, // 78 letters, no digit: not a PUUID
      '{"c":"0123abcd-4567-89ab-cdef-0123456789ab"}',
      `{"d":"RGAPI-${'a1'.repeat(12)}"}`,
      '{"e":"héllo wörld — ünïcode ✓"}',
      '{"f":"clean"}',
    ].join('\n');
    writeFileSync(abs, body);
    expect(scanFileForViolations(abs, 32).sort()).toEqual([
      'PUUID-like identifier',
      'RGAPI- key pattern',
    ]);
  });

  it('returns no violation for clean multi-byte text', () => {
    const dir = tempDir();
    const abs = join(dir, 'unicode.json');
    writeFileSync(abs, '{"note":"héllo — wörld ✓ naïve"}\n'.repeat(50));
    expect(scanFileForViolations(abs, 16)).toEqual([]);
  });
});
