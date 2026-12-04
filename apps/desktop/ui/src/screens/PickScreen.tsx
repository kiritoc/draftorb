/**
 * Pick screen (BL-009/BL-024): draft slots for the user's pick,
 * four allies and five enemies, and a rank selector.
 * The engine's `recommend` output renders as "From your pool" above
 * "Best overall" (D-024 invariants, 5-per-page "Show more").
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { indexBaselines, rankToBucket } from '@draftorb/engine';
import {
  type ChampionId,
  type DraftInput,
  type PoolConfig,
  type Rank,
  rankSchema,
  type Role,
} from '@draftorb/shared';
import type { ProfileLoad } from '../profile/profile-export';
import type { DraftHandoff } from '../draft-handoff';
import { emptyPool, loadPool, savePool } from '../pool/pool-store';
import { dropUnknownChampions, serializePoolConfig } from '../pool/pool-model';
import { loadMatchupConfig, type MatchupConfig } from '../data/backtest-report';
import { championName } from '../champion-name';
import { championsForSlot } from '../pick/champion-availability';
import { enemyRoleViews } from '../pick/enemy-roles';
import {
  addBan,
  BAN_TARGET,
  isPickTargetIndex,
  nextEmptyTarget,
  PICK_TARGET_COUNT,
  PICK_TARGETS,
  pickPatch,
  removeBan,
  rolePatch,
} from '../pick/draft-entry';
import {
  clampUserPosition,
  DEFAULT_USER_POSITION,
  draftOrderToTargetIndex,
  findNextEmptySlot,
  generateDraftOrder,
  getSlotKey,
  targetIndexToDraftOrderSlot,
  type DraftOrderConfig,
  type DraftOrderSlot,
  type UserPosition,
} from '../pick/draft-order';
import { deriveLiveDraft, liveDraftKey, liveDraftToTargets } from '../pick/live-draft';
import { runRecommend } from '../pick/run-recommend';
import { usePickData } from '../pick/use-pick-data';
import { DraftSlot, type DraftSlotEditAspect, type DraftSlotState } from '../components/DraftSlot';
import { DraftEntryBar, type EntryTargetInfo } from '../components/DraftEntryBar';
import { SlotBanner, targetLabel, type SlotBannerRole } from '../components/SlotBanner';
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
  // Role-tagged pick data and the champion catalog (B-113, refactor R4):
  // after a role switch the previous role's tables read as "loading".
  const {
    pickData,
    champions,
    iconVersion,
    status: pickDataStatus,
    error: pickDataError,
  } = usePickData(noEligibleRole ? null : role, dataReadyNonce);
  // D-133: matchup layers run only when the archived backtest report
  // validates them for this role on the loaded patch; null keeps the
  // champion-baseline ranking (fail-safe).
  const [matchupConfig, setMatchupConfig] = useState<MatchupConfig | null>(null);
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
  // BL-066: the first slot of the default order (player team first, position 5).
  const [activeIndex, setActiveIndex] = useState(() =>
    draftOrderToTargetIndex(
      generateDraftOrder({
        playerTeamFirst: true,
        userPosition: DEFAULT_USER_POSITION,
      })[0] as DraftOrderSlot,
      DEFAULT_USER_POSITION,
    ),
  );
  const [manualPlayerTeamFirst, setManualPlayerTeamFirst] = useState(true);
  const [manualUserPosition, setManualUserPosition] = useState<UserPosition>(DEFAULT_USER_POSITION);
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

  // D-133 fail-safe: every new dataset (role change or reload) starts from
  // the baseline ranking until the backtest report for it resolves.
  useEffect(() => {
    setMatchupConfig(null);
    if (pickData === null) return;
    let cancelled = false;
    void loadMatchupConfig(role)
      .then((config) => {
        if (!cancelled) setMatchupConfig(config);
      })
      .catch(() => {
        if (!cancelled) setMatchupConfig(null);
      });
    return () => {
      cancelled = true;
    };
  }, [pickData, role]);

  // B-089: report whether matchup layers are active so the header pill can
  // show "Baseline ranking" only in baseline mode (D-133). null config is
  // the fail-safe baseline state and is reported as disabled.
  useEffect(() => {
    onMatchupEnabledChange?.(matchupConfig !== null);
  }, [matchupConfig, onMatchupEnabledChange]);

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

  // BL-066: live values win; the controls lock exactly when the live value
  // is known. The current snapshot cannot report either value (no cell
  // ids), so today both stay manual — see pick/live-draft.ts.
  const live = useMemo(() => deriveLiveDraft(lcuPollState), [lcuPollState]);
  const liveKey = liveDraftKey(live);
  const playerTeamFirst = live?.playerTeamFirst ?? manualPlayerTeamFirst;
  const userPosition = live?.userPosition ?? manualUserPosition;
  const playerTeamFirstLocked = live?.playerTeamFirst != null;
  const userPositionLocked = live?.userPosition != null;
  const draftConfig = useMemo<DraftOrderConfig>(
    () => ({ playerTeamFirst, userPosition }),
    [playerTeamFirst, userPosition],
  );
  const draftOrder = useMemo(() => generateDraftOrder(draftConfig), [draftConfig]);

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

  // Derived in the same render as draftInput/poolIds (refactor R4): no
  // committed render pairs a new reset key with stale lists.
  const {
    recommendations,
    poolRecommendations,
    poolUnavailable,
    insufficientData,
    error: recommendError,
  } = useMemo(
    () => runRecommend(draftInput, pickData?.data ?? null, matchupConfig),
    [draftInput, pickData, matchupConfig],
  );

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

  /** Champion in the pick target `targetIndex`, read from the authoritative ref (never render state). */
  const championAtTargetFromRef = (targetIndex: number): ChampionId | null => {
    const target = PICK_TARGETS[targetIndex];
    if (target === undefined) return null;
    const fields = draftFieldsRef.current;
    if (target.kind === 'user') return fields.user.championId;
    return (
      (target.kind === 'ally' ? fields.allies : fields.enemies)[target.index]?.championId ?? null
    );
  };

  /** Draft-order keys of the filled slots for `config`; `draftFieldsRef` is updated synchronously by `commitDraft`. */
  const getFilledSlotKeys = (config: DraftOrderConfig): Set<string> => {
    const keys = new Set<string>();
    for (let index = 0; index < PICK_TARGET_COUNT; index += 1) {
      if (championAtTargetFromRef(index) !== null) {
        keys.add(getSlotKey(targetIndexToDraftOrderSlot(index, config.userPosition)));
      }
    }
    return keys;
  };

  /** Target index of the first empty slot of `config`'s order (scan from the start), or null when full. */
  const firstEmptyTarget = (config: DraftOrderConfig): number | null => {
    const order = generateDraftOrder(config);
    const next = findNextEmptySlot(order, getFilledSlotKeys(config), -1);
    const slot = next === -1 ? undefined : order[next];
    return slot === undefined ? null : draftOrderToTargetIndex(slot, config.userPosition);
  };

  const onPlayerTeamFirstChange = (value: boolean) => {
    setManualPlayerTeamFirst(value);
    const first = generateDraftOrder({ playerTeamFirst: value, userPosition })[0];
    if (first !== undefined) setActiveIndex(draftOrderToTargetIndex(first, userPosition));
  };

  const onUserPositionChange = (value: UserPosition) => {
    const position = clampUserPosition(value);
    setManualUserPosition(position);
    const target = firstEmptyTarget({ playerTeamFirst, userPosition: position });
    if (target !== null) setActiveIndex(target);
  };

  // Live sync follow-up: the poll callback already merges the snapshot into
  // the draft (`applyLcuSnapshot`, the single sync path). Here the active
  // slot only moves to the next empty slot when the live draft CHANGED
  // (keyed on its content, not on the 2 s poll object), so a manual slot
  // selection is not overridden by every poll.
  useEffect(() => {
    if (liveKey === '') return;
    const target = firstEmptyTarget({ playerTeamFirst, userPosition });
    if (target !== null) setActiveIndex(target);
    // Reads refs and render values on purpose: re-runs only when the live draft content changes.
  }, [liveKey]);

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
    // Everything below reads the authoritative ref, not render state: rapid
    // successive picks (and a poll commit in between) must not lose earlier
    // edits (BL-041b). First-pick detection happens BEFORE the mutation.
    const isFirstPick = getFilledSlotKeys({ playerTeamFirst, userPosition }).size === 0;
    const clicked = targetIndexToDraftOrderSlot(targetIndex, userPosition);
    // Only a first pick on a team's first slot says who started the draft; a
    // first pick elsewhere says nothing and must not overwrite a manual choice.
    const inferredTeamFirst =
      !playerTeamFirstLocked && isFirstPick && clicked.teamIndex === 0
        ? clicked.team === 'ally'
        : null;
    if (inferredTeamFirst !== null) setManualPlayerTeamFirst(inferredTeamFirst);
    const currentPlayerTeamFirst = inferredTeamFirst ?? playerTeamFirst;

    commitDraft(pickPatch(draftFieldsRef.current, targetIndex, championId));
    markSlotManual(
      target.kind === 'user' ? lcuSlotKey('user') : lcuSlotKey(target.kind, target.index),
      'champion',
    );

    const order = generateDraftOrder({ playerTeamFirst: currentPlayerTeamFirst, userPosition });
    const filledKeys = getFilledSlotKeys({ playerTeamFirst: currentPlayerTeamFirst, userPosition });
    filledKeys.add(getSlotKey(clicked));
    const clickedKey = getSlotKey(clicked);
    const currentOrderIndex = order.findIndex((slot) => getSlotKey(slot) === clickedKey);
    const next = findNextEmptySlot(order, filledKeys, currentOrderIndex);
    const nextSlot = next === -1 ? undefined : order[next];
    if (currentOrderIndex !== -1 && nextSlot !== undefined) {
      setActiveIndex(draftOrderToTargetIndex(nextSlot, userPosition));
      return;
    }
    const filledTargets = new Set<number>();
    for (let index = 0; index < PICK_TARGET_COUNT; index += 1) {
      if (championAtTargetFromRef(index) !== null) filledTargets.add(index);
    }
    setActiveIndex(nextEmptyTarget(filledTargets, targetIndex));
  };

  const removeBanAndMark = (championId: ChampionId) => {
    commitDraft({ bans: removeBan(draftFieldsRef.current.bans, championId) });
    applyLcuAuto(markLcuBanRemoved(lcuAutoRef.current, championId));
  };

  const applyEntryRole = (targetIndex: number, role: Role | undefined) => {
    const target = PICK_TARGETS[targetIndex];
    if (target === undefined || target.kind === 'user') return;
    commitDraft(rolePatch(draftFieldsRef.current, targetIndex, role));
    markSlotManual(lcuSlotKey(target.kind, target.index), 'role');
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
    const label = targetLabel(index, userPosition);
    return {
      key: target.kind === 'user' ? 'user' : `${target.kind}-${target.index}`,
      label,
      championName: championNameOf(slot?.championId ?? null),
    };
  });

  // Display-only (BL-066): neither value is ever written into the draft state
  // — recommendations depend on the draft, so a stored suggestion would loop.
  const topRecommendation = recommendations[0];
  const userSuggestion =
    user.championId === null && topRecommendation !== undefined
      ? {
          championId: topRecommendation.championId,
          name: championNameOf(topRecommendation.championId) ?? '',
        }
      : undefined;

  const liveTargets = live === null ? null : liveDraftToTargets(live);
  // Allies: a role from the client or the user is stated, so it reads as
  // confirmed. Enemies: only the engine's guess, never confirmed.
  const slotRoles: (SlotBannerRole | null)[] = PICK_TARGETS.map((target, index) => {
    if (target.kind === 'user') return null;
    if (target.kind === 'ally') {
      const liveRole = liveTargets?.roleByTarget[index] ?? null;
      const role = liveRole ?? allies[target.index]?.role ?? null;
      return role === null ? null : { role, confirmed: true };
    }
    const guess = enemyViews[target.index]?.role ?? null;
    return guess === null ? null : { role: guess, confirmed: false };
  });

  /** Editor shown in the avatar popover; always built for the CURRENT active slot. */
  const renderSlotEditor = (targetIndex: number) => {
    const target = PICK_TARGETS[targetIndex];
    const slot = slotAtTarget(targetIndex);
    if (target === undefined || slot === undefined) return null;
    const key = target.kind === 'user' ? lcuSlotKey('user') : lcuSlotKey(target.kind, target.index);
    const label = targetLabel(targetIndex, userPosition);
    return (
      <DraftSlot
        label={label}
        slot={slot}
        onChange={(next, aspect) => {
          if (target.kind === 'user') commitDraft({ user: next });
          else if (target.kind === 'ally') {
            commitDraft({
              allies: draftFieldsRef.current.allies.map((s, i) => (i === target.index ? next : s)),
            });
          } else {
            commitDraft({
              enemies: draftFieldsRef.current.enemies.map((s, i) =>
                i === target.index ? next : s,
              ),
            });
          }
          markSlotManual(key, aspect);
        }}
        champions={championsForSlot(champions, blockedChampionIds, slot.championId)}
        showRole={target.kind !== 'user'}
        roleView={target.kind === 'enemy' ? (enemyViews[target.index] ?? null) : undefined}
        autoFields={lcuSlotAutoFlags(lcuAuto, key)}
        iconVersion={iconVersion}
      />
    );
  };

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

  const loadError = pickDataStatus === 'error' ? pickDataError : null;
  const loadView = pickLoadView({
    noEligibleRole,
    loadError,
    noCache: pickDataStatus === 'noCache',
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
          {pickData.minimal && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{strings.pickMinimalNote}</p>
          )}

          {recommendError !== null && (
            <p className="text-sm text-red-600 dark:text-red-400">
              {strings.loadFailed(recommendError)}
            </p>
          )}

          <SlotBanner
            championIds={PICK_TARGETS.map((_, index) => slotAtTarget(index)?.championId ?? null)}
            slotRoles={slotRoles}
            champions={champions}
            iconVersion={iconVersion}
            activeIndex={activeIndex}
            onActiveIndex={setActiveIndex}
            renderEditor={renderSlotEditor}
            bans={bans}
            autoBanIds={autoBanIds}
            onRemoveBan={removeBanAndMark}
            onBansClick={() => setActiveIndex(BAN_TARGET)}
            rankSelector={
              <select
                aria-label={strings.rankLabel}
                value={userRank}
                onChange={(event) => setUserRank(event.target.value as Rank)}
                className="rounded-lg bg-slate-100 px-3.5 py-2 text-sm uppercase text-slate-800 dark:bg-slate-700 dark:text-slate-100"
              >
                {rankSchema.options.map((rank) => (
                  <option key={rank} value={rank}>
                    {strings.rankNames[rank]}
                  </option>
                ))}
              </select>
            }
            poolEditorButton={
              <button
                type="button"
                onClick={() => setPoolEditorOpen(true)}
                className="rounded-lg bg-slate-100 px-3.5 py-2 text-sm text-slate-800 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
              >
                {strings.editPool}
              </button>
            }
            playerTeamFirst={playerTeamFirst}
            playerTeamFirstLocked={playerTeamFirstLocked}
            onPlayerTeamFirstChange={onPlayerTeamFirstChange}
            userPosition={userPosition}
            userPositionLocked={userPositionLocked}
            onUserPositionChange={onUserPositionChange}
            draftOrder={draftConfig}
            userSuggestion={userSuggestion}
          />

          <DraftEntryBar
            compact
            champions={champions}
            iconVersion={iconVersion}
            targets={entryTargets}
            activeIndex={activeIndex}
            onActiveIndex={setActiveIndex}
            onDigitKey={(orderIndex) => {
              const slot = draftOrder[orderIndex];
              if (slot !== undefined) setActiveIndex(draftOrderToTargetIndex(slot, userPosition));
            }}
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
            onRemoveBan={removeBanAndMark}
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
            userSuggestionId={userSuggestion?.championId}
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
