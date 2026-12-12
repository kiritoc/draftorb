/**
 * Sell candidates among your own items (BL-046, D-140, D-143).
 *
 * Presentational only: each candidate carries its reason and either a sample
 * size or the "Rule" label; the wording proposes, it never orders.
 */

import type { SellAdviceView } from '../game/sell-advice';
import { strings } from '../strings';
import { ItemIcon } from './ItemIcon';

export interface SellAdviceProps {
  advice: SellAdviceView;
  iconVersion: string | null;
}

export function SellAdvice({ advice, iconVersion }: SellAdviceProps) {
  return (
    <section aria-label={strings.gameSellTitle} className="space-y-2">
      <h2 className="text-lg font-semibold">{strings.gameSellTitle}</h2>
      {advice.kind === 'roomLeft' && <p className="text-sm">{strings.gameSellRoomLeft}</p>}
      {advice.kind === 'none' && <p className="text-sm">{strings.gameSellNone}</p>}
      {advice.kind === 'options' && (
        <>
          <p className="text-xs text-slate-500 dark:text-slate-400">{strings.gameSellDisclaimer}</p>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {advice.options.map((option) => (
              <li
                key={option.itemId}
                className={`space-y-1 rounded-lg p-4 ${
                  option.highlighted
                    ? 'border-2 border-indigo-500 dark:border-indigo-400'
                    : 'border border-slate-300 dark:border-slate-600'
                }`}
              >
                <div className="flex items-center gap-2">
                  <ItemIcon
                    info={{ id: option.itemId, name: option.name, icon: option.icon }}
                    iconVersion={iconVersion}
                    sizeClass="h-10 w-10"
                  />
                  <p className="text-base font-semibold">{option.name}</p>
                  {option.highlighted && (
                    <span className="rounded bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white">
                      {strings.gameSellFeatured}
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {option.basisLine}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-300">{option.reason}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
