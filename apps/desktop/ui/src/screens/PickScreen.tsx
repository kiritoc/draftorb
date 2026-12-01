/**
 * Pick screen (BL-009/BL-024): draft slots for the user's pick,
 * four allies and five enemies, and a rank selector.
 * The engine's `recommend` output renders as "From your pool" above
 * "Best overall" (D-024 invariants, 5-per-page "Show more").
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { DEFAULT_CONFIG, indexBaselines, rankToBucket, recommend } from '@draftorb/engine';
import {
  type Champion,
  type ChampionId,
  type DraftInput,
  type InsufficientDataEntry,
  type PoolConfig,
  type PoolUnavailableEntry,
  type Rank,
  type Recommendation,
  rankSchema,
  type Role,
} from '@draftorb/shared';
import type { ProfileLoad } from '../profile/profile-export';
import type { DraftHandoff } from '../draft-handoff';
import { emptyPool, loadPool, savePool } from '../pool/pool-store';
import { dropUnknownChampions, serializePoolConfig } from '../pool/pool-model';
import { loadChampionCatalog, loadPickData, type ChampionCatalog } from '../data/export-data';
import { loadMatchupConfig, type MatchupConfig } from '../data/backtest-report';
import { championName } from '../champion-name';
import { loadChampionIconVersion } from '../data/champion-icons';
import { championsForSlot } from '../pick/champion-availability';
import { enemyRoleViews } from '../pick/enemy-roles';
import {
  addBan,
  isPickTargetIndex,
  nextEmptyTarget,
  PICK_TARGETS,
  removeBan,
} from '../pick/draft-entry';
import { pickDataForRole, type LoadedPickData } from '../pick/pick-data-role';
import { DraftSlot, type DraftSlotEditAspect, type DraftSlotState } from '../components/DraftSlot';
import { DraftEntryBar, type EntryTargetInfo } from '../components/DraftEntryBar';
import { LcuStatusBar } from '../components/LcuStatusBar';
import {
  applyLcuSnapshot,
  confirmLcuAutoFill,
  EMPTY_LCU_AUTO_STATE,
  hasLcuAutoFields,
  lcuSlotAutoFlags,
  lcuSlotKey,
  markLcuBanRemoved,
  markLcuSlotManual,
  resumeLcuAutoFill,
  startLcuSession,
  trackLcuSession,
  INITIAL_LCU_SESSION_TRACKER,
  type LcuAutoFillState,
} from '../lcu/lcu-autofill';
import type { LcuPollState } from '../lcu/lcu-client';
import { createLcuPoller } from '../lcu/lcu-poller';
import { describeLcuStatus } from '../lcu/lcu-status';
import { PickRecommendations } from '../components/PickRecommendations';
import { PickScreenFrame } from '../components/PickScreenFrame';
import { pickLoadView } from '../pick/pick-load-view';
import { PoolEditor } from '../components/PoolEditor';
import { roleAvailability } from '../roles';
import { strings } from '../strings';

const DEFAULT_RANK: Rank = 'DIAMOND';
const ALLY_COUNT = 4;
const ENEMY_COUNT = 5;

function emptySlot(): DraftSlotState {
  return { championId: null };
}

function isFilled(slot: DraftSlotState): slot is { championId: number; role?: Role } {
  return slot.championId != null;
}

export interface PickScreenProps {
  role: Role;
  profileLoad: ProfileLoad;
  /** Bumped each time the launch data download settles; triggers a cache reload. */
  dataReadyNonce: number;
  /** Repo folder for the pool editor's repo-file actions (SPECS §19.3). */
  repoFolder?: string;
  /** Called after the pool is saved or exported to the repo file (D-118 banner). */
  onPoolChanged?: () => void;
  /** D-126 empty verdict: skip recommendation data, keep the pool editor. */
  noEligibleRole?: boolean;
  /**
   * BL-058: reports the locked champion and draft input whenever they
   * change so the setup screen can reuse them without re-entry.
   */
  onDraftHandoffChange?: (handoff: DraftHandoff) => void;
  /**
   * B-089: reports whether the matchup layers are active for the loaded
   * role/patch so the header can hide the baseline-ranking pill (D-133).
   */
  onMatchupEnabledChange?: (enabled: boolean) => void;
  /**
   * BL-041b: LCU kill switch (settings `lcuEnabled`, absent = enabled).
   * When false the poller emits `disabled` and nothing is read.
   */
  lcuEnabled?: boolean;
  /**
   * BL-041b: one-click adoption of the client-detected role; absent hides
   * the hint (the role selector stays the only way to change roles).
   */
  onRoleChange?: (role: Role) => void;
  /** D-126 coverage verdict; the detected-role hint offers only selectable roles (B-153). */
  enabledRoles?: readonly Role[];
}

