import { useCallback, useEffect, useRef, useState } from 'react';
import type { Role } from '@draftorb/shared';
import { AppShell } from './components/AppShell';
import { SplashScreen } from './components/SplashScreen';
import { ROLE_ORDER } from './config';
import type { ScreenId } from './components/Nav';
import type { DataStatus } from './data-status';
import type { DraftHandoff } from './draft-handoff';
import { ensureData } from './data/aggregates';
import { loadEnabledRoles } from './data/role-coverage';
import { describeProfileLoad, loadProfileExport, type ProfileLoad } from './profile/profile-export';
import { loadPool } from './pool/pool-store';
import { poolSyncStatus, type PoolSyncStatus } from './pool/pool-sync';
import { readRepoPool } from './pool/repo-pool';
import {
  createSettingsStore,
  DEFAULT_SETTINGS,
  isLcuEnabled,
  isLiveClientEnabled,
  loadSettings,
  persistThemeChoice,
  saveRepoFolder,
  setLcuEnabled,
  setLiveClientEnabled,
  settingsSaveError,
  type Settings,
  type SettingsStore,
} from './settings';
import { isTauri } from './tauri';
import { defaultRole } from './roles';
import { resolveTheme, toggledTheme, type ThemeSetting } from './theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';
const NO_DATA: DataStatus = { kind: 'none' };

