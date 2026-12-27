import { decryptText, encryptText } from '../../textEncryption/utils/aes';
import { VERSION, dataProblem, emptyData, remindersOf, validateStored } from './records';
import { STORAGE_KEY } from './reminders';

export { STORAGE_KEY };
export const RECOVERY_KEY = 'myRecords:unreadable';
const RESTORE_UNDO_KEY = 'backup:undo'; // see backupRestore/utils/backup.js

// Returns { data } when readable, { locked } (the encrypted text) when a passphrase is needed, and a
// warning when something is wrong. Unreadable data is set aside, never overwritten.
export function loadStore() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return { data: emptyData(), warning: 'This browser is blocking storage, so nothing you add here will be saved.' };
  }
  if (!raw) return { data: emptyData() };
  try {
    const stored = JSON.parse(raw);
    if (!validateStored(stored)) return stored.locked ? { locked: stored.locked } : { data: stored.data };
  } catch (e) {
    // handled below
  }
  try {
    localStorage.setItem(RECOVERY_KEY, raw);
  } catch (e) {
    // the original stays in place until the next save
  }
  return { data: emptyData(), warning: 'Your saved records could not be read, so this started empty. A copy of the old data was kept.', recoverable: true };
}

export function readRecovery() {
  try {
    return localStorage.getItem(RECOVERY_KEY);
  } catch (e) {
    return null;
  }
}

// Throws with a message for the user when the passphrase is wrong.
export async function unlock(locked, passphrase) {
  const data = JSON.parse(await decryptText(locked, passphrase));
  const problem = dataProblem(data);
  if (problem) throw new Error(problem);
  return data;
}

// Encrypts when there is a passphrase. Returns whether it was saved.
export async function saveStore(data, passphrase, options) {
  try {
    const stored = { version: VERSION, reminders: remindersOf(data) };
    if (passphrase) stored.locked = await encryptText(JSON.stringify(data), passphrase, options);
    else stored.data = data;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    return true;
  } catch (e) {
    return false;
  }
}

// After turning the lock on: a restore from backup keeps what it replaced, which could be an unlocked copy.
export function dropUnlockedCopies() {
  try {
    const undo = localStorage.getItem(RESTORE_UNDO_KEY);
    if (undo && Object.prototype.hasOwnProperty.call(JSON.parse(undo).previous || {}, STORAGE_KEY)) localStorage.removeItem(RESTORE_UNDO_KEY);
  } catch (e) {
    // nothing readable to remove
  }
}

// Saves run one after another, so the newest always lands last. The queue outlives the screen: encrypting
// takes a moment, and someone may leave the tool and come back before it finishes.
let queue = Promise.resolve(true);
let waiting = 0;

export function queueSave(data, passphrase) {
  waiting += 1;
  queue = queue.then(() => saveStore(data, passphrase)).finally(() => { waiting -= 1; });
  return queue;
}

export const isSaving = () => waiting > 0;
export const whenSaved = () => queue;
