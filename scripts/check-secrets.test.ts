/**
 * Secret-leak check tests (T-092, TESTING.md): a planted `RGAPI-` key or the
 * configured key value fails the check; placeholders, fixtures and the real
 * tree pass; the secret value is never printed.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(repoRoot, 'scripts', 'check-secrets.mjs');

const tempDirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'check-secrets-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function runCheck(args: string[], env: NodeJS.ProcessEnv = {}): ReturnType<typeof spawnSync> {
  return spawnSync('node', [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

// Split so this committed file never contains a contiguous RGAPI- token.
const PLANTED_KEY = 'RGAPI-' + 'abcdef1234567890abcdef1234567890abcdef12';

// The documented key format (RGAPI- + dashed UUID), not on the allow-list.
// Split so this committed file never contains a contiguous key.
const PLANTED_UUID_KEY = 'RGAPI-' + 'deadbeef-0000-4000-8000-' + 'c0ffee00c0de';

// Split so this committed file never contains a contiguous PUUID-like token.
const PLANTED_PUUID =
  'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-' + 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-ABCD';

describe('check-secrets', () => {
  it('fails on a planted RGAPI- key in a scanned file', () => {
    const root = tempDir();
    writeFileSync(join(root, 'leak.txt'), `token = ${PLANTED_KEY}\n`);
    const result = runCheck(['--root', root, '--dist', 'off']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('leak.txt');
    expect(result.stderr).toContain('RGAPI- key pattern');
    expect(result.stderr).not.toContain(PLANTED_KEY);
  });

  it('fails on the literal RIOT_API_KEY value without printing it', () => {
    const root = tempDir();
    const key = 'RGAPI-real-key-value-should-never-print';
    writeFileSync(join(root, 'bundle.js'), `var k="${key}";`);
    const result = runCheck(['--root', root, '--dist', 'off'], { RIOT_API_KEY: key });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('RIOT_API_KEY value');
    expect(result.stderr).not.toContain(key);
  });

  it('fails on a planted UUID-shaped key', () => {
    const root = tempDir();
    writeFileSync(join(root, 'env.txt'), `RIOT_API_KEY=${PLANTED_UUID_KEY}\n`);
    const result = runCheck(['--root', root, '--dist', 'off']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('env.txt');
    expect(result.stderr).toContain('RGAPI- UUID key');
    expect(result.stderr).not.toContain(PLANTED_UUID_KEY);
  });

  it('scans a text file above 4 MiB instead of failing on its size', () => {
    // Generated exports (role pair tables) grow past the old 4 MiB cap.
    const root = tempDir();
    writeFileSync(join(root, 'big.json'), '[1,2,"ADC",3]\n'.repeat(400_000));
    const result = runCheck(['--root', root, '--dist', 'off']);
    expect(result.status).toBe(0);
    expect(result.stderr).not.toContain('exceeds scan cap');
  });

  it('still finds a key placed beyond the old 4 MiB cap', () => {
    const root = tempDir();
    writeFileSync(
      join(root, 'big.json'),
      '[1,2,"ADC",3]\n'.repeat(400_000) + `{"k":"${PLANTED_KEY}"}\n`,
    );
    const result = runCheck(['--root', root, '--dist', 'off']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('big.json: contains RGAPI- key pattern');
    expect(result.stderr).not.toContain(PLANTED_KEY);
  });

  it('reports a text file above the sanity ceiling instead of skipping it', async () => {
    const root = tempDir();
    writeFileSync(join(root, 'huge.json'), 'a'.repeat(2048));
    const { findSecretLeaks } = await import('./check-secrets.mjs');
    expect(findSecretLeaks(root, null, {}, { maxFileBytes: 1024 })).toEqual([
      'huge.json: exceeds scan cap',
    ]);
  });

  describe('streamed scanning across piece boundaries', () => {
    // Tiny pieces force a cut inside or next to every secret at some offset.
    const CHUNKS = [7, 16, 64];
    async function scan(text: string, env: NodeJS.ProcessEnv, chunkBytes: number) {
      const root = tempDir();
      writeFileSync(join(root, 'a.json'), text);
      const { findSecretLeaks } = await import('./check-secrets.mjs');
      return findSecretLeaks(root, null, env, { chunkBytes });
    }

    it('finds a UUID-shaped key at every alignment', { timeout: 60_000 }, async () => {
      for (const chunkBytes of CHUNKS) {
        for (let offset = 0; offset < 70; offset += 1) {
          const text = `${'x,'.repeat(offset)}"${PLANTED_UUID_KEY}",1]`;
          const findings = await scan(text, {}, chunkBytes);
          expect(findings, `chunk ${chunkBytes}, offset ${offset}`).toEqual([
            'a.json: contains RGAPI- UUID key',
          ]);
        }
      }
    });

    it('finds a long unbroken key even when it is longer than a piece', async () => {
      for (let offset = 0; offset < 20; offset += 1) {
        const findings = await scan(`${' '.repeat(offset)}${PLANTED_KEY}`, {}, 7);
        expect(findings).toEqual(['a.json: contains RGAPI- key pattern']);
      }
    });

    it('finds a PUUID-like identifier at every alignment', { timeout: 60_000 }, async () => {
      for (const chunkBytes of CHUNKS) {
        for (let offset = 0; offset < 100; offset += 1) {
          const text = `${'1,'.repeat(offset)}"puuid=${PLANTED_PUUID}"]`;
          const findings = await scan(text, {}, chunkBytes);
          expect(findings, `chunk ${chunkBytes}, offset ${offset}`).toEqual([
            'a.json: contains PUUID-like identifier',
          ]);
        }
      }
    });

    it('never makes a 78-character match out of a longer run cut by a piece edge', async () => {
      const run = 'Ab1'.repeat(40); // 120 characters, no delimiter inside
      for (let offset = 0; offset < 40; offset += 1) {
        const text = `${'1,'.repeat(offset)}"${run}"]`;
        expect(await scan(text, {}, 16)).toEqual([]);
      }
    });

    it('finds the literal RIOT_API_KEY value even when it contains delimiters', async () => {
      const key = 'my secret/key value 99'; // spaces are cut points inside the value
      for (let offset = 0; offset < 40; offset += 1) {
        const text = `${'z,'.repeat(offset)}"${key}",1]`;
        const findings = await scan(text, { RIOT_API_KEY: key }, 7);
        expect(findings, `offset ${offset}`).toEqual(['a.json: contains RIOT_API_KEY value']);
      }
    });

    it('decodes multi-byte characters that straddle a piece edge', async () => {
      for (let offset = 0; offset < 12; offset += 1) {
        const text = `${'é'.repeat(offset)}"😀 ${PLANTED_UUID_KEY} é"`;
        const findings = await scan(text, {}, 5);
        expect(findings, `offset ${offset}`).toEqual(['a.json: contains RGAPI- UUID key']);
      }
    });

    it('passes on a clean multi-piece file and on an empty file', async () => {
      expect(await scan('[1,2,"ADC",3]\n'.repeat(500), {}, 16)).toEqual([]);
      expect(await scan('', {}, 16)).toEqual([]);
    });
  });

  it('passes on placeholders and test fixtures that only look like keys', () => {
    // The UUID-shaped dummy key below is on ALLOWED_DUMMY_KEYS in
    // check-secrets.mjs (B-010 redaction fixtures); any other UUID key fails.
    const root = tempDir();
    writeFileSync(
      join(root, 'fixtures.txt'),
      [
        'RIOT_API_KEY=RGAPI-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
        "const k = 'RGAPI-test-api-key-12345';",
        "const u = 'RGAPI-1a2b3c4d-1234-5678-9abc-def012345678';",
        'mentions RGAPI- in prose only',
      ].join('\n'),
    );
    const result = runCheck(['--root', root, '--dist', 'off']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('passed');
  });

  it('scans the dist directory when present', () => {
    const root = tempDir();
    const dist = join(root, 'apps', 'desktop', 'ui', 'dist');
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, 'app.js'), `key=${PLANTED_KEY}`);
    const result = runCheck(['--root', root]);
    expect(result.status).toBe(1);
    expect(result.stderr.replace(/\\/g, '/')).toContain('apps/desktop/ui/dist/app.js');
  });

  it('passes on the real repository tree', () => {
    // Uses git ls-files + apps/desktop/ui/dist if a build exists; the committed tree
    // only contains placeholders and redaction fixtures.
    const result = runCheck(['--root', repoRoot]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('passed');
  });

  it('scans gitignored data/public exports (T-110)', () => {
    // Simulates a git checkout where generated exports are untracked: only
    // data/public must still be scanned, other untracked files must not.
    const root = tempDir();
    spawnSync('git', ['init', '-q'], { cwd: root });
    writeFileSync(join(root, '.gitignore'), 'data/public/\n');
    mkdirSync(join(root, 'data', 'public'), { recursive: true });
    writeFileSync(join(root, 'data', 'public', 'leak.json'), `{"k":"${PLANTED_KEY}"}`);
    writeFileSync(join(root, 'untracked.txt'), `also ${PLANTED_KEY}`);
    const result = runCheck(['--root', root, '--dist', 'off']);
    expect(result.status).toBe(1);
    expect(result.stderr.replace(/\\/g, '/')).toContain('data/public/leak.json');
    expect(result.stderr).not.toContain('untracked.txt');
    expect(result.stderr).not.toContain(PLANTED_KEY);
  });

  it('module API returns findings without secret values', async () => {
    const root = tempDir();
    writeFileSync(join(root, 'a.txt'), PLANTED_KEY);
    const { findSecretLeaks } = await import('./check-secrets.mjs');
    const findings = findSecretLeaks(root, null, {});
    expect(findings).toHaveLength(1);
    expect(findings[0]).toContain('a.txt');
    expect(findings[0]).not.toContain(PLANTED_KEY);
  });

  describe('PUUID-like identifiers', () => {
    function plant(text: string): ReturnType<typeof spawnSync> {
      const root = tempDir();
      writeFileSync(join(root, 'a.txt'), text);
      return runCheck(['--root', root, '--dist', 'off']);
    }

    it('fails on a planted PUUID without printing it', () => {
      expect(PLANTED_PUUID).toHaveLength(78);
      const result = plant(`puuid: ${PLANTED_PUUID}\n`);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('a.txt: contains PUUID-like identifier');
      expect(result.stderr).not.toContain(PLANTED_PUUID);
    });

    it('passes on a 64-character sha256 hex digest', () => {
      expect(plant(`sha256: ${'0123456789abcdef'.repeat(4)}\n`).status).toBe(0);
    });

    it('passes on a 78-dash Markdown table rule', () => {
      expect(plant(`| ${'-'.repeat(78)} |\n`).status).toBe(0);
    });

    it('passes on a 78-char segment inside a base64 integrity hash', () => {
      const segment = 'Ab1' + 'x'.repeat(75);
      expect(plant(`integrity: sha512-QQ/${segment}+RR==\n`).status).toBe(0);
      expect(plant(`integrity: sha512-${segment}/RR==\n`).status).toBe(0);
    });

    it('passes on 77- and 79-character runs', () => {
      expect(plant(`https://x/?puuid=${PLANTED_PUUID}&a=1\n`).status).toBe(1);
      expect(plant(`${PLANTED_PUUID.slice(1)}\n`).status).toBe(0);
      expect(plant(`${PLANTED_PUUID}Z\n`).status).toBe(0);
    });
  });
});
