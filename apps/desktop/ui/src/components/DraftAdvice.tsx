/** Calculated picks for this draft beside the most bought items (D-177). */

import type { DraftAdviceView, DraftOptionView } from '../game/draft-advice';
import { strings } from '../strings';
import { ItemIcon } from './ItemIcon';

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
            <li
              key={option.itemId}
              className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
            >
              <ItemIcon
                info={{ id: option.itemId, name: option.name, icon: option.icon }}
                iconVersion={iconVersion}
              />
              <div className="min-w-0">
                <p className="text-base font-medium">{option.name}</p>
                {option.lines.map((line) => (
                  <p key={line} className="text-sm text-slate-600 dark:text-slate-300">
                    {line}
                  </p>
                ))}
              </div>
            </li>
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
          title={strings.draftMostBought}
          options={draft.popular}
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
