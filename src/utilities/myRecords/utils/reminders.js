// What Due Dates needs from My Records. Kept apart from store.js so Due Dates does not load the encryption code.
import { dueDatesItem, validateStored } from './records';

export const STORAGE_KEY = 'myRecords';
const NOTIFIED_KEY = 'myRecords:notified';

const readNotified = () => {
  try {
    const v = JSON.parse(localStorage.getItem(NOTIFIED_KEY));
    return v && typeof v === 'object' ? v : {};
  } catch (e) {
    return {};
  }
};

// The dates to watch, as Due Dates items. Works while the records are locked, and is empty if anything is unreadable.
export function loadRecordItems() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!stored || validateStored(stored)) return [];
    const notified = readNotified();
    return stored.reminders.map(dueDatesItem).map((i) => ({ ...i, lastNotified: notified[i.id] || null }));
  } catch (e) {
    return [];
  }
}

export function markRecordsNotified(items, now) {
  try {
    const current = Object.fromEntries(loadRecordItems().filter((i) => i.lastNotified).map((i) => [i.id, i.lastNotified]));
    items.forEach((i) => { current[i.id] = now; });
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(current));
  } catch (e) {
    // storage blocked: it may notify again today
  }
}
