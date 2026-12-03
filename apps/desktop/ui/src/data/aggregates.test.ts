/**
 * Aggregates download tests (BL-010b): tar.gz parsing, sha256 verification,
 * cache fallback, stale flag and patch pruning — fetch/invoke are mocked.
 */

import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

import { MANIFEST_SCHEMA_VERSION } from '@draftorb/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../tauri', () => ({
  isTauri: vi.fn(() => false),
  invokeCommand: vi.fn(),
}));
// In Tauri mode the download goes through the HTTP plugin; delegate it to the
// stubbed global fetch so both modes share the test fixtures.
vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: (input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init),
}));

import { invokeCommand, isTauri } from '../tauri';
import {
  DOWNLOAD_TIMEOUT_MS,
  cacheRead,
  cacheWrite,
  clearDataCache,
  downloadAggregates,
  ensureData,
  readCachedMeta,
} from './aggregates';

// Minimal ustar writer mirroring packages/etl/src/tar-create.ts output.
function tarEntry(name: string, data: string | Uint8Array): Buffer {
  const payload = typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data);
  const header = Buffer.alloc(512);
  // Names over 100 bytes go into the ustar prefix field (offset 345, 155 bytes).
  const cut = Buffer.byteLength(name) > 100 ? name.lastIndexOf('/') : -1;
  header.write(cut === -1 ? name.slice(0, 100) : name.slice(cut + 1), 0, 'utf8');
  if (cut !== -1) header.write(name.slice(0, cut), 345, 'utf8');
  header.write('0000644\0', 100, 'ascii');
  header.write('0000000\0', 108, 'ascii');
  header.write('0000000\0', 116, 'ascii');
  header.write(payload.length.toString(8).padStart(11, '0') + '\0', 124, 'ascii');
  header.write('        ', 136, 'ascii');
  header.write('0', 156, 'ascii');
  header.write('ustar\0', 257, 'ascii');
  header.write('00', 263, 'ascii');
  const sum = header.reduce((a, b) => a + b, 0);
  header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'ascii');
  const pad = Buffer.alloc(Math.ceil(payload.length / 512) * 512);
  payload.copy(pad);
  return Buffer.concat([header, pad]);
}

function makeTarball(files: Record<string, string>): ArrayBuffer {
  const parts = Object.entries(files).map(([name, content]) => tarEntry(name, content));
  parts.push(Buffer.alloc(1024));
  const gz = gzipSync(Buffer.concat(parts));
  return gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength) as ArrayBuffer;
}

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

function latestJson(patch: string): string {
  return JSON.stringify({
    schemaVersion: 1,
    patch,
    manifest: `${patch}/manifest.json`,
    generatedAt: '2026-11-21T00:00:00Z',
  });
}

const TAGS = '{"tags":{}}';

/** Manifest as `publish-public` ships it inside the tarball: patch-relative
 * paths for `<patch>/` files plus `/name` archive-root entries. */
function manifestFor(
  files: Record<string, string>,
  patch: string,
  opts: { omitSha?: string[] } = {},
): string {
  const dir = `${patch}`;
  const entries = Object.entries(files)
    .filter(([n]) => n.startsWith(`${dir}/`) && n !== `${dir}/manifest.json`)
    .map(([n, content]) => ({
      path: n.slice(dir.length + 1),
      sha256: opts.omitSha?.includes(n) ? undefined : sha(content),
    }));
  for (const name of ['latest.json', 'champion-tags.json']) {
    const content = files[name];
    if (content === undefined) throw new Error(`fixture missing ${name}`);
    entries.push({ path: `/${name}`, sha256: sha(content) });
  }
  return JSON.stringify({
    patch,
    generatedAt: '2026-11-21T00:00:00Z',
    region: 'EUW1',
    rankBuckets: [],
    roles: [],
    minimalRoles: [],
    queueId: 420,
    files: entries,
    schemaVersion: MANIFEST_SCHEMA_VERSION,
  });
}

function mockFetch(tarball: ArrayBuffer) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(tarball, { status: 200 })),
  );
}

