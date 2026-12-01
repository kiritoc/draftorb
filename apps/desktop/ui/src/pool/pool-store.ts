import type { PoolConfig } from '@draftorb/shared';
import { isInvalidContentError } from '../settings';
import { strings } from '../strings';
import { invokeCommand, isTauri } from '../tauri';
import { emptyPool, parsePoolConfig, serializePoolConfig } from './pool-model';

const POOL_FILE = 'pool.json';

let memoryPool: string | null = null;
// Set when the last read of pool.json failed (not when it was corrupt):
// saves are refused until a later read succeeds (B-175, D-155).
let poolUnreadable = false;

/**
 * The program-stored pool (D-101); a plain browser keeps it in memory. Only
 * the editor's own read owns the save guard; `probe` reads (the App sync
 * status) neither set nor clear it, so they can never unblock a save of a
 * fallback pool the editor still holds (B-175 review).
 */
export async function loadPool(options: { probe?: boolean } = {}): Promise<{
  pool: PoolConfig;
  notice?: string;
  /** The read itself failed: the pool shown is empty and the file is left untouched. */
  unreadable?: true;
}> {
  try {
    const raw = isTauri()
      ? await invokeCommand<string>('load_app_file', { name: POOL_FILE })
      : memoryPool;
    if (options.probe !== true) poolUnreadable = false;
    // The shell returns "" for a missing file: that is a first launch, not corruption.
    return parsePoolConfig(raw === '' ? null : raw);
  } catch (error) {
    if (isInvalidContentError(error)) {
      if (options.probe !== true) poolUnreadable = false;
      return parsePoolConfig('{');
    }
    if (options.probe !== true) poolUnreadable = true;
    return { pool: emptyPool(), notice: strings.poolUnreadable, unreadable: true };
  }
}

export async function savePool(pool: PoolConfig): Promise<void> {
  if (poolUnreadable) throw new Error(strings.poolUnreadableSaveBlocked);
  const raw = serializePoolConfig(pool);
  if (!isTauri()) {
    memoryPool = raw;
    return;
  }
  await invokeCommand('save_app_file', { name: POOL_FILE, json: raw });
}

export { emptyPool };
