/**
 * What the pick and setup screens show before their lists (B-150). "No
 * cache" is its own state, not a failure: while the launch download has not
 * settled (`dataReadyNonce === 0`) it means "downloading"; afterwards it is
 * the neutral no-data message. Precedence: no eligible role, error, no
 * cache, then ready/loading.
 */

export type PickLoadView =
  'noEligibleRole' | 'error' | 'downloading' | 'noData' | 'loading' | 'ready';

export interface PickLoadState {
  readonly noEligibleRole: boolean;
  readonly loadError: string | null;
  /** `loadPickData` resolved to null: nothing cached for the role. */
  readonly noCache: boolean;
  readonly hasData: boolean;
  /** Bumped by App when the launch download settles; 0 = still running. */
  readonly dataReadyNonce: number;
}

export function pickLoadView(state: PickLoadState): PickLoadView {
  if (state.noEligibleRole) return 'noEligibleRole';
  if (state.loadError !== null) return 'error';
  if (state.noCache) return state.dataReadyNonce === 0 ? 'downloading' : 'noData';
  return state.hasData ? 'ready' : 'loading';
}
