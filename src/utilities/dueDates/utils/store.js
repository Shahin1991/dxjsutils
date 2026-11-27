import { emptyState, validateState } from './items';

export const STORAGE_KEY = 'dueDates';
export const RECOVERY_KEY = 'dueDates:unreadable';

// Unreadable data is set aside, never overwritten: this is the only copy of someone's records.
export function loadState() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return { state: emptyState(), warning: 'This browser is blocking storage, so nothing you add here will be saved.' };
  }
  if (!raw) return { state: emptyState() };
  try {
    const data = JSON.parse(raw);
    if (!validateState(data)) return { state: data };
  } catch (e) {
    // handled below
  }
  try {
    localStorage.setItem(RECOVERY_KEY, raw);
  } catch (e) {
    // the original stays in place until the next save
  }
  return { state: emptyState(), warning: 'Your saved items could not be read, so this started empty. A copy of the old data was kept.', recoverable: true };
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    return false;
  }
}

export function readRecovery() {
  try {
    return localStorage.getItem(RECOVERY_KEY);
  } catch (e) {
    return null;
  }
}

// Ask the browser not to clear this site's data when space runs low.
export function askToPersist() {
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) {
    // not supported: nothing to do
  }
}
