/**
 * Live client probe (BL-040a / issue #180).
 *
 * Read-only diagnostic: dumps what the League Client (LCU) and the Live Client
 * Data API actually expose during a real game, so the BL-040a GO/NO-GO verdict
 * rests on observed fields — especially gold, items and enemy-champion data —
 * not on documentation assumptions.
 *
 * Usage (Windows, during or after a game — champ select works too):
 *   pnpm exec tsx scripts/live-client-probe.ts [--out DIR] [--lcu-lockfile PATH]
 *
 * Defaults: --out ./live-probe-output (gitignored: never commit the dumps).
 * Player identifiers (Riot IDs, summoner names, puuids, event participant
 * names; see REDACTED_KEYS) are redacted in every written file before it hits
 * disk, by key and wherever the same value reappears.
 *
 * Notes:
 *   - LCU is local HTTPS with a self-signed cert; this probe disables TLS
 *     verification for 127.0.0.1 only. It never sends credentials anywhere.
 *   - Live Client Data API is served locally on port 2999. The probe tries
 *     HTTPS first, then plain HTTP, and records which protocol answered.
 *   - The LCU lockfile lives in the League of Legends install directory
 *     (format: "name:pid:port:password:protocol"). The probe locates it via
 *     the running LeagueClientUx process; pass --lcu-lockfile (or the
 *     LCU_LOCKFILE env var) when the client is started differently. If no
 *     lockfile is found, LCU endpoints are skipped and only the Live Client
 *     Data probe runs (it needs a game).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest, type RequestOptions } from 'node:https';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const LCU_HOST = '127.0.0.1';
const LIVE_PORT = 2999;
const DEFAULT_OUT = 'live-probe-output';

/** JSON keys whose values identify a player; always redacted in dumps. */
const REDACTED_KEYS = new Set([
  'summonerName',
  'gameName',
  'tagLine',
  'displayName',
  'riotId',
  'riotIdGameName',
  'riotIdTagLine',
  'puuid',
  'summonerId',
  'accountId',
  'KillerName',
  'VictimName',
  'Assisters',
  'Recipient',
  'Acer',
]);

/** Shorter removed values are not searched for elsewhere (common words). */
const MIN_REPEATED_VALUE_LENGTH = 3;

export interface ProbeOptions {
  out: string;
  lcuLockfile?: string;
}

export interface LcuLockfile {
  name: string;
  pid: string;
  port: number;
  password: string;
  protocol: string;
}

export interface HttpResult {
  status: number | null;
  json: unknown;
  text: string | null;
  error?: string;
}

export interface EndpointSummary {
  status: number | null;
  error?: string;
  protocol?: 'http' | 'https';
  keys: string[] | null;
}

