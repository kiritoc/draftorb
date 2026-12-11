/**
 * "Which champion are you?" (v3, GOALS "Game screen": only your own
 * champion is mandatory). Shown when the draft handoff did not identify
 * the local player in the game client's player list; the narrow Live
 * Client endpoints carry no local-player marker (D-147 item 6). The
 * warning border marks the missing field.
 */

import type { LocalChoiceOption } from '../game/game-teams';
import { strings } from '../strings';

export interface LocalChampionChoiceProps {
  options: readonly LocalChoiceOption[];
  /** Index of the chosen player, or null before a choice. */
  selectedIndex: number | null;
  onChoose: (option: LocalChoiceOption | null) => void;
}

export function LocalChampionChoice({
  options,
  selectedIndex,
  onChoose,
}: LocalChampionChoiceProps) {
  return (
    <div className="space-y-1 rounded-lg border-2 border-amber-400 p-3 dark:border-amber-500/60">
      <label htmlFor="game-local-champion" className="block text-base font-medium">
        {strings.gameWhoAreYou}
      </label>
      <p className="text-sm text-slate-600 dark:text-slate-300">{strings.gameWhoAreYouHelp}</p>
      <select
        id="game-local-champion"
        value={selectedIndex === null ? '' : String(selectedIndex)}
        onChange={(event) => {
          const index = Number(event.target.value);
          onChoose(
            event.target.value === ''
              ? null
              : (options.find((option) => option.index === index) ?? null),
          );
        }}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base dark:border-slate-600 dark:bg-slate-800"
      >
        <option value="">{strings.gameWhoAreYouPlaceholder}</option>
        {options.map((option) => (
          <option key={option.index} value={String(option.index)}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
