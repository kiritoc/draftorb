/**
 * A single draft slot: champion picker + optional role select
 * (port of the web component). The user slot hides the role select —
 * the user's role comes from `DraftInput.userRole`.
 */

import { useId } from 'react';
import { roleSchema, type Champion, type ChampionId, type Role } from '@draftorb/shared';
import { strings } from '../strings';
import { formatRoleConfidence, type EnemyRoleView } from '../pick/enemy-roles';
import { assignChampion } from '../pick/draft-entry';
import { ChampionPicker } from './ChampionPicker';

export interface DraftSlotState {
  championId: ChampionId | null;
  role?: Role;
}

/** Which slot aspects were filled by the LCU auto-fill (BL-041b). */
export interface DraftSlotAutoFields {
  champion?: boolean;
  role?: boolean;
}

/** Which control produced a slot change (for auto-fill override tracking). */
export type DraftSlotEditAspect = 'champion' | 'role';

export interface DraftSlotProps {
  label: string;
  slot: DraftSlotState;
  onChange: (slot: DraftSlotState, aspect?: DraftSlotEditAspect) => void;
  champions: Champion[];
  disabled?: boolean;
  showRole?: boolean;
  /** Role inference view (BL-015; allies since BL-066); absent for the user slot. */
  roleView?: EnemyRoleView | null;
  /** LCU auto-fill state per aspect; renders the visible "auto" badge. */
  autoFields?: DraftSlotAutoFields | null;
  iconVersion?: string | null;
  /** Roles that cannot be chosen here (ally slots: the user's own role). */
  disabledRoles?: ReadonlySet<Role>;
}

const ALL_ROLES: readonly Role[] = roleSchema.options;

export function DraftSlot({
  label,
  slot,
  onChange,
  champions,
  disabled = false,
  showRole = true,
  roleView = null,
  autoFields = null,
  iconVersion = null,
  disabledRoles,
}: DraftSlotProps) {
  const handleChampion = (championId: ChampionId | null) => {
    onChange(assignChampion(slot, championId), 'champion');
  };

  const handleRole = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const role = event.target.value as Role | '';
    onChange({ ...slot, role: role === '' ? undefined : role }, 'role');
  };

  const hasChampion = slot.championId != null;
  // Keep the select on Auto until a role is stored: preselecting the inferred
  // role would make choosing it a no-op (native selects fire no change event).
  const selectRole = slot.role ?? '';
  const autoRoleLabel = roleView === null ? strings.roleOptional : strings.roleAuto;
  const labelId = useId();
  const showAutoBadge = autoFields?.champion === true || autoFields?.role === true;
  // Ally slots have no enemy-role view; their auto-filled role still gets
  // the client label. Enemy slots show it through the roleView branch.
  const showAllyAutoRole =
    autoFields?.role === true &&
    slot.role !== undefined &&
    (roleView === null || roleView === undefined);

  return (
    <div className="flex flex-col gap-1.5">
      <span
        id={labelId}
        className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
      >
        {label}
        {showAutoBadge && (
          <span
            className="ml-1.5 rounded bg-sky-100 px-1 py-0.5 text-[10px] font-bold normal-case tracking-normal text-sky-800 dark:bg-sky-900/60 dark:text-sky-200"
            title={strings.lcuAutoBadgeTitle(
              autoFields?.champion === true,
              autoFields?.role === true,
            )}
          >
            {strings.lcuAutoBadge}
          </span>
        )}
      </span>
      <ChampionPicker
        value={slot.championId}
        onChange={handleChampion}
        champions={champions}
        disabled={disabled}
        iconVersion={iconVersion}
        labelledBy={labelId}
        searchLabel={strings.championSearchFor(label)}
      />
      {showRole && (
        <>
          <select
            value={selectRole}
            onChange={handleRole}
            disabled={disabled || !hasChampion}
            aria-label={strings.roleFor(label)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-800 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">{autoRoleLabel}</option>
            {ALL_ROLES.map((role) => (
              <option key={role} value={role} disabled={disabledRoles?.has(role) === true}>
                {strings.roleNames[role]}
              </option>
            ))}
          </select>
          {roleView?.source === 'inferred' &&
            roleView.role !== null &&
            roleView.confidence !== null && (
              <span className="text-xs font-medium text-indigo-600 dark:text-indigo-300">
                {strings.roleInferred(
                  strings.roleNames[roleView.role],
                  formatRoleConfidence(roleView.confidence),
                )}
              </span>
            )}
          {roleView?.source === 'auto' && roleView.role !== null && (
            <span className="text-xs font-medium text-sky-700 dark:text-sky-300">
              {strings.roleAutoClient(strings.roleNames[roleView.role])}
            </span>
          )}
          {showAllyAutoRole && (
            <span className="text-xs font-medium text-sky-700 dark:text-sky-300">
              {strings.roleAutoClient(strings.roleNames[slot.role as Role])}
            </span>
          )}
          {roleView?.source === 'manual' && roleView.role !== null && (
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {strings.roleManual(strings.roleNames[roleView.role])}
            </span>
          )}
          {roleView?.source === 'unresolved' && (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
              {strings.roleUnresolved}
            </span>
          )}
        </>
      )}
    </div>
  );
}
