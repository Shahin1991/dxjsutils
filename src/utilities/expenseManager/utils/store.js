import { emptyState, validateState } from './ledger';

export const STORAGE_KEY = 'expenseManager';
export const RECOVERY_KEY = 'expenseManager:unreadable';

// Unreadable data is set aside, never overwritten: this is the only copy of someone's records.
export function loadLedger() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return { state: emptyState(), warning: 'This browser is blocking storage, so nothing you add here will be saved.' };
  }
  if (!raw) return { state: emptyState() };
  try {
    const data = JSON.parse(raw);
    const problem = validateState(data);
    if (!problem) return { state: data };
  } catch (e) {
    // handled below
  }
  try {
    localStorage.setItem(RECOVERY_KEY, raw);
  } catch (e) {
    // the original stays in place until the next save
  }
  return { state: emptyState(), warning: 'Your saved records could not be read, so this started empty. A copy of the old data was kept.', recoverable: true };
}

export function saveLedger(state) {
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

// Column choices for each bank's statements, by a name the user gives: { "My bank": { columns, dateOrder, spending, currency } }.
export const PROFILES_KEY = 'expenseManager:importProfiles';

export function loadProfiles() {
  try {
    const data = JSON.parse(localStorage.getItem(PROFILES_KEY) || '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch (e) {
    return {};
  }
}

export function saveProfile(name, profile) {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify({ ...loadProfiles(), [name]: profile }));
    return true;
  } catch (e) {
    return false;
  }
}
