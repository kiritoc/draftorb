/**
 * "<gameName>'s picks" — the personalized list (D-162 item 1, SPECS §18.3).
 * Paginated like the other lists. Labelled "indicative" until the blend
 * constants are fitted; an entry without enough games shows its sample size
 * and never a percentage (golden rule 8).
 */

import { useMemo, useReducer, useState } from 'react';

import type { Champion, PersonalizedEntry } from '@draftorb/shared';
import { RECOMMENDATION_PAGE_SIZE } from '../config';
import { championName } from '../champion-name';
import { championIconUrl } from '../data/champion-icons';
import { paginate } from '../pick/pagination';
import type { PersonalList } from '../pick/personal-list';
import { strings } from '../strings';
import { ChampionPortrait } from './ChampionPortrait';
import { pageCountReducer } from './RecommendationsList';

export interface PersonalPicksListProps {
  list: PersonalList;
  champions: Champion[];
  iconVersion?: string | null;
  resetKey: unknown;
  pageSize?: number;
}

function PersonalPickCard({
  entry,
  champions,
  iconVersion,
}: {
  entry: PersonalizedEntry;
  champions: Champion[];
  iconVersion: string | null;
}) {
  const champion = champions.find((c) => c.id === entry.championId);
  const name = championName(champions, entry.championId);
  const level = entry.fallbackLevel;
  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
      <ChampionPortrait
        name={name}
        iconUrl={champion !== undefined ? championIconUrl(iconVersion, champion.icon) : null}
        size="md"
      />
      <div className="flex flex-col">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{name}</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {strings.personalOverallRank(entry.overallRank)}
          </span>
        </div>
        {entry.insufficientData || entry.profileWinRate === null ? (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {strings.personalInsufficient(entry.nEff)}
          </span>
        ) : (
          <>
            <span className="text-sm text-slate-800 dark:text-slate-200">
              {strings.personalWinRate(Math.round(entry.profileWinRate * 100))}
              {' · '}
              {strings.personalGames(entry.nEff)}
            </span>
            {level !== null && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {strings.personalLevel[level]}
              </span>
            )}
            {entry.deltaVsBaselinePp !== null && entry.baselineBucket !== null && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {strings.personalDelta(
                  Math.round(entry.deltaVsBaselinePp),
                  strings.bucketNames[entry.baselineBucket],
                )}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function PersonalPicksList({
  list,
  champions,
  iconVersion = null,
  resetKey,
  pageSize = RECOMMENDATION_PAGE_SIZE,
}: PersonalPicksListProps) {
  const { entries } = list;
  const pages = useMemo(() => paginate(entries, pageSize), [entries, pageSize]);
  const [pageCount, dispatch] = useReducer(pageCountReducer, 1);
  const [seenResetKey, setSeenResetKey] = useState(resetKey);
  if (seenResetKey !== resetKey) {
    setSeenResetKey(resetKey);
    dispatch({ type: 'reset' });
  }
  const visibleCount = Math.min(pageCount * pageSize, entries.length);
  const exhausted = visibleCount >= entries.length;

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <h2 className="text-sm font-medium text-slate-900 dark:text-slate-100">
          {strings.personalPicksTitle(list.gameName)}
        </h2>
        <span
          title={strings.personalIndicativeHint}
          className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-900/30 dark:text-amber-300"
        >
          {strings.personalIndicative}
        </span>
        <span
          role="status"
          aria-live="polite"
          className="text-xs text-slate-500 dark:text-slate-400"
        >
          {strings.showingCount(visibleCount, entries.length)}
        </span>
        <div aria-hidden="true" className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
      </div>
      {list.error !== null ? (
        <p role="alert" className="p-6 text-center text-red-600 dark:text-red-400">
          {strings.loadFailed(list.error)}
        </p>
      ) : entries.length === 0 ? (
        <p className="p-6 text-center text-slate-500 dark:text-slate-400">
          {strings.recommendationsEmpty}
        </p>
      ) : (
        <div className="reco-grid" data-density="auto">
          {pages
            .slice(0, pageCount)
            .flat()
            .map((entry) => (
              <PersonalPickCard
                key={entry.championId}
                entry={entry}
                champions={champions}
                iconVersion={iconVersion}
              />
            ))}
        </div>
      )}
      {!exhausted && entries.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => dispatch({ type: 'showMore', maxPages: pages.length })}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {strings.showMore(Math.min(pageSize, entries.length - visibleCount))}
          </button>
        </div>
      )}
    </section>
  );
}