export function PickScreen({
  role,
  profileLoad,
  dataReadyNonce,
  repoFolder,
  onPoolChanged,
  noEligibleRole = false,
  onDraftHandoffChange,
  onMatchupEnabledChange,
  lcuEnabled = true,
  onRoleChange,
  enabledRoles,
}: PickScreenProps) {
  // Tagged with the role it was loaded for (B-113): after a role switch the
  // previous role's tables read as "loading" until the new load resolves.
  const [loadedPickData, setLoadedPickData] = useState<LoadedPickData | null>(null);
  const pickData = pickDataForRole(loadedPickData, role);
  // D-133: matchup layers run only when the archived backtest report
  // validates them for this role on the loaded patch; null keeps the
  // champion-baseline ranking (fail-safe).
  const [matchupConfig, setMatchupConfig] = useState<MatchupConfig | null>(null);
  const [catalog, setCatalog] = useState<ChampionCatalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // B-150: "nothing cached" is a state, not an error (first launch downloads).
  const [noCache, setNoCache] = useState(false);
  const [iconVersion, setIconVersion] = useState<string | null>(null);
  const [poolConfig, setPoolConfig] = useState<PoolConfig>(emptyPool());
  const [poolEditorOpen, setPoolEditorOpen] = useState(false);
  const [user, setUser] = useState<DraftSlotState>({ championId: null });
  const [allies, setAllies] = useState<DraftSlotState[]>(
    Array.from({ length: ALLY_COUNT }, emptySlot),
  );
  const [enemies, setEnemies] = useState<DraftSlotState[]>(
    Array.from({ length: ENEMY_COUNT }, emptySlot),
  );
  const [userRank, setUserRank] = useState<Rank>(DEFAULT_RANK);
  const [bans, setBans] = useState<ChampionId[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [poolRecommendations, setPoolRecommendations] = useState<Recommendation[]>([]);
  const [poolUnavailable, setPoolUnavailable] = useState<PoolUnavailableEntry[]>([]);
  const [insufficientData, setInsufficientData] = useState<InsufficientDataEntry[]>([]);
  const [recommendError, setRecommendError] = useState<string | null>(null);
  const [poolDropped, setPoolDropped] = useState<number[]>([]);
  // BL-041b: latest LCU poll state (status bar) and the auto-fill merge
  // state (which fields the client currently owns). Refs mirror the live
  // values so the 2 s poll callback never sees a stale closure.
  const [lcuPollState, setLcuPollState] = useState<LcuPollState | null>(null);
  const [lcuAuto, setLcuAuto] = useState<LcuAutoFillState>(EMPTY_LCU_AUTO_STATE);
  const lcuEnabledRef = useRef(lcuEnabled);
  const draftFieldsRef = useRef({ user, allies, enemies, bans });
  const lcuAutoRef = useRef(lcuAuto);

  useEffect(() => {
    lcuEnabledRef.current = lcuEnabled;
    draftFieldsRef.current = { user, allies, enemies, bans };
    lcuAutoRef.current = lcuAuto;
  });

  const applyLcuAuto = (next: LcuAutoFillState) => {
    lcuAutoRef.current = next;
    setLcuAuto(next);
  };

  /**
   * Single write path for the draft fields (BL-041b): the ref is updated
   * synchronously so the 2 s poll merge always sees the freshest values —
   * including edits whose React render has not committed yet — and the
   * state setters mirror it for rendering. Every mutation site (poll
   * commit, slot edits, entry bar, bans) goes through here.
   */
  const commitDraft = (patch: {
    user?: DraftSlotState;
    allies?: readonly DraftSlotState[];
    enemies?: readonly DraftSlotState[];
    bans?: readonly ChampionId[];
  }) => {
    draftFieldsRef.current = {
      user: patch.user ?? draftFieldsRef.current.user,
      allies: patch.allies !== undefined ? [...patch.allies] : draftFieldsRef.current.allies,
      enemies: patch.enemies !== undefined ? [...patch.enemies] : draftFieldsRef.current.enemies,
      bans: patch.bans !== undefined ? [...patch.bans] : draftFieldsRef.current.bans,
    };
    if (patch.user !== undefined) setUser(patch.user);
    if (patch.allies !== undefined) setAllies([...patch.allies]);
    if (patch.enemies !== undefined) setEnemies([...patch.enemies]);
    if (patch.bans !== undefined) setBans([...patch.bans]);
  };

  // LCU champ-select poller (BL-041b): snapshots merge into the draft via
  // the pure `applyLcuSnapshot` contract — auto values fill empty/auto
  // fields, user edits win per aspect, and every non-snapshot outcome is
  // just a status line. The poller never throws and never overlaps.
  useEffect(() => {
    let tracker = INITIAL_LCU_SESSION_TRACKER;
    const poller = createLcuPoller({
      isEnabled: () => lcuEnabledRef.current,
      onState: (state) => {
        setLcuPollState(state);
        const step = trackLcuSession(tracker, state.kind);
        tracker = step.tracker;
        if (state.kind !== 'snapshot') return;
        // New champ select (B-117): drop the previous lobby's client values
        // first, then merge this snapshot, and commit once.
        const reset = step.sessionStart
          ? startLcuSession(draftFieldsRef.current, lcuAutoRef.current)
          : { fields: draftFieldsRef.current, auto: lcuAutoRef.current, changed: false };
        const result = applyLcuSnapshot(reset.fields, reset.auto, state.draft);
        if (!result.changed && !reset.changed) return;
        applyLcuAuto(result.auto);
        commitDraft(result.fields);
      },
    });
    poller.start();
    return () => poller.stop();
  }, []);

  useEffect(() => {
    if (noEligibleRole) {
      setLoadedPickData(null);
      setMatchupConfig(null);
      setLoadError(null);
      setNoCache(false);
      return;
    }
    let cancelled = false;
    // Fail-safe: never let a previous role/patch report config leak into the
    // next load; the baseline ranking applies until the fresh report resolves.
    setMatchupConfig(null);
    void (async () => {
      try {
        const loaded = await loadPickData(role);
        if (cancelled) return;
        if (loaded === null) {
          setLoadError(null);
          setNoCache(true);
          return;
        }
        setLoadError(null);
        setNoCache(false);
        setLoadedPickData({ role, data: loaded });
        void loadMatchupConfig(role)
          .then((config) => {
            if (!cancelled) setMatchupConfig(config);
          })
          .catch(() => {
            if (!cancelled) setMatchupConfig(null);
          });
        void loadChampionIconVersion(loaded.patch)
          .then((version) => {
            if (!cancelled) setIconVersion(version);
          })
          .catch(() => {});
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [role, dataReadyNonce, noEligibleRole]);

  // B-089: report whether matchup layers are active so the header pill can
  // show "Baseline ranking" only in baseline mode (D-133). null config is
  // the fail-safe baseline state and is reported as disabled.
  useEffect(() => {
    onMatchupEnabledChange?.(matchupConfig !== null);
  }, [matchupConfig, onMatchupEnabledChange]);

  // Champion catalog for the pool editor: role-independent, so it stays
  // usable when no role is eligible or pick data fails to load (BL-050).
  useEffect(() => {
    let cancelled = false;
    void loadChampionCatalog()
      .then((loaded) => {
        if (cancelled || loaded === null) return;
        setCatalog(loaded);
        void loadChampionIconVersion(loaded.patch)
          .then((version) => {
            if (!cancelled) setIconVersion(version);
          })
          .catch(() => {});
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dataReadyNonce]);

  // The pool loads independently of aggregates so the editor (and its JSON
  // backup) stays usable when pick data is missing or fails to load.
  useEffect(() => {
    let cancelled = false;
    void loadPool()
      .then(({ pool }) => {
        if (cancelled) return;
        // Keep the same object when the content is unchanged so reloads
        // do not churn the pool editor or the lists.
        setPoolConfig((current) =>
          serializePoolConfig(current) === serializePoolConfig(pool) ? current : pool,
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dataReadyNonce]);

  // The catalog is the dedicated lightweight loader: prefer it so a stale
  // pickData from a previous patch cannot mask a newer champions.json.
  const champions: Champion[] = useMemo(
    () => catalog?.champions ?? pickData?.champions ?? [],
    [pickData, catalog],
  );
  // BL-051: per-bucket baseline index for the champion-average badge row;
  // rebuilt when the rank selector changes the bucket.
  const rankBucket = rankToBucket(userRank);
  const baselineIndex = useMemo(
    () => (pickData === null ? undefined : indexBaselines(pickData.data.baselines, rankBucket)),
    [pickData, rankBucket],
  );
  const poolIds = useMemo(
    () => (poolConfig.pools[role] ?? []).map((entry) => entry.championId),
    [poolConfig, role],
  );
  // Enemy indexes whose role is still client-supplied get the "auto" role
  // label instead of "manual"; a user role edit clears the flag (D-146).
  const autoEnemyRoleIndexes = useMemo(() => {
    const indexes = new Set<number>();
    for (let index = 0; index < ENEMY_COUNT; index += 1) {
      if (lcuSlotAutoFlags(lcuAuto, lcuSlotKey('enemy', index)).role) indexes.add(index);
    }
    return indexes;
  }, [lcuAuto]);
  const enemyViews = useMemo(
    () =>
      pickData === null
        ? []
        : enemyRoleViews(enemies, pickData.data.roleProb, autoEnemyRoleIndexes),
    [enemies, pickData, autoEnemyRoleIndexes],
  );
  const autoBanIds = useMemo(() => new Set<ChampionId>(lcuAuto.autoBans), [lcuAuto.autoBans]);
  const lcuStatus =
    lcuPollState === null ? null : describeLcuStatus(lcuPollState, lcuAuto.confirmed);
  const lcuDetectedRole = lcuPollState?.kind === 'snapshot' ? lcuPollState.draft.userRole : null;

  const draftInput: DraftInput = useMemo(
    () => ({
      userRank,
      userRole: role,
      allies: allies.filter(isFilled).map((slot) => ({
        championId: slot.championId,
        role: slot.role,
      })),
      enemies: enemies.filter(isFilled).map((slot) => ({
        championId: slot.championId,
        role: slot.role,
      })),
      // No manual toggle: the engine applies blind safety whenever a lane-group
      // enemy role is unknown (SPECS §5); a forced flag cannot change output.
      blindPick: false,
      pool: poolIds,
      bans,
    }),
    [userRank, role, allies, enemies, poolIds, bans],
  );

  // BL-058: the pick screen stays mounted while hidden, so it pushes the
  // draft context up on every change — including the empty report after a
  // new-game remount, which clears the setup screen's prefill.
  const userChampionId = user.championId;
  useEffect(() => {
    onDraftHandoffChange?.({ championId: userChampionId, draft: draftInput });
  }, [draftInput, userChampionId, onDraftHandoffChange]);

  useEffect(() => {
    if (pickData === null) {
      // No stale lists from another role's data on the first render after
      // the new data arrives (B-113).
      setRecommendations([]);
      setPoolRecommendations([]);
      setPoolUnavailable([]);
      setInsufficientData([]);
      setRecommendError(null);
      return;
    }
    try {
      // D-133: the matchup layers run only when the archived backtest
      // report validates them for this role on the loaded patch; anything
      // else keeps the champion-baseline ranking (fail-safe).
      const result = recommend(draftInput, pickData.data, {
        ...DEFAULT_CONFIG,
        matchupEnabled: matchupConfig?.enabled ?? false,
        matchupShrinkK: matchupConfig?.shrinkK ?? 0,
      });
      setRecommendations(result.recommendations);
      setPoolRecommendations(result.poolRecommendations ?? []);
      setPoolUnavailable(result.poolUnavailable ?? []);
      setInsufficientData(result.insufficientData);
      setRecommendError(null);
    } catch (err) {
      setRecommendations([]);
      setPoolRecommendations([]);
      setPoolUnavailable([]);
      setInsufficientData([]);
      setRecommendError(err instanceof Error ? err.message : String(err));
    }
  }, [draftInput, pickData, matchupConfig]);

  /** Any user edit on a slot aspect clears its auto flag — manual wins (D-146). */
  const markSlotManual = (key: string, aspect?: DraftSlotEditAspect) =>
    applyLcuAuto(markLcuSlotManual(lcuAutoRef.current, key, aspect));

  const usedChampionIds = useMemo(
    () => new Set([user, ...allies, ...enemies].filter(isFilled).map((slot) => slot.championId)),
    [user, allies, enemies],
  );

  // Banned champions are unavailable everywhere: slot pickers and the entry
  // bar search share this set (SPECS §2: banned ids leave the candidate set).
  const blockedChampionIds = useMemo(
    () => new Set<ChampionId>([...usedChampionIds, ...bans]),
    [usedChampionIds, bans],
  );

  // Entry-bar state (BL-022): filled pick targets in PICK_TARGETS order
  // (0 = you, 1-4 = allies, 5-9 = enemies) drive the auto-advance.
  const filledTargetIndexes = useMemo(() => {
    const filled = new Set<number>();
    if (user.championId !== null) filled.add(0);
    allies.forEach((slot, index) => {
      if (slot.championId !== null) filled.add(1 + index);
    });
    enemies.forEach((slot, index) => {
      if (slot.championId !== null) filled.add(5 + index);
    });
    return filled;
  }, [user, allies, enemies]);

  const slotAtTarget = (targetIndex: number): DraftSlotState | undefined => {
    const target = PICK_TARGETS[targetIndex];
    if (target === undefined) return undefined;
    if (target.kind === 'user') return user;
    if (target.kind === 'ally') return allies[target.index];
    return enemies[target.index];
  };

  const applyEntryPick = (targetIndex: number, championId: ChampionId) => {
    const target = PICK_TARGETS[targetIndex];
    if (target === undefined) return;
    // Read the authoritative ref, not render state: rapid successive picks
    // (and a poll commit in between) must not lose earlier edits (BL-041b).
    const fields = draftFieldsRef.current;
    const assign = (slot: DraftSlotState): DraftSlotState => ({
      ...slot,
      championId,
      role: slot.championId === championId ? slot.role : undefined,
    });
    if (target.kind === 'user') {
      commitDraft({ user: assign(fields.user) });
    } else if (target.kind === 'ally') {
      commitDraft({
        allies: fields.allies.map((s, i) => (i === target.index ? assign(s) : s)),
      });
    } else {
      commitDraft({
        enemies: fields.enemies.map((s, i) => (i === target.index ? assign(s) : s)),
      });
    }
    markSlotManual(
      target.kind === 'user' ? lcuSlotKey('user') : lcuSlotKey(target.kind, target.index),
      'champion',
    );
    const filledAfter = new Set(filledTargetIndexes);
    filledAfter.add(targetIndex);
    setActiveIndex(nextEmptyTarget(filledAfter, targetIndex));
  };

  const applyEntryRole = (targetIndex: number, role: Role | undefined) => {
    const target = PICK_TARGETS[targetIndex];
    const fields = draftFieldsRef.current;
    if (target?.kind === 'ally') {
      commitDraft({
        allies: fields.allies.map((s, i) => (i === target.index ? { ...s, role } : s)),
      });
      markSlotManual(lcuSlotKey('ally', target.index), 'role');
    } else if (target?.kind === 'enemy') {
      commitDraft({
        enemies: fields.enemies.map((s, i) => (i === target.index ? { ...s, role } : s)),
      });
      markSlotManual(lcuSlotKey('enemy', target.index), 'role');
    }
  };

  const activeTarget = isPickTargetIndex(activeIndex) ? PICK_TARGETS[activeIndex] : undefined;
  const activeSlot = activeTarget === undefined ? undefined : slotAtTarget(activeIndex);
  const activeSlotFilled = activeSlot?.championId != null;
  const roleEditable =
    activeTarget !== undefined && activeTarget.kind !== 'user' && activeSlotFilled;

  const nameById = useMemo(
    () => new Map(champions.map((champion) => [champion.id, champion.name])),
    [champions],
  );
  const championNameOf = (id: ChampionId | null): string | null =>
    id === null ? null : (nameById.get(id) ?? strings.championFallback(id));
  const entryTargets: EntryTargetInfo[] = PICK_TARGETS.map((target, index) => {
    const slot = slotAtTarget(index);
    const label =
      target.kind === 'user'
        ? strings.userSlot
        : target.kind === 'ally'
          ? strings.allySlot(target.index + 1)
          : strings.enemySlot(target.index + 1);
    return {
      key: target.kind === 'user' ? 'user' : `${target.kind}-${target.index}`,
      label,
      championName: championNameOf(slot?.championId ?? null),
    };
  });

  /** Persists the editor's working copy; resolves to the dropped champion ids. */
  const persistPool = async (next: PoolConfig): Promise<number[]> => {
    // Without a champion catalog every id would look unknown: never drop then.
    if (champions.length === 0) {
      await savePool(next);
      setPoolConfig(next);
      onPoolChanged?.();
      return [];
    }
    const knownIds = new Set(champions.map((champion) => champion.id));
    const { pool: filtered, dropped } = dropUnknownChampions(next, knownIds);
    await savePool(filtered);
    setPoolConfig(filtered);
    onPoolChanged?.();
    return dropped;
  };

  // B-146: the only PoolEditor; PickScreenFrame keeps its tree position the
  // same in every branch so a load finishing never discards unsaved edits.
  const poolEditor = (
    <PoolEditor
      open={poolEditorOpen}
      onClose={() => setPoolEditorOpen(false)}
      pool={poolConfig}
      champions={champions}
      iconVersion={iconVersion}
      repoFolder={repoFolder}
      onSave={async (next) => {
        setPoolDropped(await persistPool(next));
      }}
      onPoolChanged={onPoolChanged}
    />
  );

  const loadView = pickLoadView({
    noEligibleRole,
    loadError,
    noCache,
    hasData: pickData !== null,
    dataReadyNonce,
  });

  if (loadView !== 'ready' || pickData === null) {
    return (
      <PickScreenFrame
        ready={false}
        editor={poolEditor}
        notice={
          poolDropped.length > 0 && (
            <p
              role="status"
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-900/30 dark:text-amber-200"
            >
              {strings.poolDroppedNotice}{' '}
              {poolDropped.map((id) => championName(champions, id)).join(', ')}
            </p>
          )
        }
        body={
          <>
            {loadView === 'noEligibleRole' ? (
              <p role="status" className="text-slate-600 dark:text-slate-300">
                {strings.noEligibleRole}
              </p>
            ) : loadView === 'error' && loadError !== null ? (
              <p className="text-red-600 dark:text-red-400">{strings.loadFailed(loadError)}</p>
            ) : loadView === 'downloading' || loadView === 'noData' ? (
              <p role="status" className="text-slate-600 dark:text-slate-300">
                {loadView === 'downloading' ? strings.dataDownloading : strings.pickNoData}
              </p>
            ) : (
              <p className="text-slate-500 dark:text-slate-400">{strings.loading}</p>
            )}
            <button
              type="button"
              onClick={() => setPoolEditorOpen(true)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {strings.editPool}
            </button>
          </>
        }
      />
    );
  }

  return (
    <PickScreenFrame
      ready
      editor={poolEditor}
      body={
        <>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              {strings.rankLabel}
              <select
                value={userRank}
                onChange={(event) => setUserRank(event.target.value as Rank)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
              >
                {rankSchema.options.map((rank) => (
                  <option key={rank} value={rank}>
                    {rank}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setPoolEditorOpen(true)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {strings.editPool}
            </button>
          </div>

          {pickData.minimal && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{strings.pickMinimalNote}</p>
          )}

          {recommendError !== null && (
            <p className="text-sm text-red-600 dark:text-red-400">
              {strings.loadFailed(recommendError)}
            </p>
          )}

          <DraftEntryBar
            champions={champions}
            iconVersion={iconVersion}
            targets={entryTargets}
            activeIndex={activeIndex}
            onActiveIndex={setActiveIndex}
            bans={bans}
            excludedIds={blockedChampionIds}
            activeRole={roleEditable ? activeSlot?.role : undefined}
            roleEditable={roleEditable}
            onPick={applyEntryPick}
            onSetRole={applyEntryRole}
            onAddBan={(championId) => {
              const next = addBan(draftFieldsRef.current.bans, championId, usedChampionIds);
              if (next !== null) commitDraft({ bans: next });
            }}
            onRemoveBan={(championId) => {
              commitDraft({ bans: removeBan(draftFieldsRef.current.bans, championId) });
              applyLcuAuto(markLcuBanRemoved(lcuAutoRef.current, championId));
            }}
            autoBanIds={autoBanIds}
          />

          <LcuStatusBar
            status={lcuStatus}
            detectedRole={lcuDetectedRole}
            currentRole={role}
            onUseRole={onRoleChange}
            roleSelectable={
              lcuDetectedRole === null || roleAvailability(enabledRoles)[lcuDetectedRole].enabled
            }
            autoActive={hasLcuAutoFields(lcuAuto)}
            confirmed={lcuAuto.confirmed}
            onConfirm={() => applyLcuAuto(confirmLcuAutoFill())}
            onResume={() => applyLcuAuto(resumeLcuAutoFill(lcuAutoRef.current))}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {strings.yourTeam}
              </h2>
              <div className="grid grid-cols-2 gap-4">
                <DraftSlot
                  label={strings.userSlot}
                  slot={user}
                  onChange={(next, aspect) => {
                    commitDraft({ user: next });
                    markSlotManual(lcuSlotKey('user'), aspect);
                  }}
                  champions={championsForSlot(champions, blockedChampionIds, user.championId)}
                  showRole={false}
                  autoFields={lcuSlotAutoFlags(lcuAuto, lcuSlotKey('user'))}
                  iconVersion={iconVersion}
                />
                {allies.map((slot, index) => (
                  <DraftSlot
                    key={`ally-${index}`}
                    label={strings.allySlot(index + 1)}
                    slot={slot}
                    onChange={(next, aspect) => {
                      commitDraft({
                        allies: draftFieldsRef.current.allies.map((s, i) =>
                          i === index ? next : s,
                        ),
                      });
                      markSlotManual(lcuSlotKey('ally', index), aspect);
                    }}
                    champions={championsForSlot(champions, blockedChampionIds, slot.championId)}
                    autoFields={lcuSlotAutoFlags(lcuAuto, lcuSlotKey('ally', index))}
                    iconVersion={iconVersion}
                  />
                ))}
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {strings.enemyTeam}
              </h2>
              <div className="grid grid-cols-2 gap-4">
                {enemies.map((slot, index) => (
                  <DraftSlot
                    key={`enemy-${index}`}
                    label={strings.enemySlot(index + 1)}
                    slot={slot}
                    onChange={(next, aspect) => {
                      commitDraft({
                        enemies: draftFieldsRef.current.enemies.map((s, i) =>
                          i === index ? next : s,
                        ),
                      });
                      markSlotManual(lcuSlotKey('enemy', index), aspect);
                    }}
                    champions={championsForSlot(champions, blockedChampionIds, slot.championId)}
                    roleView={enemyViews[index] ?? null}
                    autoFields={lcuSlotAutoFlags(lcuAuto, lcuSlotKey('enemy', index))}
                    iconVersion={iconVersion}
                  />
                ))}
              </div>
            </section>
          </div>

          <PickRecommendations
            role={role}
            poolIds={poolIds}
            champions={champions}
            iconVersion={iconVersion}
            profileLoad={profileLoad}
            baselineIndex={baselineIndex}
            rankBucket={rankBucket}
            pickRate={pickData.data.pickRate}
            pickRateSamples={pickData.pickRateSamples}
            userChampionId={user.championId}
            recommendations={recommendations}
            poolRecommendations={poolRecommendations}
            poolUnavailable={poolUnavailable}
            insufficientData={insufficientData}
            resetKey={draftInput}
            poolDropped={poolDropped}
            onEditorOpenChange={setPoolEditorOpen}
          />
        </>
      }
    />
  );
}
