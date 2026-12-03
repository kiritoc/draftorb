/**
 * Pick-data and champion-catalog loading shared by the pick and setup
 * screens (refactor R4). The dataset is role-tagged (B-113): a role change
 * reads as `loading` until the new role's data resolves, while a new
 * `dataReadyNonce` for the same role keeps the current data on screen until
 * the reload replaces it. Every load is guarded so a superseded one never
 * sets state.
 */

import { useEffect, useMemo, useState } from 'react';

import type { Champion, Role } from '@draftorb/shared';

import { loadChampionIconVersion } from '../data/champion-icons';
import {
  loadChampionCatalog,
  loadPickData,
  type ChampionCatalog,
  type PickData,
} from '../data/export-data';
import { pickDataForRole, type LoadedPickData } from './pick-data-role';

/** `noCache`: nothing cached for the role (B-150), distinct from an error. */
export type PickDataStatus = 'loading' | 'noCache' | 'error' | 'ready';

export interface PickDataState {
  /** Data for `role`; null while loading, without cache, on error or without a role. */
  readonly pickData: PickData | null;
  readonly catalog: ChampionCatalog | null;
  /** Catalog champions, preferred over `pickData.champions` (a stale role dataset cannot mask a newer catalog). */
  readonly champions: Champion[];
  readonly iconVersion: string | null;
  readonly status: PickDataStatus;
  readonly error: string | null;
}

/**
 * Loads `role`'s pick data and the role-independent champion catalog,
 * reloading both when `dataReadyNonce` changes. A null role ("no eligible
 * role") skips pick data but still loads the catalog.
 */
export function usePickData(role: Role | null, dataReadyNonce: number): PickDataState {
  const [loaded, setLoaded] = useState<LoadedPickData | null>(null);
  const [noCache, setNoCache] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<ChampionCatalog | null>(null);
  const [iconVersion, setIconVersion] = useState<string | null>(null);

  useEffect(() => {
    if (role === null) {
      setLoaded(null);
      setError(null);
      setNoCache(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const data = await loadPickData(role);
        if (cancelled) return;
        setError(null);
        if (data === null) {
          setNoCache(true);
          return;
        }
        setNoCache(false);
        setLoaded({ role, data });
        void loadChampionIconVersion(data.patch)
          .then((version) => {
            if (!cancelled) setIconVersion(version);
          })
          .catch(() => {});
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [role, dataReadyNonce]);

  // Role-independent, so it stays usable when no role is eligible or pick
  // data fails to load (BL-050).
  useEffect(() => {
    let cancelled = false;
    void loadChampionCatalog()
      .then((next) => {
        if (cancelled || next === null) return;
        setCatalog(next);
        void loadChampionIconVersion(next.patch)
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

  const pickData = role === null ? null : pickDataForRole(loaded, role);
  const champions = useMemo(
    () => catalog?.champions ?? pickData?.champions ?? [],
    [pickData, catalog],
  );
  const status: PickDataStatus =
    error !== null ? 'error' : noCache ? 'noCache' : pickData !== null ? 'ready' : 'loading';
  return { pickData, catalog, champions, iconVersion, status, error };
}
