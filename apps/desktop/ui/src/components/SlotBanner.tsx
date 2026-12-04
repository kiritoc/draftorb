/**
 * Pick-screen banner (BL-066): row 1 holds the draft-order toggle, the
 * bans and the rank/pool controls; row 2 holds the ten pick slots as
 * avatars (You, four allies, five enemies) with pick-number badges. A
 * click on an avatar selects the slot and opens a popover with its editor.
 *
 * The component is a view: draft state, order and roles come in as props.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Champion, ChampionId, Role } from '@draftorb/shared';
import { championIconUrl } from '../data/champion-icons';
import { BAN_LIMIT, BAN_TARGET, isPickTargetIndex } from '../pick/draft-entry';
import {
  clampUserPosition,
  DEFAULT_USER_POSITION,
  generateDraftOrder,
  getDraftPosition,
  targetIndexToDraftOrderSlot,
  type DraftOrderConfig,
  type UserPosition,
} from '../pick/draft-order';
import { strings } from '../strings';
import { ChampionPortrait } from './ChampionPortrait';

/** Role line under an avatar: confirmed by the client/user, or a guess. */
export interface SlotBannerRole {
  readonly role: Role;
  readonly confirmed: boolean;
}

/** The champion shown (display only, never written to the draft) in the You block. */
export interface UserSuggestion {
  readonly championId: ChampionId;
  readonly name: string;
}

export interface SlotBannerProps {
  /** Champion id per `PICK_TARGETS` index (0 = you, 1-4 allies, 5-9 enemies). */
  championIds: readonly (ChampionId | null)[];
  /** Role line per `PICK_TARGETS` index; null/absent shows nothing. */
  slotRoles?: readonly (SlotBannerRole | null)[];
  champions: readonly Champion[];
  iconVersion?: string | null;
  activeIndex: number;
  onActiveIndex: (index: number) => void;
  /** Editor for the slot at `targetIndex`, rendered inside the avatar popover. */
  renderEditor: (targetIndex: number) => ReactNode;
  bans: readonly ChampionId[];
  /** Ban ids supplied by the LCU auto-fill; they get a tinted ring. */
  autoBanIds?: ReadonlySet<ChampionId>;
  onRemoveBan: (championId: ChampionId) => void;
  /** Selects the ban target; the banner then focuses the search input. */
  onBansClick: () => void;
  rankSelector?: ReactNode;
  poolEditorButton?: ReactNode;
  playerTeamFirst?: boolean;
  playerTeamFirstLocked?: boolean;
  onPlayerTeamFirstChange?: (value: boolean) => void;
  userPosition?: UserPosition;
  userPositionLocked?: boolean;
  onUserPositionChange?: (position: UserPosition) => void;
  draftOrder?: DraftOrderConfig;
  userSuggestion?: UserSuggestion;
}

/** Popover width in px (`w-72`). */
const POPOVER_WIDTH = 288;
const POPOVER_MARGIN = 16;
const POPOVER_CLASS =
  'fixed z-50 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-300 bg-white p-3 shadow-xl dark:border-slate-600 dark:bg-slate-800 max-[600px]:inset-x-3 max-[600px]:bottom-3 max-[600px]:w-auto max-[600px]:max-w-none';

/** Left edge of the popover: centred under the avatar, kept inside the viewport. */
export function popoverLeft(rectLeft: number, rectWidth: number, viewportWidth: number): number {
  const centred = rectLeft + rectWidth / 2 - POPOVER_WIDTH / 2;
  return Math.max(
    POPOVER_MARGIN,
    Math.min(centred, viewportWidth - POPOVER_WIDTH - POPOVER_MARGIN),
  );
}

/** Slot label by TEAM position: with the user at position 3 the allies read Ally 1, 2, 4, 5. */
export function targetLabel(targetIndex: number, userPosition: UserPosition): string {
  if (!isPickTargetIndex(targetIndex)) return '';
  const slot = targetIndexToDraftOrderSlot(targetIndex, userPosition);
  if (slot.isUser) return strings.userSlot;
  return slot.team === 'ally'
    ? strings.allySlot(slot.teamIndex + 1)
    : strings.enemySlot(slot.teamIndex + 1);
}