function usePrefersDark(): boolean {
  const [prefersDark, setPrefersDark] = useState(() => window.matchMedia(DARK_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const onChange = (event: MediaQueryListEvent) => setPrefersDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return prefersDark;
}

export function App() {
  const [screen, setScreen] = useState<ScreenId>('pick');
  const [role, setRole] = useState<Role>('SUPPORT');
  const [settings, setSettings] = useState<Settings | null>(null);
  // B-143: every settings write goes through one queue that starts from the
  // latest stored value; React state only mirrors it.
  const settingsStore = useRef<SettingsStore>(createSettingsStore(DEFAULT_SETTINGS));
  const [notice, setNotice] = useState<string | undefined>();
  const [poolNotice, setPoolNotice] = useState<string | undefined>();
  const [poolSync, setPoolSync] = useState<PoolSyncStatus>({ kind: 'noFolder' });
  const [profileLoad, setProfileLoad] = useState<ProfileLoad>({ kind: 'none', reason: 'noFolder' });
  const [dataStatus, setDataStatus] = useState<DataStatus>(NO_DATA);
  const [dataReadyNonce, setDataReadyNonce] = useState(0);
  const [enabledRoles, setEnabledRoles] = useState<readonly Role[] | undefined>(undefined);
  // BL-055: "New game" flow — dialog open state plus a nonce that remounts
  // the Pick/Setup screens so every per-game field returns to defaults.
  const [newGameOpen, setNewGameOpen] = useState(false);
  const [gameResetNonce, setGameResetNonce] = useState(0);
  // BL-058: draft context handed off from the pick screen to the setup
  // screen. Lives here (not in AppShell) so AppShell stays hook-free; the
  // remounted PickScreen re-reports a fresh empty handoff after a reset.
  const [draftHandoff, setDraftHandoff] = useState<DraftHandoff | undefined>(undefined);
  // B-089: whether the backtest-validated matchup layers are active for the
  // drafted role — reported by PickScreen, drives the header pill (D-133).
  const [matchupEnabled, setMatchupEnabled] = useState(false);
  const prefersDark = usePrefersDark();
  const resolvedTheme = settings === null ? null : resolveTheme(settings.theme, prefersDark);

  useEffect(() => {
    void loadSettings().then((loaded) => {
      settingsStore.current = createSettingsStore(loaded.settings);
      setSettings(loaded.settings);
      setNotice(loaded.notice);
    });
    void ensureData().then((status) => {
      setDataStatus(status);
      setDataReadyNonce((nonce) => nonce + 1);
    });
  }, []);

  // Role enablement is a dataset property (D-126): recompute whenever the
  // launch download settles. Until a verdict exists the selector falls back
  // to DEFAULT_ENABLED_ROLES.
  useEffect(() => {
    let cancelled = false;
    void loadEnabledRoles()
      .then((roles) => {
        if (!cancelled && roles !== null) setEnabledRoles(roles);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dataReadyNonce]);

  // Keep the user's pick while it is eligible; otherwise fall back to the
  // first eligible role. null = confirmed empty verdict (no eligible role).
  const activeRole: Role | null =
    enabledRoles === undefined || enabledRoles.includes(role)
      ? role
      : (ROLE_ORDER.find((r) => enabledRoles.includes(r)) ?? null);

  const repoFolder = settings?.repoFolder;
  const settingsLoaded = settings !== null;
  const refreshPoolSync = useCallback(async () => {
    // Probe read: the pick screen's own load owns the pool save guard (B-175).
    const program = await loadPool({ probe: true });
    const repo = repoFolder === undefined ? null : await readRepoPool(repoFolder);
    setPoolNotice(program.notice);
    setPoolSync(poolSyncStatus(program.pool, repo));
  }, [repoFolder]);
  useEffect(() => {
    if (!settingsLoaded) return;
    void refreshPoolSync();
  }, [settingsLoaded, refreshPoolSync]);

  useEffect(() => {
    if (!settingsLoaded) return;
    let cancelled = false;
    void loadProfileExport(repoFolder).then((load) => {
      if (!cancelled) setProfileLoad(load);
    });
    return () => {
      cancelled = true;
    };
  }, [settingsLoaded, repoFolder]);

  const saveFolder = useCallback(async (value: string): Promise<string | undefined> => {
    let error: string | undefined;
    const stored = await settingsStore.current.update(async (current) => {
      const result = await saveRepoFolder(current, value);
      error = result.error;
      return result.settings;
    });
    setSettings(stored);
    return error;
  }, []);

  const reportSettingsWriteFailure = useCallback((error: unknown) => {
    setNotice(settingsSaveError(error));
    setSettings(settingsStore.current.get());
  }, []);

  useEffect(() => {
    if (resolvedTheme === null) return;
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  }, [resolvedTheme]);

  // BL-041b: LCU kill switch (D-144) — persisted like the theme choice;
  // the pick screen's poller re-reads it through props on every render.
  const changeLcuEnabled = useCallback(
    (enabled: boolean) => {
      void settingsStore.current
        .update((current) => setLcuEnabled(current, enabled))
        .then(setSettings)
        .catch(reportSettingsWriteFailure);
    },
    [reportSettingsWriteFailure],
  );

  // v3: Live Client kill switch (D-147 update) — on by default, this is the
  // off switch; the game screen's poller re-reads it on every tick.
  const changeLiveClientEnabled = useCallback(
    (enabled: boolean) => {
      void settingsStore.current
        .update((current) => setLiveClientEnabled(current, enabled))
        .then(setSettings)
        .catch(reportSettingsWriteFailure);
    },
    [reportSettingsWriteFailure],
  );

  const changeTheme = useCallback(
    (theme: ThemeSetting) => {
      // Optimistic: the theme applies at once; a failed write restores the stored value.
      setSettings((current) => ({ ...(current ?? DEFAULT_SETTINGS), theme }));
      void settingsStore.current
        .update((current) => persistThemeChoice(theme, current))
        .then(setSettings)
        .catch(reportSettingsWriteFailure);
    },
    [reportSettingsWriteFailure],
  );

  // BL-055: confirmed reset — role back to the default eligible one, screens
  // remount on the next render. Pool, settings, profile and aggregates live
  // outside the remounted trees and are untouched; the current screen and
  // the nav selection do not change. BL-058: the draft handoff is cleared
  // too, and the remounted PickScreen re-reports its empty draft anyway.
  const confirmNewGame = useCallback(() => {
    setNewGameOpen(false);
    setRole(defaultRole(enabledRoles));
    setDraftHandoff(undefined);
    setGameResetNonce((nonce) => nonce + 1);
  }, [enabledRoles]);

  // Show the splash (not a blank window) until the stored theme is known:
  // no wrong-theme flash. The same markup is painted statically by
  // index.html before the bundle loads (BL-065).
  if (settings === null || resolvedTheme === null) return <SplashScreen dark={prefersDark} />;

  return (
    <AppShell
      screen={screen}
      onScreenChange={setScreen}
      dataStatus={dataStatus}
      dataReadyNonce={dataReadyNonce}
      theme={settings.theme}
      resolvedTheme={resolvedTheme}
      onThemeChange={changeTheme}
      onToggleTheme={() => changeTheme(toggledTheme(resolvedTheme))}
      role={activeRole}
      onRoleChange={setRole}
      enabledRoles={enabledRoles}
      notice={notice ?? poolNotice}
      poolSync={poolSync}
      repoFolder={settings.repoFolder}
      lcuEnabled={isLcuEnabled(settings)}
      onLcuEnabledChange={changeLcuEnabled}
      liveClientEnabled={isLiveClientEnabled(settings)}
      onLiveClientEnabledChange={changeLiveClientEnabled}
      onSaveRepoFolder={saveFolder}
      onPoolChanged={() => void refreshPoolSync()}
      repoFolderAvailable={isTauri()}
      profileStatus={describeProfileLoad(profileLoad)}
      profileLoad={profileLoad}
      gameResetNonce={gameResetNonce}
      newGameOpen={newGameOpen}
      onNewGameOpenChange={setNewGameOpen}
      onNewGameConfirm={confirmNewGame}
      draftHandoff={draftHandoff}
      onDraftHandoffChange={setDraftHandoff}
      matchupEnabled={matchupEnabled}
      onMatchupEnabledChange={setMatchupEnabled}
    />
  );
}
