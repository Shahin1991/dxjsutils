// Backup and restore of everything the app keeps in localStorage.
// Functions take a Storage-like object (localStorage in the app, a fake in tests).
//
// `app` keeps the app's first name, so backups work across the rename to Tool Hangar.
// A backup is JSON: { app: 'dxjsutils', kind: 'backup', format: 1, exportedAt, data: { key: rawValue } }.
// Values are the exact stored strings, so nothing is lost or reformatted. Every key is included
// except caches and this tool's own bookkeeping, so new tools are backed up without changes here.
import { validateState as validateLedger } from '../../expenseManager/utils/ledger';
import { validateState as validateDueDates } from '../../dueDates/utils/items';
import { validateStored as validateRecords } from '../../myRecords/utils/records';
import { validateState as validateFlashcards } from '../../flashcards/utils/cards';

export const FORMAT = 1;
export const META_PREFIX = 'backup:';
export const LAST_BACKUP_KEY = 'backup:lastAt';
export const UNDO_KEY = 'backup:undo';
const FIRST_DATA_KEY = 'backup:firstDataAt';
const SNOOZE_KEY = 'backup:snoozeUntil';
export const REMIND_AFTER_DAYS = 30;
const SNOOZE_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;
export const MAX_BACKUP_BYTES = 50 * 1024 ** 2;

// Stored data that can be rebuilt, so it is left out of backups.
const SKIP = [/^currencyRates:/, /^myRecords:notified$/, new RegExp(`^${META_PREFIX}`)];

// Keys that hold records people would be upset to lose; used for the reminder.
const RECORD_KEYS = ['expenseManager', 'dueDates', 'myRecords', 'flashcards', 'calendarNotes', 'mindMaps', 'usefulLinks'];

const LABELS = {
  expenseManager: 'Expense Manager records',
  'expenseManager:unreadable': 'Expense Manager: set-aside unreadable data',
  'expenseManager:importProfiles': 'Expense Manager: bank statement settings',
  'hijriPrayer:settings': 'Hijri Dates & Prayer Times: place and method',
  dueDates: 'Due Dates items and settings',
  'dueDates:unreadable': 'Due Dates: set-aside unreadable data',
  myRecords: 'My Records: records, record types and lock',
  'myRecords:unreadable': 'My Records: set-aside unreadable data',
  flashcards: 'Flashcard decks and progress',
  'flashcards:unreadable': 'Flashcards: set-aside unreadable data',
  calendarNotes: 'Calendar notes',
  usefulLinks: 'Useful Links',
  mindMaps: 'Mind maps',
  meetingPlannerZones: 'Meeting Planner time zones',
  favorites: 'Favorite tools',
  recents: 'Recently used tools',
  navCollapsed: 'Sidebar groups you closed',
  instructionsSeen: 'Tool instructions already played',
  usage: 'How often you open each tool',
  lastUtility: 'Last tool opened',
  theme: 'Light or dark theme',
  contrast: 'High contrast setting',
  hideInstructions: 'Hidden tool instructions',
};

// Tools whose data has a validator: a backup entry that fails it is never restored.
const VALIDATORS = {
  expenseManager: validateLedger,
  dueDates: validateDueDates,
  myRecords: validateRecords,
  flashcards: validateFlashcards,
};

export function labelFor(key) {
  return LABELS[key] || key;
}

function keysOf(storage) {
  const keys = [];
  for (let i = 0; i < storage.length; i += 1) keys.push(storage.key(i));
  return keys.filter((k) => k !== null).sort();
}

export function isBackedUpKey(key) {
  return !SKIP.some((re) => re.test(key));
}

export function collectBackup(storage, now = new Date()) {
  const data = {};
  keysOf(storage).filter(isBackedUpKey).forEach((k) => { data[k] = storage.getItem(k); });
  return { app: 'dxjsutils', kind: 'backup', format: FORMAT, exportedAt: now.toISOString(), data };
}

