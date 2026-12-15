/**
 * Calculated picks for this draft beside what players bought in similar
 * games (D-177). Presentational only: several options with one highlighted
 * ("Suggested", D-140), the reasons that drove each rank, and the effects
 * the model gave no value, shown on the option itself.
 */

import type { DraftAdviceView, DraftOptionView } from '../game/draft-advice';
import { strings } from '../strings';
import { ItemIcon } from './ItemIcon';

function OptionRow({
  option,
  iconVersion,
}: {
  option: DraftOptionView;
  iconVersion: string | null;
}) {
  const border = option.highlighted
    ? 'border-2 border-indigo-500 dark:border-indigo-400'
    : 'border border-slate-200 dark:border-slate-700';
  return (
    <li className={`flex items-start gap-3 rounded-lg p-3 ${border}`}>
      <ItemIcon
        info={{ id: option.itemId, name: option.name, icon: option.icon }}
        iconVersion={iconVersion}
      />
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-base font-medium">{option.name}</p>
          {option.highlighted && (
            <span className="rounded bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white">
              {strings.gameAdviceSuggested}
            </span>
          )}
        </div>
        {option.lines.map((line, i) => (
          <p key={i} className="text-sm text-slate-600 dark:text-slate-300">
            {line}
          </p>
        ))}
        {option.caveats.map((line, i) => (
          <p key={`caveat-${i}`} className="text-sm text-amber-800 dark:text-amber-200">
            {line}
          </p>
        ))}
      </div>
    </li>
  );
}

function Column({
  title,
  options,
  empty,
  iconVersion,
}: {
  title: string;
  options: readonly DraftOptionView[];
  empty: string;
  iconVersion: string | null;
}) {
  return (
    <section aria-label={title} className="space-y-2">
      <h3 className="text-base font-semibold">{title}</h3>
      {options.length === 0 ? (
        <p className="text-sm">{empty}</p>
      ) : (
        <ol className="space-y-2">
          {options.map((option) => (
            <OptionRow key={option.itemId} option={option} iconVersion={iconVersion} />
          ))}
        </ol>
      )}
    </section>
  );
}

export function DraftAdvice({
  draft,
  iconVersion,
}: {
  draft: DraftAdviceView;
  iconVersion: string | null;
}) {
  return (
    <div className="space-y-2">
      <p className="text-base font-medium">{draft.context}</p>
      {draft.fed !== null && (
        <p className="text-base text-amber-800 dark:text-amber-200">{draft.fed}</p>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Column
          title={strings.draftCalculated}
          options={draft.calculated}
          empty={strings.draftNoCalculated}
          iconVersion={iconVersion}
        />
        <Column
          title={strings.draftObserved}
          options={draft.observed}
          empty={strings.draftNoPopular}
          iconVersion={iconVersion}
        />
      </div>
      {draft.scenarios.map((s) => (
        <p key={s.label} className="text-sm">
          <span className="font-medium">{s.label}</span> {s.names}
        </p>
      ))}
      <p className="text-xs text-slate-500 dark:text-slate-400">{strings.draftDisclaimer}</p>
    </div>
  );
}
