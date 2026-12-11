import { z } from 'zod';
import { strings } from './strings';
import { invokeCommand, isTauri } from './tauri';
import { THEME_SETTINGS, type ThemeSetting } from './theme';

const SETTINGS_FILE = 'settings.json';

export const settingsSchema = z.object({
  version: z.literal(1),
  theme: z.enum(THEME_SETTINGS as [ThemeSetting, ...ThemeSetting[]]),
  /** Local DraftOrb clone (D-118, SPECS §19.1); no UI to set it yet. */
  repoFolder: z.string().min(1).optional(),
  /**
   * LCU kill switch (BL-041a/BL-041b, D-144): `false` disables all League
   * Client reading. Absent means enabled — the same default the Rust
   * command applies when the field is missing. The Settings screen toggle
   * (#98) writes it through `setLcuEnabled`.
   */
  lcuEnabled: z.boolean().optional(),
  /**
   * Live Client Data kill switch (BL-042a, D-147 update, D-140): `false`
   * disables in-game reading. Absent means enabled for personal use, like
   * `lcuEnabled`; off by default is required again only before any public
   * distribution. The Settings screen toggle writes it through
   * `setLiveClientEnabled`, and the Rust command re-checks the same file
   * before any network I/O.
   */
  liveClientEnabled: z.boolean().optional(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = { version: 1, theme: 'system' };

export interface ParsedSettings {
  settings: Settings;
  notice?: string;
  /** The read itself failed (B-175): defaults are in use and the file is left untouched. */
  unreadable?: true;
}

/** Never throws: anything unreadable falls back to defaults plus a notice. */
export function parseSettings(raw: string): ParsedSettings {
  if (raw.trim() === '') return { settings: { ...DEFAULT_SETTINGS } };
  try {
    const result = settingsSchema.safeParse(JSON.parse(raw));
    if (result.success) return { settings: result.data };
  } catch {
    // fall through to the reset notice
  }
  return { settings: { ...DEFAULT_SETTINGS }, notice: strings.settingsReset };
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify(settings);
}

let memorySettings = '';
// Set when the last read of settings.json failed (not when it was corrupt):
// writes are refused until a later read succeeds, so a transiently locked
// file is never replaced by defaults (B-175, D-155).
let settingsUnreadable = false;

/** Settings live in the program's config dir (D-101); a plain browser keeps them in memory. */
export async function loadSettings(): Promise<ParsedSettings> {
  try {
    const raw = isTauri()
      ? await invokeCommand<string>('load_app_file', { name: SETTINGS_FILE })
      : memorySettings;
    settingsUnreadable = false;
    return parseSettings(raw);
  } catch (error) {
    // Undecodable bytes are corrupt content: reset, saves stay allowed.
    if (isInvalidContentError(error)) {
      settingsUnreadable = false;
      return parseSettings('{');
    }
    settingsUnreadable = true;
    return {
      settings: { ...DEFAULT_SETTINGS },
      notice: strings.settingsUnreadable,
      unreadable: true,
    };
  }
}

/**
 * True for the shell's "file read but not UTF-8" error (`app_files.rs`
 * `INVALID_CONTENT_PREFIX`): corrupt content, not a transient read failure.
 */
export function isInvalidContentError(error: unknown): boolean {
  return typeof error === 'string' && error.startsWith('invalid content: ');
}

/** Persists an explicit theme choice and returns the stored settings. */
export async function persistThemeChoice(
  theme: ThemeSetting,
  current: Settings = DEFAULT_SETTINGS,
): Promise<Settings> {
  const next: Settings = { ...current, theme };
  await saveSettings(next);
  return next;
}

function errorDetail(error: unknown): string {
  if (typeof error === 'string') return error;
  return error instanceof Error ? error.message : String(error);
}

/**
 * Validates and stores the repo folder; an empty value clears it. The old
 * value is kept on error, including a failed write (B-143): never rejects.
 */
export async function saveRepoFolder(
  current: Settings,
  input: string,
): Promise<{ settings: Settings; error?: string }> {
  const folder = input.trim();
  if (folder === '') {
    const { repoFolder: _removed, ...rest } = current;
    return saveOrKeep(current, rest);
  }
  if (!isTauri()) return { settings: current, error: strings.repoFolderDesktopOnly };
  try {
    await invokeCommand('check_repo_folder', { repoFolder: folder });
  } catch (error) {
    return { settings: current, error: typeof error === 'string' ? error : String(error) };
  }
  return saveOrKeep(current, { ...current, repoFolder: folder });
}

async function saveOrKeep(
  current: Settings,
  next: Settings,
): Promise<{ settings: Settings; error?: string }> {
  try {
    await saveSettings(next);
  } catch (error) {
    return { settings: current, error: strings.settingsSaveFailed(errorDetail(error)) };
  }
  return { settings: next };
}

/** Message for a rejected settings write (B-143). */
export function settingsSaveError(error: unknown): string {
  return strings.settingsSaveFailed(errorDetail(error));
}

/** Kill-switch read: absent or malformed settings mean LCU reading stays enabled (D-144). */
export function isLcuEnabled(settings: Settings): boolean {
  return settings.lcuEnabled !== false;
}

/** Persists the LCU kill switch and returns the stored settings. */
export async function setLcuEnabled(current: Settings, enabled: boolean): Promise<Settings> {
  const next: Settings = { ...current, lcuEnabled: enabled };
  await saveSettings(next);
  return next;
}

/**
 * Live Client kill-switch read (D-147 update): absent or malformed settings
 * mean ENABLED, the same default as `isLcuEnabled` and the Rust command.
 */
export function isLiveClientEnabled(settings: Settings): boolean {
  return settings.liveClientEnabled !== false;
}

/** Persists the Live Client kill switch and returns the stored settings. */
export async function setLiveClientEnabled(current: Settings, enabled: boolean): Promise<Settings> {
  const next: Settings = { ...current, liveClientEnabled: enabled };
  await saveSettings(next);
  return next;
}

/**
 * Serialized settings writer (B-143, refactor R3): each `update` runs after
 * the previous one and receives the latest stored value, so overlapping
 * changes from different controls never overwrite each other. A rejected
 * change keeps the stored value and the queue keeps running.
 */
export interface SettingsStore {
  get(): Settings;
  update(change: (current: Settings) => Promise<Settings>): Promise<Settings>;
}

export function createSettingsStore(initial: Settings): SettingsStore {
  let value = initial;
  let tail: Promise<unknown> = Promise.resolve();
  return {
    get: () => value,
    update(change) {
      const run = tail.then(async () => {
        value = await change(value);
        return value;
      });
      tail = run.catch(() => undefined);
      return run;
    },
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  if (settingsUnreadable) throw new Error(strings.settingsUnreadableSaveBlocked);
  const raw = serializeSettings(settings);
  if (!isTauri()) {
    memorySettings = raw;
    return;
  }
  await invokeCommand('save_app_file', { name: SETTINGS_FILE, json: raw });
}
