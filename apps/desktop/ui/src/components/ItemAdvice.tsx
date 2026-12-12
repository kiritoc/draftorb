/**
 * Next-item options (v3, SPECS §8.2, D-140, D-143 guardrails 2-3).
 *
 * Presentational only: several options with one highlighted ("Suggested"),
 * each with its sample-sized observed result or its rule label, the pick
 * share on its own line, the engine's reasons, and the items that did less
 * well in the same context. Wording stays "options, not orders".
 */

import type { ItemIconInfo } from '../data/items';
import type { ItemAdviceView, ItemOptionView } from '../game/item-advice';
import { strings } from '../strings';
import { ItemIcon } from './ItemIcon';

export interface ItemAdviceProps {
  advice: ItemAdviceView;
  iconVersion: string | null;
}

function info(option: { itemId: number; name: string; icon: string }): ItemIconInfo {
  return { id: option.itemId, name: option.name, icon: option.icon };
}

function OptionCard({
  option,
  iconVersion,
}: {
  option: ItemOptionView;
  iconVersion: string | null;
}) {
  const border = option.highlighted
    ? 'border-2 border-indigo-500 dark:border-indigo-400'
    : 'border border-slate-300 dark:border-slate-600';
  return (
    <li className={`space-y-1 rounded-lg p-4 ${border}`}>
      <div className="flex items-center gap-2">
        <ItemIcon info={info(option)} iconVersion={iconVersion} sizeClass="h-10 w-10" />
        <p className="text-base font-semibold">{option.name}</p>
        {option.fallbackLabel !== undefined && (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900 dark:text-amber-100">
            {option.fallbackLabel}
          </span>
        )}
        {option.fallbackLabel === undefined && (
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {option.evidence.label}
          </span>
        )}
        {option.highlighted && (
          <span className="rounded bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white">
            {strings.gameAdviceSuggested}
          </span>
        )}
      </div>
      <p className="text-sm text-slate-700 dark:text-slate-200">{option.statsLine}</p>
      {option.shareLine !== undefined && (
        <p className="text-sm text-slate-600 dark:text-slate-300">{option.shareLine}</p>
      )}
      {option.reasons.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-slate-500 dark:text-slate-400">
          {option.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function ItemAdvice({ advice, iconVersion }: ItemAdviceProps) {
  return (
    <section aria-label={strings.gameAdviceTitle} className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold">{strings.gameAdviceTitle}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {strings.gameAdviceRole(strings.roleNames[advice.role])}
        </p>
      </div>
      {advice.kind === 'full' && <p className="text-base">{strings.gameAdviceFull}</p>}
      {advice.kind === 'none' && <p className="text-base">{strings.gameAdviceNone}</p>}
      {advice.kind === 'options' && (
        <>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {strings.gameAdviceDisclaimer}
          </p>
          <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {advice.options.map((option) => (
              <OptionCard key={option.itemId} option={option} iconVersion={iconVersion} />
            ))}
          </ol>
          {advice.scenarios.length > 0 && (
            <div className="space-y-1" aria-label="Item recommendation scenarios">
              <h3 className="text-sm font-medium">Win / lose / even scenarios</h3>
              <ul className="flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-300">
                {advice.scenarios.map((scenario) => (
                  <li
                    key={scenario.scenario}
                    className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700"
                  >
                    <span className="font-semibold capitalize">{scenario.scenario}</span>
                    {`: ${scenario.topItemNames.join(', ')}`}
                    {scenario.fallback ? ' · Rule fallback' : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {advice.skip.length > 0 && (
            <div className="space-y-1">
              <h3 className="text-sm font-medium">{strings.gameAdviceSkipTitle}</h3>
              <ul className="flex flex-wrap gap-2 text-sm text-slate-600 dark:text-slate-300">
                {advice.skip.map((item) => (
                  <li key={item.itemId} className="flex items-center gap-1">
                    <ItemIcon info={info(item)} iconVersion={iconVersion} sizeClass="h-6 w-6" />
                    {item.name}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