function fixture(patch = '16.22'): Record<string, string> {
  const files: Record<string, string> = {
    'latest.json': latestJson(patch),
    'champion-tags.json': TAGS,
    [`${patch}/champions.json`]: '[]',
  };
  files[`${patch}/manifest.json`] = manifestFor(files, patch);
  return files;
}

function offline() {
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.mocked(isTauri).mockReturnValue(false);
  await clearDataCache();
});

describe('downloadAggregates', () => {
  it('downloads, verifies sha256 and caches every entry', async () => {
    mockFetch(makeTarball(fixture()));
    const meta = await downloadAggregates('https://example.test/x.tar.gz');
    expect(meta.patch).toBe('16.22');
    expect(meta.generatedAt).toBe('2026-11-21T00:00:00Z');
    expect(meta.schemaVersion).toBe(1);
    expect(await cacheRead('latest.json')).toContain('16.22');
    expect(await cacheRead('16.22/champions.json')).toBe('[]');
    expect(await cacheRead('champion-tags.json')).toBe(TAGS);
    expect(await readCachedMeta()).toMatchObject({ patch: '16.22', schemaVersion: 1 });
  });

  it('reads an entry whose ustar prefix is exactly 155 bytes (B-165)', async () => {
    const fullName = `16.22/${'a'.repeat(149)}/x.json`;
    expect(Buffer.byteLength(fullName.slice(0, fullName.lastIndexOf('/')))).toBe(155);
    const files = fixture();
    files[fullName] = '{"long":true}';
    files['16.22/manifest.json'] = manifestFor(files, '16.22');
    mockFetch(makeTarball(files));
    await downloadAggregates('https://example.test/x.tar.gz');
    expect(await cacheRead(fullName)).toBe('{"long":true}');
  });

  it('rejects a sha256 mismatch and caches nothing', async () => {
    const files = fixture();
    files['16.22/champions.json'] = '[1]'; // tampered after manifest build
    mockFetch(makeTarball(files));
    await expect(downloadAggregates('https://example.test/x.tar.gz')).rejects.toThrow(
      'sha256 mismatch',
    );
    expect(await cacheRead('16.22/champions.json')).toBeNull();
  });

  it('rejects a tampered archive-root file (latest.json)', async () => {
    const files = fixture();
    // Same patch/manifest pointers, different generatedAt: schema-valid but
    // no longer matching the manifest sha256.
    files['latest.json'] = latestJson('16.22').replace('2026-11-21', '2026-11-22');
    mockFetch(makeTarball(files));
    await expect(downloadAggregates('https://example.test/x.tar.gz')).rejects.toThrow(
      'sha256 mismatch',
    );
  });

  it('rejects a manifest entry without sha256', async () => {
    const files = fixture();
    files['16.22/manifest.json'] = manifestFor(files, '16.22', {
      omitSha: ['16.22/champions.json'],
    });
    mockFetch(makeTarball(files));
    await expect(downloadAggregates('https://example.test/x.tar.gz')).rejects.toThrow(
      'has no sha256',
    );
  });

  it('rejects a tar entry the manifest does not cover', async () => {
    const files = fixture();
    files['16.22/smuggled.json'] = '{}';
    mockFetch(makeTarball(files));
    await expect(downloadAggregates('https://example.test/x.tar.gz')).rejects.toThrow(
      'not covered by the manifest',
    );
  });

  it('rejects when latest.json points at a missing manifest', async () => {
    const files = fixture();
    files['latest.json'] = JSON.stringify({
      schemaVersion: 1,
      patch: '16.22',
      manifest: '16.22/gone.json',
      generatedAt: '2026-11-21T00:00:00Z',
    });
    mockFetch(makeTarball(files));
    await expect(downloadAggregates('https://example.test/x.tar.gz')).rejects.toThrow(
      'missing 16.22/gone.json',
    );
  });

  it('rejects a non-200 response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 404 })));
    await expect(downloadAggregates('https://example.test/x.tar.gz')).rejects.toThrow('HTTP 404');
  });
});

