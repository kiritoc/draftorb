/**
 * Split/join of the gzipped database around GitHub's 2 GiB asset limit. The
 * parts are plain byte slices (same as `split`), so `cat parts | gunzip` works.
 */
import { createReadStream, createWriteStream, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

import { CliError } from './cli-args';
import { DB_ASSET_NAME, DB_PART_BYTES, dbPartName, isDbPartName } from './state-release';

/** Returns the file(s) to upload: `gzPath` itself, or its parts (then removed). */
export async function splitDbAsset(
  gzPath: string,
  dir: string,
  partBytes: number = DB_PART_BYTES,
): Promise<string[]> {
  const size = statSync(gzPath).size;
  if (size <= partBytes) return [gzPath];
  const parts: string[] = [];
  for (let start = 0; start < size; start += partBytes) {
    const part = join(dir, dbPartName(parts.length));
    await pipeline(
      createReadStream(gzPath, { start, end: start + partBytes - 1 }),
      createWriteStream(part),
    );
    parts.push(part);
  }
  rmSync(gzPath);
  return parts;
}

/** Path of the downloaded database archive, rebuilt from its parts if split. */
export async function joinDbAsset(dir: string): Promise<string | null> {
  const names = readdirSync(dir);
  const gzPath = join(dir, DB_ASSET_NAME);
  if (names.includes(DB_ASSET_NAME)) return gzPath;
  const parts = names.filter(isDbPartName).sort();
  if (parts.length === 0) return null;
  for (const [index, name] of parts.entries()) {
    if (name !== dbPartName(index)) {
      throw new CliError(`Missing database part ${dbPartName(index)}.`);
    }
    const part = join(dir, name);
    await pipeline(createReadStream(part), createWriteStream(gzPath, { flags: 'a' }));
    rmSync(part);
  }
  return gzPath;
}
