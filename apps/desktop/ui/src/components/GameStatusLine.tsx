/**
 * Game-screen status line (v3, D-147): one compact, non-blocking line for
 * the Live Client reader state. Same tones as the LCU status bar.
 */

import type { GameStatusView } from '../game/game-status';

const NEUTRAL =
  'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-300';
const WARNING =
  'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-900/30 dark:text-amber-200';

const TONE_CLASS: Record<GameStatusView['kind'], string> = {
  off: NEUTRAL,
  waiting: NEUTRAL,
  connected:
    'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-900/30 dark:text-emerald-200',
  unidentified: WARNING,
  unavailable: WARNING,
  error:
    'border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-900/30 dark:text-red-200',
};

export interface GameStatusLineProps {
  /** Null before the first poll resolves. */
  status: GameStatusView | null;
}

export function GameStatusLine({ status }: GameStatusLineProps) {
  if (status === null) return null;
  return (
    <p
      role="status"
      aria-live="polite"
      className={`rounded-lg border px-3 py-2 text-sm ${TONE_CLASS[status.kind]}`}
    >
      {status.text}
      {status.detail !== undefined && (
        <span className="ml-1 text-xs opacity-75">({status.detail})</span>
      )}
    </p>
  );
}