function roleLine(entry: SlotBannerRole | null | undefined): string {
  if (entry == null) return '';
  const name = strings.roleShortNames[entry.role];
  return entry.confirmed ? name : strings.likelyRole(name);
}

interface SlotEditorProps {
  /** Current active slot: the editor always follows it, never a captured index. */
  activeIndex: number;
  renderEditor: (targetIndex: number) => ReactNode;
  label: string;
  onClose: () => void;
}

function SlotEditor({ activeIndex, renderEditor, label, onClose }: SlotEditorProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {strings.slotEditorLabel(label)}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded px-1.5 text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
        >
          {strings.close}
        </button>
      </div>
      {renderEditor(activeIndex)}
    </div>
  );
}

/** Number input of the Position pill: free typing, clamped commit on change/blur. */
function PositionPill({
  position,
  locked,
  onChange,
}: {
  position: UserPosition;
  locked: boolean;
  onChange: (position: UserPosition) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
      {strings.positionLabel}
      <input
        type="number"
        min={1}
        max={5}
        step={1}
        aria-label={strings.positionInputLabel}
        value={text ?? String(position)}
        disabled={locked}
        onChange={(event) => {
          const value = event.target.value;
          setText(value);
          if (value !== '' && Number.isFinite(Number(value)))
            onChange(clampUserPosition(Number(value)));
        }}
        onBlur={() => setText(null)}
        className="w-[34px] rounded-md border border-slate-400 bg-white px-0.5 py-px text-center text-slate-900 disabled:opacity-60 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100"
      />
      {strings.positionOutOf(5)}
      {locked && <span className="text-indigo-400">{strings.positionAuto}</span>}
    </label>
  );
}

