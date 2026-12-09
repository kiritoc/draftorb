import { strings } from '../strings';

/**
 * Riot's non-endorsement notice (D-165). Rendered at the bottom of every
 * screen so it stays "readily visible to players", as the Riot policy asks.
 */
export function LegalNotice() {
  return (
    <footer className="border-t border-slate-200 px-6 py-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
      <p>{strings.legalNotice}</p>
    </footer>
  );
}
