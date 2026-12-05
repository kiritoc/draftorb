/**
 * A single recommendation card (port of the web component): rank, score,
 * per-reason level badges with delta/pp, reliability, warnings, champion
 * portrait and the personal-record badge (D-119, BL-018).
 */

import {
  COUNTERED_BY_WARNING,
  OFF_ROLE_WARNING,
  roleSchema,
  type Champion,
  type Reason,
  type Recommendation,
  type Role,
} from '@draftorb/shared';
import type { RankBucket } from '@draftorb/shared';
import type { ProfileLoad } from '../profile/profile-export';
import type { BaselineIndex } from '../pick/baseline-record';
import type { PickShareDisplay } from '../pick/pick-share';
import { strings } from '../strings';
import { championName } from '../champion-name';
import { championIconUrl } from '../data/champion-icons';
import { formatCount, formatPercent } from '../pick/format';
import { ChampionPortrait } from './ChampionPortrait';
import { RecordBadge } from './RecordBadge';

export interface RecommendationCardProps {
  recommendation: Recommendation;
  champions: Champion[];
  iconVersion?: string | null;
  inPool?: boolean;
  /** Profile load for the personal-record badge; undefined hides it. */
  profileLoad?: ProfileLoad;
  role?: Role;
  /** Baseline lookup + bucket for the champion-average row (BL-051). */
  baselineIndex?: BaselineIndex;
  rankBucket?: RankBucket;
  /** Pick share + role-wide sample for this card (BL-052); undefined hides it. */
  pickShare?: PickShareDisplay;
  /** True on the card of the champion shown as the "You" suggestion (mockup A). */
  prefilledInYou?: boolean;
}

const LEVEL_CLASS: Record<number, string> = {
  '-3': 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-900/40 dark:text-red-300',
  '-2': 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-900/40 dark:text-red-300',
  '-1': 'border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-900/40 dark:text-orange-300',
  '0': 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-700/60 dark:text-slate-300',
  '1': 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-900/40 dark:text-emerald-300',
  '2': 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-900/40 dark:text-emerald-300',
  '3': 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-900/40 dark:text-emerald-300',
};

function formatDeltaPp(deltaPp: number | undefined): string {
  if (deltaPp === undefined) return strings.deltaUnavailable;
  const sign = deltaPp >= 0 ? '+' : '−';
  return strings.deltaPp(sign, Math.abs(deltaPp).toFixed(1));
}

export function warningText(warning: string, champions: Champion[]): string {
  if (warning === OFF_ROLE_WARNING) return strings.warningOffRole;
  const [code, role, championId] = warning.split(':');
  if (code === COUNTERED_BY_WARNING && role !== undefined && championId !== undefined) {
    const id = Number(championId);
    if (Number.isSafeInteger(id) && id > 0) {
      const parsedRole = roleSchema.safeParse(role);
      const roleName = parsedRole.success ? strings.roleNames[parsedRole.data] : role;
      return strings.warningCounteredBy(roleName, championName(champions, id));
    }
  }
  return warning;
}

/** Badge noun by reason type (D-153): the level sign never renames an ally synergy or an enemy matchup. */
function reasonBadgeLabel(reason: Reason): string {
  switch (reason.type) {
    case 'comp':
      return strings.reasonComp;
    case 'blind':
      return strings.reasonBlind;
    case 'synergy':
      return strings.reasonSynergy;
    case 'counter':
      return strings.reasonMatchup;
    default:
      return strings.reasonLane;
  }
}

/** " with <ally>" / " vs <enemy>"; lane reasons mix allies and enemies, so they name no one. */
function reasonChampionText(reason: Reason, champions: Champion[]): string | null {
  const first = reason.with?.[0];
  if (first == null) return null;
  if (reason.type === 'synergy') return strings.reasonWith(championName(champions, first));
  if (reason.type === 'counter') return strings.reasonVs(championName(champions, first));
  return null;
}