export function SlotBanner({
  championIds,
  slotRoles,
  champions,
  iconVersion = null,
  activeIndex,
  onActiveIndex,
  renderEditor,
  bans,
  autoBanIds,
  onRemoveBan,
  onBansClick,
  rankSelector,
  poolEditorButton,
  playerTeamFirst,
  playerTeamFirstLocked = false,
  onPlayerTeamFirstChange,
  userPosition: userPositionProp,
  userPositionLocked = false,
  onUserPositionChange,
  draftOrder,
  userSuggestion,
}: SlotBannerProps) {
  const userPosition = draftOrder?.userPosition ?? userPositionProp ?? DEFAULT_USER_POSITION;
  const order = useMemo(
    () => (draftOrder === undefined ? null : generateDraftOrder(draftOrder)),
    [draftOrder],
  );
  const championById = useMemo(
    () => new Map(champions.map((champion) => [champion.id, champion])),
    [champions],
  );
  const nameOf = (id: ChampionId): string =>
    championById.get(id)?.name ?? strings.championFallback(id);
  const iconOf = (id: ChampionId): string | null => {
    const champion = championById.get(id);
    return champion === undefined ? null : championIconUrl(iconVersion, champion.icon);
  };

  const [editorOpen, setEditorOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const avatarRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const popoverRef = useRef<HTMLDivElement>(null);
  const editorTarget = isPickTargetIndex(activeIndex) ? activeIndex : null;

  // Anchor the fixed popover under the active avatar; recompute on resize and
  // on any scroll while open. The bottom sheet (<= 600px) positions itself.
  useEffect(() => {
    if (!editorOpen || editorTarget === null) {
      setPosition(null);
      return;
    }
    const update = () => {
      if (window.matchMedia('(max-width: 600px)').matches) {
        setPosition(null);
        return;
      }
      const button = avatarRefs.current[editorTarget];
      if (button == null) return;
      const rect = button.getBoundingClientRect();
      setPosition({
        left: popoverLeft(rect.left, rect.width, window.innerWidth),
        top: rect.bottom + 8,
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [editorOpen, editorTarget]);

  // Close on Escape or a pointer press outside the popover and the avatars.
  useEffect(() => {
    if (!editorOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target === null) return;
      if (popoverRef.current?.contains(target) === true) return;
      if (target.closest('[data-slot-avatar]') !== null) return;
      setEditorOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEditorOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [editorOpen]);

  const selectSlot = (index: number) => {
    if (index === activeIndex && editorOpen) {
      setEditorOpen(false);
      return;
    }
    onActiveIndex(index);
    setEditorOpen(true);
  };

  const pickNumber = (index: number): number =>
    order === null ? 0 : getDraftPosition(order, targetIndexToDraftOrderSlot(index, userPosition));

  const handleAddBan = () => {
    setEditorOpen(false);
    onBansClick();
    setTimeout(
      () =>
        document
          .querySelector<HTMLInputElement>(`input[aria-label="${strings.entrySearch}"]`)
          ?.focus(),
      0,
    );
  };

  const frame = (index: number, shape: string) =>
    `relative flex shrink-0 items-center justify-center overflow-visible ${shape} ${
      activeIndex === index ? 'ring-2 ring-indigo-400 ring-offset-1 dark:ring-indigo-500' : ''
    }`;

  const badgeClass = (accent: boolean) =>
    `absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold leading-none text-white ${
      accent ? 'bg-indigo-600' : 'bg-slate-800 dark:bg-slate-950'
    }`;

  const avatarButton = (index: number) => {
    const id = championIds[index] ?? null;
    const label = targetLabel(index, userPosition);
    const badge = pickNumber(index);
    return (
      <button
        key={index}
        type="button"
        data-slot-avatar=""
        ref={(node) => {
          avatarRefs.current[index] = node;
        }}
        aria-label={id === null ? label : `${label}: ${nameOf(id)}`}
        aria-pressed={activeIndex === index}
        aria-haspopup="dialog"
        aria-expanded={editorOpen && activeIndex === index}
        onClick={() => selectSlot(index)}
        className={`${frame(index, 'h-11 w-11 rounded-full')} ${
          id === null
            ? 'border border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-800'
            : ''
        }`}
      >
        {id !== null && (
          <ChampionPortrait
            name={nameOf(id)}
            iconUrl={iconOf(id)}
            size="md"
            className="!h-full !w-full !rounded-full"
          />
        )}
        {badge > 0 && (
          <span title={strings.pickNumberLabel(badge)} className={badgeClass(false)}>
            {badge}
          </span>
        )}
      </button>
    );
  };

  const slotColumn = (index: number) => (
    <div key={index} className="flex w-[62px] flex-col items-center gap-[3px] text-center">
      {avatarButton(index)}
      <span className="text-[11px] font-bold leading-tight text-slate-800 dark:text-slate-100">
        {targetLabel(index, userPosition)}
      </span>
      <span className="min-h-[14px] break-words text-[11px] leading-tight text-slate-500 dark:text-slate-400">
        {roleLine(slotRoles?.[index])}
      </span>
    </div>
  );

  const userId = championIds[0] ?? null;
  const suggesting = userId === null && userSuggestion !== undefined;
  const youAvatarId = userId ?? (suggesting ? userSuggestion.championId : null);
  const youCaption =
    userId !== null
      ? nameOf(userId)
      : suggesting
        ? `${userSuggestion.name} (${strings.suggested})`
        : strings.noSuggestion;
  const youBorder = suggesting
    ? 'border-2 border-dashed border-indigo-600 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-900/30'
    : userId !== null
      ? 'border-2 border-solid border-slate-300 dark:border-slate-600'
      : 'border-2 border-dashed border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-800';
  const youBadge = pickNumber(0);
  const allyIndexes = [1, 2, 3, 4];
  const enemyIndexes = [5, 6, 7, 8, 9];
  const teamLabel =
    'basis-full text-[11px] font-semibold uppercase tracking-wider text-slate-500 min-[900px]:hidden dark:text-slate-400';

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        {onPlayerTeamFirstChange !== undefined && playerTeamFirst !== undefined && (
          <label className="flex items-center gap-1.5 text-sm text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={playerTeamFirst}
              disabled={playerTeamFirstLocked}
              onChange={(event) => onPlayerTeamFirstChange(event.target.checked)}
              className="h-4 w-4"
            />
            {strings.playerTeamFirst}
            {playerTeamFirstLocked && (
              <span className="text-xs text-slate-400 dark:text-slate-500">
                {strings.positionAuto}
              </span>
            )}
          </label>
        )}
        <span className="ml-2 text-[13px] text-slate-500 dark:text-slate-400">
          {strings.bansHeading(bans.length, BAN_LIMIT)}
        </span>
        <ul aria-label={strings.banList} className="flex flex-wrap items-center gap-2.5">
          {bans.map((id) => (
            <li
              key={id}
              title={autoBanIds?.has(id) === true ? strings.lcuAutoBanTitle : undefined}
              className={`group relative h-7 w-7 rounded-md border border-red-300 bg-red-50 dark:border-red-500/40 dark:bg-red-900/30 ${
                autoBanIds?.has(id) === true ? 'ring-1 ring-sky-400' : ''
              }`}
            >
              <ChampionPortrait
                name={nameOf(id)}
                iconUrl={iconOf(id)}
                size="sm"
                className="!h-full !w-full opacity-60"
              />
              <button
                type="button"
                aria-label={strings.banRemove(nameOf(id))}
                onClick={() => onRemoveBan(id)}
                className="absolute inset-0 flex items-center justify-center rounded-md text-sm font-bold text-red-700 hover:bg-red-100/60 dark:text-red-300"
              >
                ×
              </button>
            </li>
          ))}
          {bans.length < BAN_LIMIT && (
            <li>
              <button
                type="button"
                aria-label={strings.banAdd}
                title={strings.banAdd}
                aria-pressed={activeIndex === BAN_TARGET}
                onClick={handleAddBan}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-slate-400 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
              >
                +
              </button>
            </li>
          )}
        </ul>
        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          {rankSelector}
          {poolEditorButton}
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-x-1.5 gap-y-3 min-[900px]:flex-nowrap">
        <div className="flex flex-wrap items-start gap-x-1.5 gap-y-2 min-[900px]:flex-nowrap">
          <span className={teamLabel}>{strings.yourTeam}</span>
          <div className="flex w-[124px] flex-col items-center gap-[3px] text-center">
            <button
              type="button"
              data-slot-avatar=""
              ref={(node) => {
                avatarRefs.current[0] = node;
              }}
              aria-label={
                userId === null ? strings.userSlot : `${strings.userSlot}: ${nameOf(userId)}`
              }
              aria-pressed={activeIndex === 0}
              aria-haspopup="dialog"
              aria-expanded={editorOpen && activeIndex === 0}
              onClick={() => selectSlot(0)}
              className={`${frame(0, 'h-[52px] w-[52px] rounded-full')} ${youBorder}`}
            >
              {youAvatarId !== null && (
                <ChampionPortrait
                  name={nameOf(youAvatarId)}
                  iconUrl={iconOf(youAvatarId)}
                  size="md"
                  className="!h-full !w-full !rounded-full"
                />
              )}
              {youBadge > 0 && (
                <span title={strings.pickNumberLabel(youBadge)} className={badgeClass(suggesting)}>
                  {youBadge}
                </span>
              )}
            </button>
            <span className="text-[11px] font-bold leading-tight text-slate-800 dark:text-slate-100">
              {strings.userSlot}
            </span>
            {onUserPositionChange !== undefined && (
              <PositionPill
                position={userPosition}
                locked={userPositionLocked}
                onChange={onUserPositionChange}
              />
            )}
            <span
              className={`break-words text-[11px] leading-tight ${
                suggesting
                  ? 'text-indigo-600 dark:text-indigo-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {youCaption}
            </span>
          </div>
          <div
            aria-hidden="true"
            className="mx-3.5 hidden h-[70px] w-px bg-slate-300 min-[900px]:block dark:bg-slate-600"
          />
          <div className="flex items-start gap-0.5">{allyIndexes.map(slotColumn)}</div>
        </div>
        <div
          aria-hidden="true"
          className="hidden h-11 w-[30px] items-center justify-center text-xs text-slate-500 min-[900px]:inline-flex dark:text-slate-400"
        >
          {strings.versus}
        </div>
        <div className="flex basis-full flex-wrap items-start gap-x-0.5 gap-y-2 min-[900px]:basis-auto min-[900px]:flex-nowrap">
          <span className={teamLabel}>{strings.enemyTeam}</span>
          {enemyIndexes.map(slotColumn)}
        </div>
      </div>

      {editorOpen && editorTarget !== null && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={strings.slotEditorLabel(targetLabel(editorTarget, userPosition))}
          className={POPOVER_CLASS}
          style={position === null ? undefined : { left: position.left, top: position.top }}
        >
          <SlotEditor
            activeIndex={editorTarget}
            renderEditor={renderEditor}
            label={targetLabel(editorTarget, userPosition)}
            onClose={() => setEditorOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
