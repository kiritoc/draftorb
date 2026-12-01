import type { PoolConfig } from '@draftorb/shared';
import { strings } from '../strings';
import { invokeCommand, isTauri } from '../tauri';
import { emptyPool, parsePoolConfig, serializePoolConfig } from './pool-model';

const POOL_FILE = 'pool.json';

let memoryPool: string | null = null;
// Set when the last read of pool.json failed (not when it was corrupt):
// saves are refused until a later read succeeds (B-175, D-155).
let poolUnreadable = false;

/** The program-stored pool (D-101); a plain browser keeps it in memory. */
export async function loadPool(): Promise<{
  pool: PoolConfig;
  notice?: string;
  /** The read itself failed: the pool shown is empty and the file is left untouched. */
  unreadable?: true;
}> {
  try {
    const raw = isTauri()
      ? await invokeCommand<string>('load_app_file', { name: POOL_FILE })
      : memoryPool;
    poolUnreadable = false;
    // The shell returns "" for a missing file: that is a first launch, not corruption.
    return parsePoolConfig(raw === '' ? null : raw);
  } catch {
    poolUnreadable = true;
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