export function parseArgs(argv: string[]): ProbeOptions {
  const options: ProbeOptions = { out: DEFAULT_OUT };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      const value = argv[i + 1];
      if (value === undefined) throw new Error('--out requires a directory');
      options.out = value;
      i += 1;
    } else if (arg === '--lcu-lockfile') {
      const value = argv[i + 1];
      if (value === undefined) throw new Error('--lcu-lockfile requires a path');
      options.lcuLockfile = value;
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${String(arg)}`);
    }
  }
  return options;
}

/**
 * Parse an LCU lockfile body ("name:pid:port:password:protocol"). Returns null
 * when the content does not match the expected five-field format.
 */
export function parseLockfileContent(content: string): LcuLockfile | null {
  const parts = content.trim().split(':');
  if (parts.length < 5) return null;
  const [name, pid, portText, password, protocol] = parts;
  const port = Number(portText);
  if (!name || !pid || !Number.isInteger(port) || port <= 0 || !password || !protocol) {
    return null;
  }
  return { name, pid, port, password, protocol };
}

/**
 * Locate the League Client lockfile. Order: explicit --lcu-lockfile arg,
 * LCU_LOCKFILE env var, then the install directory of the running
 * LeagueClientUx/LeagueClient process (the lockfile sits next to the exe).
 */
export function findLcuLockfile(explicit?: string): string | null {
  const candidates: string[] = [];
  const fromArg = explicit ?? process.env.LCU_LOCKFILE;
  if (fromArg) candidates.push(fromArg);

  try {
    // Get-Process emits LeagueClient before LeagueClientUx and the backend
    // process's Path can be unreadable, so a blind -First 1 can yield an
    // empty path; keep the first non-empty one (same fix as lcu.rs, B-180).
    const script =
      'Get-Process LeagueClientUx,LeagueClient -ErrorAction SilentlyContinue | ' +
      'ForEach-Object { try { $_.Path } catch { $null } } | ' +
      'Where-Object { $_ } | Select-Object -First 1';
    for (const shell of ['powershell', 'pwsh']) {
      try {
        const exePath = execFileSync(shell, ['-NoProfile', '-Command', script], {
          encoding: 'utf8',
          timeout: 10000,
        }).trim();
        if (exePath) candidates.push(join(dirname(exePath), 'lockfile'));
        break;
      } catch {
        /* shell unavailable or process not running — try next */
      }
    }
  } catch {
    /* process discovery is best-effort */
  }

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function readLockfile(path: string): LcuLockfile | null {
  try {
    return parseLockfileContent(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function httpJson(
  protocol: 'http' | 'https',
  {
    port,
    auth,
    path,
    timeoutMs = 4000,
  }: { port: number; auth?: string; path: string; timeoutMs?: number },
): Promise<HttpResult> {
  return new Promise((resolve) => {
    const base: RequestOptions = {
      host: LCU_HOST,
      port,
      path,
      method: 'GET',
      timeout: timeoutMs,
      headers: auth ? { Authorization: auth } : {},
    };
    // LCU and (per Riot's policy page) the Game Client API both use local
    // self-signed certs; verification is disabled for 127.0.0.1 only.
    const options: RequestOptions =
      protocol === 'https' ? { ...base, rejectUnauthorized: false } : base;
    const onResponse = (res: import('node:http').IncomingMessage): void => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json: unknown = null;
        try {
          json = JSON.parse(body);
        } catch {
          /* non-JSON body kept as text below */
        }
        resolve({
          status: res.statusCode ?? null,
          json,
          text: json === null ? body.slice(0, 500) : null,
        });
      });
    };
    const req =
      protocol === 'https' ? httpsRequest(options, onResponse) : httpRequest(options, onResponse);
    req.on('timeout', () => {
      req.destroy();
      resolve({ status: null, error: 'timeout' });
    });
    req.on('error', (err) => resolve({ status: null, error: String(err) }));
    req.end();
  });
}

/** Recursively collect leaf key paths of a JSON value (depth-limited). */
export function keyPaths(value: unknown, prefix = '', depth = 0, out: string[] = []): string[] {
  if (depth > 6 || value === null || typeof value !== 'object') return out;
  if (Array.isArray(value)) {
    const first: unknown = value[0];
    if (first !== null && typeof first === 'object') {
      keyPaths(first, `${prefix}[0]`, depth + 1, out);
    }
    return out;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object') keyPaths(v, p, depth + 1, out);
    else out.push(p);
  }
  return out;
}

function redactByKey(value: unknown, removed: Set<string>): unknown {
  if (Array.isArray(value)) return value.map((item) => redactByKey(item, removed));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k)) {
        collectStrings(v, removed);
        out[k] = '[redacted]';
      } else {
        out[k] = redactByKey(v, removed);
      }
    }
    return out;
  }
  return value;
}

function collectStrings(value: unknown, into: Set<string>): void {
  if (typeof value === 'string') {
    if (value.length >= MIN_REPEATED_VALUE_LENGTH) into.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, into);
  } else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) collectStrings(item, into);
  }
}

function redactValues(value: unknown, removed: readonly string[]): unknown {
  if (typeof value === 'string') {
    let text = value;
    for (const name of removed) text = text.split(name).join('[redacted]');
    return text;
  }
  if (Array.isArray(value)) return value.map((item) => redactValues(item, removed));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = redactValues(v, removed);
    }
    return out;
  }
  return value;
}

/**
 * Deep-clone a JSON value with player-identifying fields replaced by
 * '[redacted]' (B-108): first by key name, then every removed name is also
 * blanked where it reappears inside other string values (event payloads
 * repeat player names under other keys). Non-mutating.
 */
export function redactPersonalData(value: unknown): unknown {
  const removed = new Set<string>();
  const byKey = redactByKey(value, removed);
  // Longest first, so a name that contains another is replaced whole.
  const names = [...removed].sort((a, b) => b.length - a.length);
  return names.length === 0 ? byKey : redactValues(byKey, names);
}

const LCU_ENDPOINTS = [
  '/lol-gameflow/v1/gameflow-phase',
  '/lol-champ-select/v1/session',
  '/lol-champ-select/v1/current-champion',
  '/lol-game-data/assets',
];

const LIVE_ENDPOINTS = [
  '/liveclientdata/allgamedata',
  '/liveclientdata/activeplayer',
  '/liveclientdata/eventdata',
  '/liveclientdata/playerlist',
];

function writeDump(out: string, filename: string, payload: unknown): void {
  writeFileSync(join(out, filename), JSON.stringify(redactPersonalData(payload), null, 2));
}

function summarize(res: HttpResult & { protocol?: 'http' | 'https' }): EndpointSummary {
  return {
    status: res.status,
    error: res.error,
    protocol: res.protocol,
    keys: res.json ? keyPaths(res.json).slice(0, 200) : null,
  };
}

/** Live Client Data: try HTTPS first, fall back to HTTP; record the winner. */
async function probeLive(path: string): Promise<HttpResult & { protocol?: 'http' | 'https' }> {
  const httpsRes = await httpJson('https', { port: LIVE_PORT, path });
  if (httpsRes.status !== null) return { ...httpsRes, protocol: 'https' };
  const httpRes = await httpJson('http', { port: LIVE_PORT, path });
  return { ...httpRes, protocol: 'http' };
}

async function main(): Promise<void> {
  const { out, lcuLockfile } = parseArgs(process.argv.slice(2));
  mkdirSync(out, { recursive: true });

  const lockfilePath = findLcuLockfile(lcuLockfile);
  const lockfile = lockfilePath ? readLockfile(lockfilePath) : null;
  const summary: {
    checkedAt: string;
    lcu: Record<string, EndpointSummary>;
    live: Record<string, EndpointSummary>;
  } = {
    checkedAt: new Date().toISOString(),
    lcu: {},
    live: {},
  };

  if (!lockfilePath) {
    console.log(
      'LCU lockfile not found — is the League Client running? ' +
        'Pass --lcu-lockfile <path> if it lives elsewhere. ' +
        'Skipping LCU endpoints; probing Live Client Data anyway.',
    );
  } else if (!lockfile) {
    console.log(
      `LCU lockfile at ${lockfilePath} could not be parsed ` +
        '(expected "name:pid:port:password:protocol"). Skipping LCU endpoints.',
    );
  } else {
    console.log(`LCU lockfile: ${lockfilePath} (protocol: ${lockfile.protocol})`);
    const auth = 'Basic ' + Buffer.from(`riot:${lockfile.password}`).toString('base64');
    const lcuProtocol = lockfile.protocol === 'http' ? 'http' : 'https';
    for (const path of LCU_ENDPOINTS) {
      const res = await httpJson(lcuProtocol, {
        port: lockfile.port,
        auth,
        path,
      });
      const name = path.replaceAll('/', '_');
      writeDump(out, `lcu${name}.json`, res.json ?? res.text ?? res.error ?? 'no data');
      summary.lcu[path] = summarize({ ...res, protocol: lcuProtocol });
      console.log(`LCU ${path} -> ${res.status ?? res.error}`);
    }
  }

  for (const path of LIVE_ENDPOINTS) {
    const res = await probeLive(path);
    const name = path.replace('/liveclientdata/', '');
    writeDump(out, `live-${name}.json`, res.json ?? res.text ?? res.error ?? 'no data');
    summary.live[path] = summarize(res);
    console.log(`LIVE ${path} -> ${res.status ?? res.error} (${res.protocol})`);
  }

  writeFileSync(join(out, 'summary.json'), JSON.stringify(redactPersonalData(summary), null, 2));
  console.log(
    `\nDumps + summary written to ${out}/. Do not commit them; review them before sharing.`,
  );
  console.log(
    'Player identifiers (Riot IDs, summoner names, puuids, event participant names) are ' +
      'redacted by key and by value; check the files for anything left before attaching ' +
      'summary.json or a live-*.json file to an issue.',
  );
}

const invokedAsScript =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedAsScript) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