export function backupFileName(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `tool-hangar-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

// Returns the backup, or throws an Error whose message can be shown as is.
export function parseBackup(text) {
  let b;
  try {
    b = JSON.parse(text);
  } catch (e) {
    throw new Error('This file is not a Tool Hangar backup (it is not JSON).');
  }
  if (!b || b.app !== 'dxjsutils' || b.kind !== 'backup') throw new Error('This file is not a Tool Hangar backup.');
  if (b.format !== FORMAT) throw new Error('This backup was made by a newer version of Tool Hangar. Update the app, then try again.');
  if (!b.data || typeof b.data !== 'object' || Array.isArray(b.data) || !Object.values(b.data).every((v) => typeof v === 'string')) {
    throw new Error('This backup is damaged.');
  }
  return b;
}

// Why one backup entry cannot be restored, or null when it is fine.
export function entryProblem(key, raw) {
  if (!isBackedUpKey(key)) return 'Not app data';
  const validate = VALIDATORS[key];
  if (!validate) return null;
  try {
    return validate(JSON.parse(raw));
  } catch (e) {
    return 'The data is damaged.';
  }
}

// One row per backup entry, compared with what is on this device now.
export function planRestore(backup, storage) {
  return Object.keys(backup.data).sort().map((key) => {
    const raw = backup.data[key];
    const current = storage.getItem(key);
    return {
      key,
      label: labelFor(key),
      bytes: raw.length,
      status: current === null ? 'new' : current === raw ? 'same' : 'different',
      problem: entryProblem(key, raw),
    };
  });
}

// Writes the chosen entries and keeps what they replaced so the restore can be undone.
// Returns the keys written. Throws if storage is full; nothing is left half-written.
export function applyRestore(backup, keys, storage, now = new Date()) {
  const chosen = keys.filter((k) => Object.prototype.hasOwnProperty.call(backup.data, k) && !entryProblem(k, backup.data[k]));
  const previous = {};
  chosen.forEach((k) => { previous[k] = storage.getItem(k); });
  storage.setItem(UNDO_KEY, JSON.stringify({ at: now.toISOString(), previous }));
  try {
    chosen.forEach((k) => storage.setItem(k, backup.data[k]));
  } catch (e) {
    writeValues(storage, previous);
    storage.removeItem(UNDO_KEY);
    throw new Error('There is not enough storage space on this device to restore this backup. Nothing was changed.');
  }
  return chosen;
}

function writeValues(storage, values) {
  Object.entries(values).forEach(([k, v]) => {
    if (v === null) storage.removeItem(k);
    else storage.setItem(k, v);
  });
}

export function readUndo(storage) {
  try {
    const u = JSON.parse(storage.getItem(UNDO_KEY));
    return u && typeof u.at === 'string' && u.previous && typeof u.previous === 'object' ? u : null;
  } catch (e) {
    return null;
  }
}

// Puts back what the last restore replaced. Returns false if there is nothing to undo.
export function undoRestore(storage) {
  const u = readUndo(storage);
  if (!u) return false;
  writeValues(storage, u.previous);
  storage.removeItem(UNDO_KEY);
  return true;
}

export function recordBackup(storage, now = new Date()) {
  storage.setItem(LAST_BACKUP_KEY, now.toISOString());
  storage.removeItem(SNOOZE_KEY);
}

export function lastBackupAt(storage) {
  const at = storage.getItem(LAST_BACKUP_KEY);
  return at && !Number.isNaN(Date.parse(at)) ? new Date(at) : null;
}

// Returns { days } when it is time to suggest a backup: the device holds records and the last
// backup (or, if there never was one, the first time records were seen) is 30 or more days ago.
export function backupReminder(storage, now = new Date()) {
  const hasRecords = RECORD_KEYS.some((k) => {
    const v = storage.getItem(k);
    return v !== null && v !== '' && v !== '[]' && v !== '{}';
  });
  if (!hasRecords) return null;
  const snooze = Date.parse(storage.getItem(SNOOZE_KEY));
  if (!Number.isNaN(snooze) && now.getTime() < snooze) return null;
  const last = lastBackupAt(storage);
  let since = last;
  if (!since) {
    const first = Date.parse(storage.getItem(FIRST_DATA_KEY));
    if (Number.isNaN(first)) {
      storage.setItem(FIRST_DATA_KEY, now.toISOString());
      return null;
    }
    since = new Date(first);
  }
  const days = Math.floor((now.getTime() - since.getTime()) / DAY);
  return days >= REMIND_AFTER_DAYS ? { days, never: !last } : null;
}

export function snoozeReminder(storage, now = new Date()) {
  storage.setItem(SNOOZE_KEY, new Date(now.getTime() + SNOOZE_DAYS * DAY).toISOString());
}