export function RecommendationCard({
  recommendation,
  champions,
  iconVersion = null,
  inPool = false,
  profileLoad,
  role,
  baselineIndex,
  rankBucket,
  pickShare,
  prefilledInYou = false,
}: RecommendationCardProps) {
  const { score, poolRank, reasons, reliability, warnings } = recommendation;
  const champion = champions.find((c) => c.id === recommendation.championId);
  const name = championName(champions, recommendation.championId);
  const warningList = warnings.map((warning) => warningText(warning, champions)).join(', ');
  // Baseline n_eff is kernel-weighted around the selected rank (not a raw
  // game count); the pick-share sample is role-wide over all ranks (D-131).
  const rankName = rankBucket === undefined ? strings.rankLabel : strings.bucketNames[rankBucket];
  const cell = 'min-w-0 break-words';
  const cellLabel = 'text-[11px] text-slate-500 dark:text-slate-400';
  const cellValue = 'font-mono text-xs text-slate-800 dark:text-slate-100';

  return (
    <div className="flex flex-col gap-2.5 rounded-[10px] border border-slate-300 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ChampionPortrait
            name={name}
            iconUrl={champion !== undefined ? championIconUrl(iconVersion, champion.icon) : null}
            size="md"
            className="!h-9 !w-9 !rounded-full"
          />
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              #{recommendation.rank}
            </span>
            <h3 className="min-w-0 break-words text-sm font-medium text-slate-900 dark:text-slate-100">
              {name}
            </h3>
          </div>
        </div>
        <span className="shrink-0 text-[13px] text-indigo-600 dark:text-indigo-400">
          {formatPercent(score)} {strings.winProbability}
        </span>
      </div>

      {prefilledInYou && (
        <span className="text-xs text-indigo-600 dark:text-indigo-400">
          {strings.prefilledInYou}
        </span>
      )}

      {(poolRank !== undefined || inPool) && (
        <span className="w-fit rounded bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
          {poolRank !== undefined ? strings.inPoolRank(poolRank) : strings.inPoolTag}
        </span>
      )}

      {profileLoad !== undefined && role !== undefined && (
        <RecordBadge
          compact
          load={profileLoad}
          championId={recommendation.championId}
          role={role}
          baselineIndex={baselineIndex}
          rankBucket={rankBucket}
        />
      )}

      <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-700">
        <div className={cell}>
          <div className={cellLabel}>{strings.effectiveGamesAtRank(rankName)}</div>
          <div className={cellValue}>
            {formatCount(reliability.nEff)}
            {reliability.lowData && (
              <span
                className="ml-1 font-sans text-amber-600 dark:text-amber-400"
                title={strings.lowDataHint}
              >
                ⚠ {strings.lowDataLabel}
              </span>
            )}
          </div>
        </div>
        {pickShare !== undefined && (
          <>
            <div className={cell}>
              <div className={cellLabel}>{strings.pickShareLabel}</div>
              <div className={cellValue}>
                {pickShare.kind === 'rate'
                  ? formatPercent(pickShare.share)
                  : strings.pickShareInsufficient(pickShare.nEff)}
              </div>
            </div>
            <div className={cell}>
              <div className={cellLabel}>{strings.effectiveGamesAllRanks}</div>
              <div className={cellValue}>
                {pickShare.nEff === null ? strings.deltaUnavailable : formatCount(pickShare.nEff)}
              </div>
            </div>
            <div className={cell}>
              <div className={cellLabel}>{strings.dataScopeLabel}</div>
              <div className={cellValue}>{strings.dataScopeAllRanks}</div>
            </div>
          </>
        )}
      </div>

      {reasons.length > 0 && (
        <div className="reco-reasons flex flex-wrap gap-2 text-xs">
          {reasons.map((reason, index) => {
            const level = reason.level ?? 0;
            return (
              <span
                key={index}
                className={`rounded border px-2 py-1 ${LEVEL_CLASS[level] ?? LEVEL_CLASS[0]}`}
                title={`${strings.reasonLevelTitle(level)} · ${formatDeltaPp(reason.deltaPp)}`}
              >
                {reasonBadgeLabel(reason)}
                {reasonChampionText(reason, champions)}
                {reason.deltaPp != null && ` ${formatDeltaPp(reason.deltaPp)}`}
              </span>
            );
          })}
        </div>
      )}

      {warnings.length > 0 && (
        <div
          className="reco-warnings break-words text-xs text-red-600 dark:text-red-400"
          title={strings.warningLabel(warningList)}
        >
          ⚠ {warningList}
        </div>
      )}
    </div>
  );
}
