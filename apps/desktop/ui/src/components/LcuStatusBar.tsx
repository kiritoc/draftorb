/**
 * LCU auto-fill status bar (BL-041b / issue #98, SPECS §9/§10).
 *
 * One compact, non-blocking line under the entry bar: connection state,
 * the degraded-snapshot warning, the detected-role one-click hint and the
 * confirm/resume control. It never gates input — every state leaves the
 * manual draft path fully usable.
 */

import type { Role } from '@draftorb/shared';
import { strings } from '../strings';
import type { LcuStatusView } from '../lcu/lcu-status';

export interface LcuStatusBarProps {
  /** Latest poll-state view; null before the first poll resolves. */
  status: LcuStatusView | null;
  /** Role reported by the client for the local player, when identified. */
  detectedRole: Role | null;
  /** Currently selected role (screen-level selector). */
  currentRole: Role;
  /** One-click role adoption; absent hides the hint button. */
  onUseRole?: (role: Role) => void;
  /**
   * False when the detected role is disabled by the coverage verdict (D-126):
   * the hint explains why instead of offering a button that cannot work (B-153).
   */
  roleSelectable?: boolean;
  /** At least one field still carries the "auto" state. */
  autoActive: boolean;
  /** Draft was confirmed; auto-fill is frozen until resume. */
  confirmed: boolean;
  onConfirm: () => void;
  onResume: () => void;
}

const TONE_CLASS: Record<LcuStatusView['kind'], string> = {
  off: 'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-300',
  waiting:
    'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-300',
  connected:
    'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-900/30 dark:text-emerald-200',
  degraded:
    'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-900/30 dark:text-amber-200',
  unavailable:
    'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-900/30 dark:text-amber-200',
  error:
    'border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-900/30 dark:text-red-200',
  paused:
    'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-900/30 dark:text-sky-200',
};

const BUTTON_CLASS =
  'rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700';

export function LcuStatusBar({
  status,
  detectedRole,
  currentRole,
  onUseRole,
  roleSelectable = true,
  autoActive,
  confirmed,
  onConfirm,
  onResume,
}: LcuStatusBarProps) {
  if (status === null) return null;

  const showRoleHint =
    detectedRole !== null && detectedRole !== currentRole && onUseRole !== undefined;
  const inChampSelect = status.kind === 'connected' || status.kind === 'degraded';
  const showConfirm = autoActive && !confirmed && inChampSelect;
  const showResume = confirmed && status.kind !== 'off';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm ${TONE_CLASS[status.kind]}`}
    >
      <span>
        {status.text}
        {status.detail !== undefined && (
          <span className="ml-1 text-xs opacity-75">({status.detail})</span>
        )}
      </span>
      {showRoleHint && (
        <span className="flex items-center gap-1.5">
          <span className="text-xs font-medium">
            {strings.lcuDetectedRole(strings.roleNames[detectedRole])}
          </span>
          {roleSelectable ? (
            <button
              type="button"
              className={BUTTON_CLASS}
              onClick={() => onUseRole?.(detectedRole)}
            >
              {strings.lcuUseRole(strings.roleNames[detectedRole])}
            </button>
          ) : (
            <span className="text-xs opacity-75">{strings.roleNeedsData}</span>
          )}
        </span>
      )}
      {showConfirm && (
        <button type="button" className={BUTTON_CLASS} onClick={onConfirm}>
          {strings.lcuConfirmDraft}
        </button>
      )}
      {showResume && (
        <button type="button" className={BUTTON_CLASS} onClick={onResume}>
          {strings.lcuResumeAutoFill}
        </button>
      )}
    </div>
  );
}
