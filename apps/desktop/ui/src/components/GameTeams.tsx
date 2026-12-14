/**
 * Game-screen scoreboard (v3, GOALS "Game screen"): both teams as read
 * from the game client — champion, role, K/D/A, creep score, level and
 * items. Presentational only. A champion name that did not match the
 * champion list gets a warning border (GOALS: missing fields are flagged,
 * never guessed).
 */

import type { Champion, ChampionId } from '@draftorb/shared';

import { championIconUrl } from '../data/champion-icons';
import type { ItemIconInfo } from '../data/items';
import type { GamePlayerRow, GameTeamView } from '../game/game-teams';
import { strings } from '../strings';
import { ChampionPortrait } from './ChampionPortrait';
import { ItemIcon } from './ItemIcon';

export interface GameTeamsProps {
  teams: readonly GameTeamView[];
  champions: readonly Champion[];
  items: ReadonlyMap<number, ItemIconInfo>;
  iconVersion: string | null;
  /** Champions the player highlighted for the item model. */
  focus?: ReadonlySet<ChampionId>;
  onToggleFocus?: (championId: ChampionId) => void;
}

function PlayerRow({
  row,
  iconFor,
  items,
  iconVersion,
  focus,
  onToggleFocus,
}: {
  focus?: ReadonlySet<ChampionId> | undefined;
  onToggleFocus?: ((championId: ChampionId) => void) | undefined;
  row: GamePlayerRow;
  iconFor: (id: ChampionId | null) => string | null;
  items: ReadonlyMap<number, ItemIconInfo>;
  iconVersion: string | null;
}) {
  const unknown = row.championId === null;
  const border = unknown
    ? 'border-amber-400 dark:border-amber-500/60'
    : row.isMe
      ? 'border-indigo-400 dark:border-indigo-500/70'
      : 'border-slate-200 dark:border-slate-700';
  const name = unknown ? strings.gameChampionUnknown(row.championName) : row.championName;
  const stats = [
    strings.gameKda(row.kills, row.deaths, row.assists),
    ...(row.creepScore !== null ? [strings.gameCs(row.creepScore)] : []),
    ...(row.level !== null ? [strings.gameLevel(row.level)] : []),
  ].join(' · ');
  return (
    <li className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 ${border}`}>
      <ChampionPortrait name={row.championName} iconUrl={iconFor(row.championId)} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-base font-medium">
          {name}
          {row.isMe && (
            <span className="ml-2 rounded bg-indigo-600 px-1.5 py-0.5 text-xs text-white">
              {strings.gameYou}
            </span>
          )}
          {row.role !== null && (
            <span className="ml-2 text-sm text-slate-500 dark:text-slate-400">
              {strings.roleNames[row.role]}
            </span>
          )}
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-300">{stats}</p>
      </div>
      {onToggleFocus !== undefined && row.championId !== null && !row.isMe && (
        <button
          type="button"
          aria-pressed={focus?.has(row.championId) === true}
          aria-label={strings.gameFocusLabel(row.championName)}
          onClick={() => {
            if (row.championId !== null) onToggleFocus(row.championId);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm aria-pressed:border-amber-500 aria-pressed:bg-amber-100 aria-pressed:text-amber-900 dark:border-slate-600"
        >
          {strings.gameFocus}
        </button>
      )}
      <div className="flex flex-wrap gap-1">
        {row.items.length === 0 ? (
          <span className="text-xs text-slate-500 dark:text-slate-400">{strings.gameNoItems}</span>
        ) : (
          row.items.map((itemId, slot) => {
            const info = items.get(itemId) ?? {
              id: itemId,
              name: strings.itemFallback(itemId),
              icon: '',
            };
            return <ItemIcon key={`${slot}-${itemId}`} info={info} iconVersion={iconVersion} />;
          })
        )}
      </div>
    </li>
  );
}

export function GameTeams({
  teams,
  champions,
  items,
  iconVersion,
  focus,
  onToggleFocus,
}: GameTeamsProps) {
  const icons = new Map(champions.map((c) => [c.id, c.icon]));
  const iconFor = (id: ChampionId | null): string | null => {
    const icon = id === null ? undefined : icons.get(id);
    return icon === undefined ? null : championIconUrl(iconVersion, icon);
  };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {teams.map((team) => (
        <section key={team.label} aria-label={team.label} className="space-y-2">
          <h3 className="text-base font-semibold">{team.label}</h3>
          <ul className="space-y-2">
            {team.rows.map((row) => (
              <PlayerRow
                key={row.index}
                row={row}
                iconFor={iconFor}
                items={items}
                iconVersion={iconVersion}
                focus={focus}
                onToggleFocus={onToggleFocus}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
