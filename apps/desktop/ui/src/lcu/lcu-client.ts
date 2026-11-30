/**
 * LCU poll client (BL-041a / issue #97).
 *
 * Thin impure wrapper around the `lcu_champ_select_snapshot` Tauri
 * command: invokes it, validates the payload with zod, maps the session
 * through `lcu-map` and normalizes every outcome into `LcuPollState`.
 * The Rust side already bounds each HTTP call; the extra `timeoutMs` race
 * here guarantees the UI can never hang even if the command itself stalls
 * (AC: client closed/crashed -> clean error state, manual input unaffected).
 */

import { invokeCommand, isTauri } from '../tauri';
import { mapLcuSessionJson, type LcuDraftSnapshot } from './lcu-map';
import { lcuSnapshotResultSchema } from './lcu-types';

/** Everything the pick screen needs to know after one poll. */
export type LcuPollState =
  /** Kill switch off or running outside the desktop shell: nothing was read. */
  | { readonly kind: 'disabled' }
  /** Client reachable but not in champ select (or session not live yet). */
  | { readonly kind: 'idle'; readonly phase: string }
  /** Champ-select session mapped to draft fields. */
  | { readonly kind: 'snapshot'; readonly phase: string; readonly draft: LcuDraftSnapshot }
  /** Typed failure from the Rust side (lockfile, HTTP, timeout). */
  | { readonly kind: 'unavailable'; readonly reason: string; readonly message?: string }
  /** Transport/parse failure on this side. */
  | { readonly kind: 'error'; readonly message: string };

export const LCU_COMMAND = 'lcu_champ_select_snapshot';
/** Hard cap for one poll; the Rust HTTP timeout is 3 s per request. */
export const DEFAULT_LCU_TIMEOUT_MS = 8000;

/** Injectable for tests; defaults to the real Tauri command. */
export type LcuCommand = () => Promise<unknown>;

const defaultCommand: LcuCommand = () => invokeCommand(LCU_COMMAND);

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('lcu-poll-timeout')), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
    );
  });
}

/**
 * Runs a single champ-select poll. Never throws: every failure mode maps
 * to a `LcuPollState` the UI can render or ignore.
 */
export async function pollLcuChampSelect(
  command: LcuCommand = defaultCommand,
  timeoutMs: number = DEFAULT_LCU_TIMEOUT_MS,
): Promise<LcuPollState> {
  if (!isTauri()) return { kind: 'disabled' };

  let raw: unknown;
  try {
    raw = await withTimeout(command(), timeoutMs);
  } catch (err) {
    return {
      kind: 'error',
      message: err instanceof Error ? err.message : String(err),
    };
  }

  const parsed = lcuSnapshotResultSchema.safeParse(raw);
  if (!parsed.success) {
    return { kind: 'error', message: 'lcu-bad-response' };
  }
  const result = parsed.data;

  switch (result.state) {
    case 'disabled':
      return { kind: 'disabled' };
    case 'unavailable':
      return { kind: 'unavailable', reason: result.reason, message: result.message };
    case 'ok': {
      if (result.session === null || result.session === undefined) {
        return { kind: 'idle', phase: result.phase };
      }
      const draft = mapLcuSessionJson(result.session, result.phase);
      if (draft === null) {
        return { kind: 'error', message: 'lcu-session-invalid' };
      }
      return { kind: 'snapshot', phase: result.phase, draft };
    }
  }
}
