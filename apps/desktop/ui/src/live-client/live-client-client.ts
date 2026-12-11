/**
 * Live Client Data poll client (BL-042a / issue #99).
 *
 * Thin impure wrapper around the `lcd_game_state_snapshot` Tauri command:
 * invokes it, validates the payload with zod, maps the raw endpoints
 * through `live-client-map` and normalizes every outcome into
 * `LcdPollState`. Mirrors `lcu-client.ts`: the Rust side bounds each HTTP
 * call and the extra `timeoutMs` race here guarantees the UI can never
 * hang even if the command itself stalls.
 *
 * Out-of-game is the normal case: the LCD server only runs during a game,
 * so `unavailable`/`request-failed` (connection refused) is the expected
 * idle signal, not an error — consumers should treat it like "waiting for
 * game" and keep polling on the poller's backoff cadence.
 */

import { invokeCommand, isTauri } from '../tauri';
import { mapLcdGame, type LcdGameSnapshot, type LcdMapOptions } from './live-client-map';
import { lcdSnapshotResultSchema, type LcdTransport } from './live-client-types';

/** Everything the game screen needs to know after one poll. */
export type LcdPollState =
  /** Kill switch off or running outside the desktop shell. */
  | { readonly kind: 'disabled' }
  /** LCD unreachable / HTTP error / timeout / bad payload — usually "not in game". */
  | { readonly kind: 'unavailable'; readonly reason: string; readonly message?: string }
  /** Transport/parse failure on this side. */
  | { readonly kind: 'error'; readonly message: string }
  /**
   * In-game payload mapped to players + optional `GameState`, with the
   * scheme that answered (D-150) when the shell reports it.
   */
  | {
      readonly kind: 'snapshot';
      readonly snapshot: LcdGameSnapshot;
      readonly transport?: LcdTransport;
    };

export const LCD_COMMAND = 'lcd_game_state_snapshot';
/** Hard cap for one poll; the Rust HTTP timeout is 2 s per request. */
export const DEFAULT_LCD_TIMEOUT_MS = 8000;

/** Injectable for tests; defaults to the real Tauri command. */
export type LcdCommand = () => Promise<unknown>;

const defaultCommand: LcdCommand = () => invokeCommand(LCD_COMMAND);

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('lcd-poll-timeout')), timeoutMs);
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
 * Runs a single Live Client poll. Never throws: every failure mode maps
 * to a `LcdPollState` the UI can render or ignore. `mapOptions` carries
 * the champion lookup and local-player hints into the pure mapper.
 */
export async function pollLiveClientGame(
  command: LcdCommand = defaultCommand,
  timeoutMs: number = DEFAULT_LCD_TIMEOUT_MS,
  mapOptions: LcdMapOptions = {},
): Promise<LcdPollState> {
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

  const parsed = lcdSnapshotResultSchema.safeParse(raw);
  if (!parsed.success) {
    return { kind: 'error', message: 'lcd-bad-response' };
  }
  const result = parsed.data;

  switch (result.state) {
    case 'disabled':
      return { kind: 'disabled' };
    case 'unavailable':
      return { kind: 'unavailable', reason: result.reason, message: result.message };
    case 'ok': {
      const snapshot = mapLcdGame(result.gameStats, result.players, mapOptions);
      if (snapshot === null) {
        return { kind: 'error', message: 'lcd-payload-invalid' };
      }
      return result.transport === undefined
        ? { kind: 'snapshot', snapshot }
        : { kind: 'snapshot', snapshot, transport: result.transport };
    }
  }
}