describe('ensureData', () => {
  it('returns loaded+fresh on success', async () => {
    mockFetch(makeTarball(fixture()));
    const load = await ensureData('https://example.test/x.tar.gz');
    expect(load).toEqual({
      kind: 'loaded',
      patch: '16.22',
      generatedAt: '2026-11-21T00:00:00Z',
      stale: false,
    });
  });

  it('falls back to the cache with stale=true when offline', async () => {
    mockFetch(makeTarball(fixture()));
    await downloadAggregates('https://example.test/x.tar.gz');
    offline();
    const load = await ensureData('https://example.test/x.tar.gz');
    expect(load).toMatchObject({ kind: 'loaded', patch: '16.22', stale: true });
  });

  it('returns none when the cached latest.json disagrees with the meta', async () => {
    mockFetch(makeTarball(fixture()));
    await downloadAggregates('https://example.test/x.tar.gz');
    // Simulate a crash between the latest.json write and the meta write.
    await cacheWrite('latest.json', latestJson('17.3'));
    offline();
    const load = await ensureData('https://example.test/x.tar.gz');
    expect(load).toEqual({ kind: 'none', failure: 'network' });
  });

  it('returns none when download fails and cache is empty', async () => {
    offline();
    const load = await ensureData('https://example.test/x.tar.gz');
    expect(load).toEqual({ kind: 'none', failure: 'network' });
  });

  it('classifies an HTTP error status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 404 })));
    expect(await ensureData('https://example.test/x.tar.gz')).toEqual({
      kind: 'none',
      failure: 'http',
    });
  });

  it('classifies a tampered archive', async () => {
    const files = fixture();
    files['16.22/champions.json'] = '[1]';
    mockFetch(makeTarball(files));
    expect(await ensureData('https://example.test/x.tar.gz')).toEqual({
      kind: 'none',
      failure: 'invalid-archive',
    });
  });

  it('classifies a manifest version this build does not accept, keeping the warm cache', async () => {
    mockFetch(makeTarball(fixture()));
    await downloadAggregates('https://example.test/x.tar.gz');
    const files = fixture();
    const manifest = JSON.parse(files['16.22/manifest.json'] ?? '{}') as Record<string, unknown>;
    files['16.22/manifest.json'] = JSON.stringify({
      ...manifest,
      schemaVersion: MANIFEST_SCHEMA_VERSION + 1,
    });
    mockFetch(makeTarball(files));
    expect(await ensureData('https://example.test/x.tar.gz')).toMatchObject({
      kind: 'loaded',
      stale: true,
      failure: 'incompatible',
    });
  });

  it('classifies a cache write failure', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeCommand).mockImplementation(async (cmd: string) => {
      if (cmd === 'data_cache_write') throw new Error('disk full');
      return null;
    });
    mockFetch(makeTarball(fixture()));
    expect(await ensureData('https://example.test/x.tar.gz')).toEqual({
      kind: 'none',
      failure: 'cache-write',
    });
  });

  it('falls back when the body never arrives', async () => {
    const stalled = () =>
      vi.stubGlobal(
        'fetch',
        vi.fn(
          async () =>
            ({
              ok: true,
              status: 200,
              arrayBuffer: () => new Promise<ArrayBuffer>(() => {}),
            }) as unknown as Response,
        ),
      );
    vi.useFakeTimers();
    try {
      stalled();
      const cold = ensureData('https://example.test/x.tar.gz');
      await vi.advanceTimersByTimeAsync(DOWNLOAD_TIMEOUT_MS + 1);
      expect(await cold).toEqual({ kind: 'none', failure: 'network' });
    } finally {
      vi.useRealTimers();
    }

    mockFetch(makeTarball(fixture()));
    await downloadAggregates('https://example.test/x.tar.gz');
    vi.useFakeTimers();
    try {
      stalled();
      const warm = ensureData('https://example.test/x.tar.gz');
      await vi.advanceTimersByTimeAsync(DOWNLOAD_TIMEOUT_MS + 1);
      expect(await warm).toMatchObject({ kind: 'loaded', stale: true, failure: 'network' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the failure on a stale fallback', async () => {
    mockFetch(makeTarball(fixture()));
    await downloadAggregates('https://example.test/x.tar.gz');
    offline();
    expect(await ensureData('https://example.test/x.tar.gz')).toMatchObject({
      stale: true,
      failure: 'network',
    });
  });
});

describe('same-patch refresh (B-112)', () => {
  function recordTauriWrites(failAt?: number): Array<[string, string]> {
    const writes: Array<[string, string]> = [];
    const store = new Map<string, string>();
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeCommand).mockImplementation(
      async (cmd: string, args?: Record<string, unknown>) => {
        if (cmd === 'data_cache_write') {
          if (failAt !== undefined && writes.length + 1 === failAt) throw new Error('disk full');
          const name = args?.name as string;
          const content = args?.content as string;
          writes.push([name, content]);
          store.set(name, content);
          return null;
        }
        if (cmd === 'data_cache_read') return store.get(args?.name as string) ?? null;
        return null;
      },
    );
    return writes;
  }

  it('an interrupted same-patch refresh reads as no cache', async () => {
    mockFetch(makeTarball(fixture()));
    await downloadAggregates('https://example.test/x.tar.gz');
    // Interrupted refresh: pointer invalidated, one data file rewritten.
    await cacheWrite('latest.json', '');
    await cacheWrite('16.22/champions.json', '[7]');
    offline();
    expect(await ensureData('https://example.test/x.tar.gz')).toEqual({
      kind: 'none',
      failure: 'network',
    });
  });

  it('invalidates the pointer first and restores it last', async () => {
    const writes = recordTauriWrites();
    mockFetch(makeTarball(fixture()));
    await downloadAggregates('https://example.test/x.tar.gz');
    expect(writes[0]).toEqual(['latest.json', '']);
    expect(writes.slice(-2).map(([name]) => name)).toEqual(['latest.json', 'cache-meta.json']);
    expect(writes.at(-2)?.[1]).toContain('16.22');
  });

  it('leaves the pointer invalid when a data write fails', async () => {
    const writes = recordTauriWrites(3);
    mockFetch(makeTarball(fixture()));
    await expect(downloadAggregates('https://example.test/x.tar.gz')).rejects.toThrow();
    expect(writes.filter(([name]) => name === 'latest.json').map(([, c]) => c)).toEqual(['']);
    expect(await cacheRead('latest.json')).toBe('');
  });

  it('skips the write phase when the same release is already cached', async () => {
    mockFetch(makeTarball(fixture()));
    await downloadAggregates('https://example.test/x.tar.gz');
    await cacheWrite('16.22/champions.json', '[9]');
    mockFetch(makeTarball(fixture()));
    await downloadAggregates('https://example.test/x.tar.gz');
    // Not rewritten: same patch, generatedAt and manifest text.
    expect(await cacheRead('16.22/champions.json')).toBe('[9]');
  });
});

describe('cache pruning', () => {
  it('drops old patch directories after a successful download', async () => {
    mockFetch(makeTarball(fixture('15.1')));
    await downloadAggregates('https://example.test/x.tar.gz');
    expect(await cacheRead('15.1/champions.json')).toBe('[]');

    mockFetch(makeTarball(fixture('16.22')));
    await downloadAggregates('https://example.test/x.tar.gz');
    expect(await cacheRead('16.22/champions.json')).toBe('[]');
    expect(await cacheRead('15.1/champions.json')).toBeNull();
    expect(await cacheRead('latest.json')).toContain('16.22');
    expect(await readCachedMeta()).toMatchObject({ patch: '16.22' });
  });
});

describe('tauri cache path', () => {
  it('routes reads/writes/prune through invokeCommand when in Tauri', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeCommand).mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === 'data_cache_read') return (args?.name as string) === 'latest.json' ? '{}' : null;
      return null;
    });
    expect(await cacheRead('latest.json')).toBe('{}');
    expect(invokeCommand).toHaveBeenCalledWith('data_cache_read', { name: 'latest.json' });
  });
});
