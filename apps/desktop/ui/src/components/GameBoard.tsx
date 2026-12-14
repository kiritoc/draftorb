/**
 * Game-screen body (v3): status line, clock, "which champion are you?",
 * next-item options, sell candidates and both teams. Presentational and hook-free apart
 * from its children, so tests render it with `renderToStaticMarkup`;
 * `screens/GameScreen.tsx` owns the poller and the data loads.
 */

import type { Champion, ChampionId } from '@draftorb/shared';

import type { ItemIconInfo } from '../data/items';
import type { GameStatusView } from '../game/game-status';
import {
  formatGameClock,
  gameTeams,
  localChoiceOptions,
  type LocalChoiceOption,
} from '../game/game-teams';
import type { ItemAdviceView } from '../game/item-advice';
import type { SellAdviceView } from '../game/sell-advice';
import type { LcdGameSnapshot } from '../live-client/live-client-map';
import { strings } from '../strings';
import { GameStatusLine } from './GameStatusLine';
import { GameTeams } from './GameTeams';
import { ItemAdvice } from './ItemAdvice';
import { LocalChampionChoice } from './LocalChampionChoice';
import { SellAdvice } from './SellAdvice';

/** Where the item suggestions stand for the current snapshot. */
export type GameAdviceState =
  | { readonly kind: 'ready'; readonly view: ItemAdviceView; readonly sell?: SellAdviceView }
  /** Local player not identified yet: nothing to advise on. */
  | { readonly kind: 'waitingForYou' }
  | { readonly kind: 'loading' }
  /** No cached release, or it lacks the item catalog or classes. */
  | { readonly kind: 'noData' }
  | { readonly kind: 'error'; readonly message: string };

export interface GameBoardProps {
  status: GameStatusView | null;
  /** Latest in-game snapshot; null out of game or with reading off. */
  snapshot: LcdGameSnapshot | null;
  champions: readonly Champion[];
  items: ReadonlyMap<number, ItemIconInfo>;
  iconVersion: string | null;
  advice: GameAdviceState;
  /** The player's own "which champion are you?" answer (index into players). */
  chosenIndex: number | null;
  onChoose: (option: LocalChoiceOption | null) => void;
  focus?: ReadonlySet<ChampionId>;
  onToggleFocus?: (championId: ChampionId) => void;
}

function AdviceBlock({
  advice,
  iconVersion,
}: {
  advice: GameAdviceState;
  iconVersion: string | null;
}) {
  switch (advice.kind) {
    case 'ready':
      return (
        <>
          <ItemAdvice advice={advice.view} iconVersion={iconVersion} />
          {advice.sell !== undefined && (
            <SellAdvice advice={advice.sell} iconVersion={iconVersion} />
          )}
        </>
      );
    case 'waitingForYou':
      return <p className="text-base">{strings.gameAdviceWaitingForYou}</p>;
    case 'loading':
      return <p className="text-base">{strings.loading}</p>;
    case 'noData':
      return <p className="text-base">{strings.gameAdviceNoData}</p>;
    case 'error':
      return (
        <p role="alert" className="text-base text-red-700 dark:text-red-300">
          {strings.gameAdviceLoadFailed(advice.message)}
        </p>
      );
  }
}

export function GameBoard({
  status,
  snapshot,
  champions,
  items,
  iconVersion,
  advice,
  chosenIndex,
  onChoose,
  focus,
  onToggleFocus,
}: GameBoardProps) {
  const showChoice = snapshot !== null && (!snapshot.localPlayerIdentified || chosenIndex !== null);
  return (
    <section aria-label={strings.gameTitle} className="space-y-4">
      <GameStatusLine status={status} />
      {snapshot !== null && (
        <>
          <p className="text-base text-slate-600 dark:text-slate-300">
            {snapshot.gameTimeSeconds === null
              ? strings.gameClockUnknown
              : strings.gameClock(formatGameClock(snapshot.gameTimeSeconds))}
          </p>
          {snapshot.unmappedChampionNames.length > 0 && (
            <p className="rounded-lg border border-amber-400 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/60 dark:text-amber-200">
              {strings.gameUnmappedChampions(snapshot.unmappedChampionNames.join(', '))}
            </p>
          )}
          {showChoice && (
            <LocalChampionChoice
              options={localChoiceOptions(snapshot)}
              selectedIndex={chosenIndex}
              onChoose={onChoose}
            />
          )}
          <AdviceBlock advice={advice} iconVersion={iconVersion} />
          {snapshot.players.length === 0 ? (
            <p className="text-base">{strings.gameNoPlayers}</p>
          ) : (
            <GameTeams
              teams={gameTeams(snapshot)}
              champions={champions}
              items={items}
              iconVersion={iconVersion}
              {...(focus !== undefined ? { focus } : {})}
              {...(onToggleFocus !== undefined ? { onToggleFocus } : {})}
            />
          )}
        </>
      )}
    </section>
  );
}
