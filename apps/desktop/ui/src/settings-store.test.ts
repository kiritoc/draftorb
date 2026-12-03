import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeCommand = vi.fn();
vi.mock('./tauri', () => ({
  isTauri: () => true,
  invokeCommand: (...a: unknown[]) => invokeCommand(...a),
}));

import {
  createSettingsStore,
  DEFAULT_SETTINGS,
  loadSettings,
  persistThemeChoice,
  saveRepoFolder,
  setLcuEnabled,
  type Settings,
} from './settings';
import { strings } from './strings';

const initial: Settings = { version: 1, theme: 'system' };

function lastSavedJson(): unknown {
  const saves = invokeCommand.mock.calls.filter(([command]) => command === 'save_app_file');
  const last = saves.at(-1)?.[1] as { json: string } | undefined;
  return last === undefined ? undefined : JSON.parse(last.json);
}

describe('createSettingsStore (B-143)', () => {
  beforeEach(() => invokeCommand.mockReset());

  it('overlapping updates keep both fields', async () => {
    let releaseCheck: () => void = () => {};
    invokeCommand.mockImplementation((command: string) =>
      command === 'check_repo_folder'
        ? new Promise<void>((resolve) => {
            releaseCheck = resolve;
          })
        : Promise.resolve(undefined),
    );
    const store = createSettingsStore(initial);
    const folder = store.update(
      async (current) => (await saveRepoFolder(current, '/repo')).settings,
    );
    const lcu = store.update((current) => setLcuEnabled(current, false));
    await Promise.resolve();
    releaseCheck();
    await Promise.all([folder, lcu]);
    const expected = { version: 1, theme: 'system', repoFolder: '/repo', lcuEnabled: false };
    expect(store.get()).toEqual(expected);
    expect(lastSavedJson()).toEqual(expected);
  });

  it('a rejected write keeps the stored value and the queue usable', async () => {
    invokeCommand.mockRejectedValueOnce('disk full').mockResolvedValue(undefined);
    const store = createSettingsStore(initial);
    await expect(store.update((current) => setLcuEnabled(current, false))).rejects.toBe(
      'disk full',
    );
    expect(store.get()).toEqual(initial);
    await expect(store.update((current) => setLcuEnabled(current, true))).resolves.toEqual({
      ...initial,
      lcuEnabled: true,
    });
    expect(store.get()).toEqual({ ...initial, lcuEnabled: true });
  });
});

describe('unreadable settings file (B-175)', () => {
  beforeEach(() => invokeCommand.mockReset());

  it('returns defaults with an unreadable flag and leaves the file untouched until a read succeeds', async () => {
    invokeCommand.mockRejectedValueOnce('locked by another process');
    const loaded = await loadSettings();
    expect(loaded).toEqual({
      settings: DEFAULT_SETTINGS,
      notice: strings.settingsUnreadable,
      unreadable: true,
    });
    await expect(persistThemeChoice('dark', loaded.settings)).rejects.toThrow();
    expect(invokeCommand).not.toHaveBeenCalledWith('save_app_file', expect.anything());

    invokeCommand.mockResolvedValueOnce('{"version":1,"theme":"light"}');
    expect((await loadSettings()).unreadable).toBeUndefined();
    invokeCommand.mockResolvedValueOnce(undefined);
    await persistThemeChoice('dark', { version: 1, theme: 'light' });
    expect(invokeCommand).toHaveBeenCalledWith('save_app_file', expect.anything());
  });
});

describe('undecodable settings file (B-175 review)', () => {
  beforeEach(() => invokeCommand.mockReset());

  it('resets like corrupt content and keeps saves allowed', async () => {
    invokeCommand.mockRejectedValueOnce(
      'invalid content: cannot read settings.json: stream did not contain valid UTF-8',
    );
    const loaded = await loadSettings();
    expect(loaded).toEqual({ settings: DEFAULT_SETTINGS, notice: strings.settingsReset });
    invokeCommand.mockResolvedValueOnce(undefined);
    await persistThemeChoice('dark', loaded.settings);
    expect(invokeCommand).toHaveBeenCalledWith('save_app_file', expect.anything());
  });
});
