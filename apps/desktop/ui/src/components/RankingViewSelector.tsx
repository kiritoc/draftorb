/**
 * Segmented control choosing which rankings the pick screen shows: general
 * (champion statistics), matchup (adjusted for allies and enemies) or both.
 * Session state of the screen; never persisted.
 */

import type { RankingView } from '../pick/matchup-mode';
import { strings } from '../strings';

export interface RankingViewSelectorProps {
  value: RankingView;
  /** Mid and ADC are ranked on champion statistics only (D-097): only general exists. */
  minimalRole: boolean;
  onChange: (view: RankingView) => void;
}

const OPTIONS: readonly { view: RankingView; label: string }[] = [
  { view: 'general', label: strings.rankingViewGeneral },
  { view: 'matchup', label: strings.rankingViewMatchup },
  { view: 'both', label: strings.rankingViewBoth },
];

export function RankingViewSelector({ value, minimalRole, onChange }: RankingViewSelectorProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-sm text-slate-800 dark:text-slate-200">{strings.rankingViewLabel}</span>
      <div
        role="group"
        aria-label={strings.rankingViewLabel}
        className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-700"
      >
        {OPTIONS.map(({ view, label }) => {
          const active = minimalRole ? view === 'general' : value === view;
          return (
            <button
              key={view}
              type="button"
              aria-pressed={active}
              disabled={minimalRole}
              onClick={() => onChange(view)}
              className={`rounded-md px-3 py-1 text-sm disabled:cursor-not-allowed ${
                active
                  ? 'bg-white font-medium text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      {minimalRole && (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {strings.rankingIgnoresDraftMinimal}
        </span>
      )}
    </div>
  );
}
