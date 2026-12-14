/**
 * Game screen (v3, GOALS "Game screen", SPECS §8.2/§9, D-140, D-147).
 *
 * Owns the Live Client poller and the data loads; `GameBoard` renders.
 * The poller starts on mount and reads the kill switch on every tick, so
 * the Settings toggle applies without a restart. The champion lookup and
 * the local-player hint (the player's own choice, else the pick-screen
 * handoff) live in a ref the poll closure reads, because the poller
 * captures its options once (D-147 consequences).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import type { ChampionId, Role } from '@draftorb/shared';

import { GameBoard, type GameAdviceState } from '../components/GameBoard';
import { loadChampionIconVersion } from '../data/champion-icons';
import { loadChampionCatalog, type ChampionCatalog } from '../data/export-data';
import { loadGameItemData } from '../data/game-items';
import { buildItemIndex, loadItemCatalog, type ItemIconInfo } from '../data/items';
import type { DraftHandoff } from '../draft-handoff';
import { trackGame, type GameIdentity } from '../game/game-identity';
import { describeGameStatus, isOutOfGame } from '../game/game-status';
import { championLookup, localHint, type LocalChoiceOption } from '../game/game-teams';
import { adviceRole, adviseItems, type GameItemData } from '../game/item-advice';
import { adviseSells } from '../game/sell-advice';
import { pollLiveClientGame, type LcdPollState } from '../live-client/live-client-client';
import type { LcdMapOptions } from '../live-client/live-client-map';
import { createLiveClientPoller, type LiveClientPoller } from '../live-client/live-client-poller';

export interface GameScreenProps {
  /** Role used when neither the game client nor the draft names one. */
  fallbackRole: Role;
  /** Pick-screen draft: the drafted champion is the local-player hint. */
  draftHandoff?: DraftHandoff;
  /** Settings kill switch (`liveClientEnabled`, absent = on). */
  liveClientEnabled?: boolean;
  dataReadyNonce: number;
}

type ItemLoad =
  | { readonly kind: 'ready'; readonly data: GameItemData }
  | { readonly kind: 'noData' }
  | { readonly kind: 'error'; readonly message: string };

const NO_ITEMS: ReadonlyMap<number, ItemIconInfo> = new Map();
const NO_FOCUS: ReadonlySet<ChampionId> = new Set();

export function GameScreen({
  fallbackRole,
  draftHandoff,
  liveClientEnabled = true,
  dataReadyNonce,
}: GameScreenProps) {
  const [pollState, setPollState] = useState<LcdPollState | null>(null);
  const [choice, setChoice] = useState<LocalChoiceOption | null>(null);
  const [catalog, setCatalog] = useState<ChampionCatalog | null>(null);
  const [itemIndex, setItemIndex] = useState<ReadonlyMap<number, ItemIconInfo>>(NO_ITEMS);
  const [iconVersion, setIconVersion] = useState<string | null>(null);
  const [itemLoad, setItemLoad] = useState<{ key: string; load: ItemLoad } | null>(null);

  // Champions highlighted by the player for the item model. Per game: reset
  // when the poller shows another game (see `game/game-identity.ts`).
  const [focus, setFocus] = useState<ReadonlySet<ChampionId>>(NO_FOCUS);

  const enabledRef = useRef(liveClientEnabled);
  const mapOptionsRef = useRef<LcdMapOptions>({});
  const pollerRef = useRef<LiveClientPoller | null>(null);
  const gameRef = useRef<GameIdentity | null>(null);

  useEffect(() => {
    enabledRef.current = liveClientEnabled;
  });

  const handoffChampionId = draftHandoff?.championId ?? null;
  const handoffRole = handoffChampionId === null ? null : (draftHandoff?.draft.userRole ?? null);
  const championIdByKey = useMemo(() => championLookup(catalog?.champions ?? []), [catalog]);
  const hint = useMemo(
    () => localHint(choice, handoffChampionId, handoffRole),
    [choice, handoffChampionId, handoffRole],
  );

  // Declared before the poller effect so the first poll already carries
  // the options; later changes trigger one immediate poll.
  useEffect(() => {
    mapOptionsRef.current = { championIdByKey, ...hint };
    void pollerRef.current?.pollOnce();
  }, [championIdByKey, hint]);

  useEffect(() => {
    const poller = createLiveClientPoller({
      isEnabled: () => enabledRef.current,
      poll: (timeoutMs) => pollLiveClientGame(undefined, timeoutMs, mapOptionsRef.current),
      onState: (state) => {
        setPollState(state);
        if (isOutOfGame(state)) setChoice(null);
        const tracked = trackGame(gameRef.current, state);
        gameRef.current = tracked.identity;
        if (tracked.newGame) setFocus(NO_FOCUS);
      },
    });
    pollerRef.current = poller;
    poller.start();
    return () => {
      poller.stop();
      pollerRef.current = null;
    };
  }, []);

  // Champion and item catalogs for names, portraits and item icons.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next = await loadChampionCatalog();
      if (cancelled || next === null) return;
      setCatalog(next);
      const [version, items] = await Promise.all([
        loadChampionIconVersion(next.patch),
        loadItemCatalog(next.patch).catch(() => null),
      ]);
      if (cancelled) return;
      setIconVersion(version);
      setItemIndex(items === null ? NO_ITEMS : buildItemIndex(items));
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dataReadyNonce]);

  const snapshot = pollState?.kind === 'snapshot' ? pollState.snapshot : null;
  const role = snapshot === null ? fallbackRole : adviceRole(snapshot, handoffRole ?? fallbackRole);
  const meChampionId = snapshot?.gameState?.me.championId ?? null;
  const itemKey = meChampionId === null ? null : `${role}:${meChampionId}:${dataReadyNonce}`;

  useEffect(() => {
    if (meChampionId === null) return;
    const key = `${role}:${meChampionId}:${dataReadyNonce}`;
    let cancelled = false;
    void loadGameItemData(role, meChampionId)
      .then((data) => {
        if (cancelled) return;
        setItemLoad({ key, load: data === null ? { kind: 'noData' } : { kind: 'ready', data } });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setItemLoad({ key, load: { kind: 'error', message } });
      });
    return () => {
      cancelled = true;
    };
  }, [role, meChampionId, dataReadyNonce]);

  const toggleFocus = (championId: ChampionId): void => {
    setFocus((previous) => {
      const next = new Set(previous);
      if (!next.delete(championId)) next.add(championId);
      return next;
    });
  };
  const load = itemLoad !== null && itemLoad.key === itemKey ? itemLoad.load : null;
  const advice = useMemo((): GameAdviceState => {
    if (snapshot === null || snapshot.gameState === null) return { kind: 'waitingForYou' };
    if (load === null) return { kind: 'loading' };
    if (load.kind !== 'ready') return load;
    const view = adviseItems(snapshot, role, load.data, [...focus]);
    if (view === null) return { kind: 'waitingForYou' };
    const sell = adviseSells(snapshot, role, load.data);
    return { kind: 'ready', view, ...(sell === null ? {} : { sell }) };
  }, [snapshot, role, load, focus]);

  return (
    <GameBoard
      status={pollState === null ? null : describeGameStatus(pollState)}
      snapshot={snapshot}
      champions={catalog?.champions ?? []}
      items={itemIndex}
      iconVersion={iconVersion}
      advice={advice}
      chosenIndex={choice?.index ?? null}
      onChoose={setChoice}
      focus={focus}
      onToggleFocus={toggleFocus}
    />
  );
}
