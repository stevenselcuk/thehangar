import type { GameState, TabType } from '../types.ts';

/**
 * Where the game keeps its save, and how it protects it.
 *
 * - The live save is SAVE_KEY. Its write time is in `${SAVE_KEY}_savedAt`.
 * - Every BACKUP_INTERVAL_MS the previous save is rotated into a backup
 *   slot (BACKUP_KEYS[0] newest). Backup keys do not start with SAVE_KEY,
 *   so nothing that clears the save by prefix can take them too.
 * - Erasing the save copies it to ERASED_BACKUP_KEY first.
 * - A state that does not look like a game is never written over a good save.
 */
export const SAVE_KEY = 'the_hangar_save__build_206';
export const SAVED_AT_KEY = `${SAVE_KEY}_savedAt`;
export const TAB_KEY = `${SAVE_KEY}_tab`;
export const BACKUP_KEYS = ['hangar_backup__1', 'hangar_backup__2', 'hangar_backup__3'] as const;
export const ERASED_BACKUP_KEY = 'hangar_backup__erased';
const BACKUP_AT_KEY = 'hangar_backup__at';
export const BACKUP_INTERVAL_MS = 5 * 60 * 1000;
/** When the error screen last sent the player back in (sessionStorage). */
export const REBOOTED_AT_KEY = 'hangar_rebooted_at';

/** The minimum a parsed save needs for loadState to accept it. */
export const looksLikeSave = (value: unknown): value is GameState => {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<GameState>;
  return (
    typeof v.resources === 'object' &&
    v.resources !== null &&
    typeof v.resources.level === 'number' &&
    typeof v.inventory === 'object' &&
    v.inventory !== null &&
    typeof v.flags === 'object' &&
    v.flags !== null
  );
};

const parse = (raw: string | null): unknown => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const rotateBackups = (now: number) => {
  const lastBackupAt = Number(localStorage.getItem(BACKUP_AT_KEY) || 0);
  if (now - lastBackupAt < BACKUP_INTERVAL_MS) return;
  const current = localStorage.getItem(SAVE_KEY);
  if (!looksLikeSave(parse(current))) return;
  for (let i = BACKUP_KEYS.length - 1; i > 0; i--) {
    const older = localStorage.getItem(BACKUP_KEYS[i - 1]);
    if (older) localStorage.setItem(BACKUP_KEYS[i], older);
  }
  localStorage.setItem(BACKUP_KEYS[0], current as string);
  localStorage.setItem(BACKUP_AT_KEY, String(now));
};

/**
 * Writes the save. Returns false, and leaves the old save alone, if the
 * state does not look like a game or storage refuses the write.
 */
export const writeSave = (state: GameState, tab?: TabType, now = Date.now()): boolean => {
  if (!looksLikeSave(state)) {
    console.error('[saveService] Refusing to save a state that does not look like a game.');
    return false;
  }
  try {
    rotateBackups(now);
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    localStorage.setItem(SAVED_AT_KEY, String(now));
    if (tab) localStorage.setItem(TAB_KEY, tab);
    return true;
  } catch (e) {
    console.error('[saveService] Could not write the save:', e);
    return false;
  }
};

/** When the live save was last written, or null if there is none. */
export const getSavedAt = (): number | null => {
  const at = Number(localStorage.getItem(SAVED_AT_KEY) || 0);
  return at > 0 ? at : null;
};

/**
 * The key loadState should read: the live save if it parses, otherwise the
 * newest backup that does. Null when there is nothing to load.
 */
export const pickLoadableKey = (): string | null => {
  for (const key of [SAVE_KEY, ...BACKUP_KEYS]) {
    if (looksLikeSave(parse(localStorage.getItem(key)))) return key;
  }
  return null;
};

/** True when there is a backup the player could go back to. */
export const hasBackup = (): boolean =>
  BACKUP_KEYS.some((key) => looksLikeSave(parse(localStorage.getItem(key))));

/** Puts the newest good backup back as the live save. */
export const restoreLatestBackup = (): boolean => {
  for (const key of BACKUP_KEYS) {
    const raw = localStorage.getItem(key);
    if (looksLikeSave(parse(raw))) {
      localStorage.setItem(SAVE_KEY, raw as string);
      localStorage.setItem(SAVED_AT_KEY, String(Date.now()));
      return true;
    }
  }
  return false;
};

/**
 * Erases the live save, keeping a copy in ERASED_BACKUP_KEY. The rotating
 * backups go too: startup loads the newest backup when the live save is
 * missing, so leaving them would bring the old run straight back.
 */
export const eraseSave = () => {
  const current = localStorage.getItem(SAVE_KEY);
  if (current) localStorage.setItem(ERASED_BACKUP_KEY, current);
  localStorage.removeItem(SAVE_KEY);
  for (const key of BACKUP_KEYS) localStorage.removeItem(key);
  localStorage.removeItem(BACKUP_AT_KEY);
  localStorage.removeItem(TAB_KEY);
  localStorage.removeItem(SAVED_AT_KEY);
};

/** Offers the live save (or newest backup) as a JSON download. */
export const downloadSave = () => {
  const key = pickLoadableKey();
  const raw = key ? localStorage.getItem(key) : null;
  if (!raw) return false;
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `the-hangar-save-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
};
