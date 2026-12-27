import { CURRENCIES, formatMoney, moneyToInput, parseMoney } from '../../expenseManager/utils/money';
import { UNITS, actionDate, dayPhrase, formatDate, formatDay, isDate, missedCount, nextDue, payBy, shiftDays, status, today, yearlyCost } from './schedule';

export const VERSION = 1;

// Defaults for a new item of each kind. A free trial's date is when the first charge happens.
export const KINDS = {
  bill: { label: 'Bill', unit: 'month', leadDays: 3, category: 'Utilities', name: 'DEWA electricity', dateLabel: 'Next due date' },
  subscription: { label: 'Subscription', unit: 'month', leadDays: 3, category: 'Subscriptions', name: 'Netflix', dateLabel: 'Next charge date' },
  trial: { label: 'Free trial', unit: 'once', leadDays: 3, category: 'Subscriptions', name: 'Music app free trial', dateLabel: 'Trial ends (first charge)' },
  renewal: { label: 'Renewal', unit: 'year', leadDays: 30, category: 'Documents', name: 'Passport (Sara)', dateLabel: 'Expiry date' },
};
export const CATEGORIES = ['Housing', 'Utilities', 'Phone & internet', 'Subscriptions', 'Insurance', 'Loans & cards', 'Transport', 'Documents', 'Health', 'Education', 'Other'];
export const MAX_LEAD_DAYS = 730;

const ID = /^dd-[a-z0-9-]{4,40}$/;
const newId = () => `dd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const emptyState = () => ({
  version: VERSION,
  settings: { currency: 'AED', shift: false, weekend: [6, 0], notify: false },
  items: [],
  lastExport: null,
});

export const activeItems = (state, now) => state.items.filter((i) => !['archived', 'finished'].includes(status(i, now)));

// ---- Form ----

export function blankForm(kind, state) {
  const k = KINDS[kind];
  return { id: null, kind, name: '', amount: '', currency: state.settings.currency, start: today(), unit: k.unit, every: '1', end: '', leadDays: String(k.leadDays), category: k.category, notes: '' };
}

// A new item's kind brings its own defaults; an existing item keeps what the user set.
export function changeKind(form, kind) {
  if (form.id) return { ...form, kind, unit: kind === 'trial' ? 'once' : form.unit };
  const k = KINDS[kind];
  return { ...form, kind, unit: k.unit, leadDays: String(k.leadDays), category: k.category };
}

export function itemToForm(item) {
  const s = item.schedule;
  return {
    id: item.id,
    kind: item.kind,
    name: item.name,
    amount: item.amount ? moneyToInput(item.amount, item.currency) : '',
    currency: item.currency,
    start: s.start,
    unit: s.unit,
    every: String(s.every),
    end: s.end || '',
    leadDays: String(item.leadDays),
    category: item.category,
    notes: item.notes,
  };
}

const wholeNumber = (text) => (/^\d{1,4}$/.test(String(text).trim()) ? Number(text) : NaN);

// Returns { item } or { error }. Editing keeps the item's history and progress.
export function formToItem(form, existing) {
  const name = form.name.trim();
  if (!name) return { error: 'Give it a name, like "Car insurance".' };
  if (name.length > 120) return { error: 'Keep the name under 120 characters.' };
  if (!KINDS[form.kind]) return { error: 'Choose what kind of item this is.' };
  if (!CURRENCIES.includes(form.currency)) return { error: 'Choose a currency.' };

  let amount = null;
  if (form.amount.trim()) {
    const parsed = parseMoney(form.amount, form.currency);
    if (parsed.error) return { error: parsed.error };
    if (parsed.value === 0) return { error: 'Enter an amount above zero, or leave it blank.' };
    amount = parsed.value;
  }

  if (!isDate(form.start)) return { error: `Enter the ${KINDS[form.kind].dateLabel.toLowerCase()}.` };
  const unit = form.kind === 'trial' ? 'once' : form.unit;
  if (!UNITS.includes(unit)) return { error: 'Choose how often it repeats.' };
  let every = 1;
  let end = null;
  if (unit !== 'once') {
    every = wholeNumber(form.every);
    if (!(every >= 1 && every <= 999)) return { error: 'Repeat every 1 to 999 days, weeks, months or years.' };
    if (form.end) {
      if (!isDate(form.end)) return { error: 'Enter a valid end date, or leave it blank.' };
      if (form.end < form.start) return { error: 'The end date is before the first date.' };
      end = form.end;
    }
  }
  const leadDays = wholeNumber(form.leadDays);
  if (!(leadDays >= 0 && leadDays <= MAX_LEAD_DAYS)) return { error: `Warn between 0 and ${MAX_LEAD_DAYS} days before.` };
  if (!CATEGORIES.includes(form.category)) return { error: 'Choose a category.' };

  const base = existing || { id: newId(), paidThrough: null, history: [], archived: false, lastNotified: null };
  return {
    item: {
      ...base,
      name,
      kind: form.kind,
      amount,
      currency: form.currency,
      schedule: { start: form.start, unit, every, end },
      leadDays,
      category: form.category,
      notes: form.notes.trim(),
    },
  };
}

// ---- State changes (all return a new state) ----

export function saveItem(state, item) {
  const exists = state.items.some((i) => i.id === item.id);
  return { ...state, items: exists ? state.items.map((i) => (i.id === item.id ? item : i)) : [...state.items, item] };
}

export const removeItem = (state, id) => ({ ...state, items: state.items.filter((i) => i.id !== id) });

// Paid, skipped or renewed: the item moves on to its next date and the history says what happened.
export function markDone(item, how, now) {
  const due = nextDue(item);
  if (!due) return item;
  return { ...item, paidThrough: due, history: [...item.history, { due, on: now, how, amount: how === 'skipped' ? null : item.amount }] };
}

// A free trial ends one of two ways: cancelled in time, or kept and now a monthly subscription.
export function resolveTrial(item, kept, now) {
  const due = nextDue(item) || item.schedule.start;
  if (!kept) return { ...item, archived: true, paidThrough: due, history: [...item.history, { due, on: now, how: 'cancelled', amount: null }] };
  return {
    ...item,
    kind: 'subscription',
    schedule: { start: due, unit: 'month', every: 1, end: null },
    // Once the trial date has passed, the first charge has already happened.
    paidThrough: due <= now ? due : null,
    history: [...item.history, { due, on: now, how: 'kept', amount: due <= now ? item.amount : null }],
  };
}

export function markNotified(state, ids, now) {
  return { ...state, items: state.items.map((i) => (ids.includes(i.id) ? { ...i, lastNotified: now } : i)) };
}

// ---- Views ----

// Active items in the four Upcoming groups, each sorted by the day to act.
export function upcomingGroups(state, now) {
  const groups = { overdue: [], dueSoon: [], next30: [], later: [] };
  const horizon = shiftDays(now, 30);
  activeItems(state, now).forEach((item) => {
    const due = nextDue(item);
    const act = actionDate(item, due);
    const s = status(item, now);
    const key = s === 'upcoming' ? (act <= horizon ? 'next30' : 'later') : s;
    groups[key].push({ item, due, act });
  });
  Object.values(groups).forEach((list) => list.sort((a, b) => (a.act < b.act ? -1 : a.act > b.act ? 1 : a.item.name.localeCompare(b.item.name))));
  return groups;
}

// One plain sentence about when to act, used in lists and notifications.
export function describeWhen(item, now, settings) {
  const due = nextDue(item);
  if (!due) return item.archived ? 'Archived' : 'Finished: no more dates';
  const act = actionDate(item, due);
  const overdue = act < now;
  const when = (d) => `${formatDay(d, now)} (${dayPhrase(now, d)})`;

  // Dates from My Records can mean anything, so they use the name the user gave the field.
  if (item.source) return `${item.label}: ${overdue ? 'was ' : ''}${when(due)}`;

  if (item.kind === 'trial') {
    return overdue ? `Trial ended ${formatDate(due)}. Did you cancel it?` : `Cancel by ${when(act)}. First charge ${formatDate(due)}.`;
  }
  if (item.kind === 'renewal') return overdue ? `Expired ${when(due)}` : `Expires ${when(due)}`;

  if (overdue) {
    const missed = missedCount(item, now);
    return `Was due ${when(due)}${missed > 1 ? `, and ${missed - 1} more since` : ''}`;
  }
  const text = `${item.kind === 'bill' ? 'Due' : 'Renews'} ${when(due)}`;
  if (item.kind !== 'bill') return text;
  const by = payBy(due, settings);
  return by.date === due ? text : `${text}. Pay by ${formatDay(by.date, now)}: the due date is a ${by.reason === 'weekend' ? 'weekend' : `holiday (${by.reason})`}.`;
}

export function reminderText(items, now, settings) {
  if (items.length === 1) return `${items[0].name}: ${describeWhen(items[0], now, settings)}`;
  return `${items.length} items need attention: ${items.map((i) => i.name).join(', ')}`;
}

// Recurring costs per currency. Amounts are never converted between currencies.
export function costSummary(state, now) {
  const rows = activeItems(state, now)
    .map((item) => ({ item, yearly: yearlyCost(item) }))
    .filter((r) => r.yearly > 0)
    .sort((a, b) => b.yearly - a.yearly || a.item.name.localeCompare(b.item.name));
  const totals = {};
  rows.forEach(({ item, yearly }) => {
    totals[item.currency] = (totals[item.currency] || 0) + yearly;
  });
  return { rows, totals };
}

export const amountText = (item) => (item.amount ? formatMoney(item.amount, item.currency) : '');

// ---- Backups ----

function itemProblem(i) {
  if (!i || typeof i !== 'object' || !ID.test(i.id)) return 'bad id';
  if (typeof i.name !== 'string' || !i.name.trim() || !KINDS[i.kind] || !CATEGORIES.includes(i.category) || typeof i.notes !== 'string') return 'bad details';
  if (!(i.amount === null || (Number.isSafeInteger(i.amount) && i.amount > 0)) || !CURRENCIES.includes(i.currency)) return 'bad amount';
  const s = i.schedule;
  if (!s || !isDate(s.start) || !UNITS.includes(s.unit) || !Number.isInteger(s.every) || s.every < 1 || s.every > 999) return 'bad schedule';
  if (!(s.end === null || (isDate(s.end) && s.end >= s.start)) || (i.kind === 'trial' && s.unit !== 'once')) return 'bad schedule';
  if (!Number.isInteger(i.leadDays) || i.leadDays < 0 || i.leadDays > MAX_LEAD_DAYS) return 'bad warning days';
  if (!(i.paidThrough === null || isDate(i.paidThrough)) || !(i.lastNotified === null || isDate(i.lastNotified)) || typeof i.archived !== 'boolean') return 'bad progress';
  if (!Array.isArray(i.history) || !i.history.every((h) => h && isDate(h.due) && isDate(h.on) && typeof h.how === 'string')) return 'bad history';
  return null;
}

export function validateState(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'This is not a Due Dates backup.';
  if (s.version !== VERSION) return 'This backup comes from a different version of Due Dates.';
  const st = s.settings;
  if (!st || !CURRENCIES.includes(st.currency) || typeof st.shift !== 'boolean' || typeof st.notify !== 'boolean' || !Array.isArray(st.weekend) || !st.weekend.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) {
    return 'The settings in this backup are damaged.';
  }
  if (!Array.isArray(s.items)) return 'This is not a Due Dates backup.';
  const e = s.lastExport;
  if (!(e === null || (e && typeof e.at === 'string' && typeof e.fingerprint === 'string' && (e.coveredUntil == null || isDate(e.coveredUntil))))) return 'This is not a Due Dates backup.';
  const ids = new Set();
  for (const i of s.items) {
    const problem = itemProblem(i) || (ids.has(i.id) ? 'duplicate id' : null);
    if (problem) return `The item "${i?.name ?? i?.id ?? '?'}" in this backup is damaged: ${problem}.`;
    ids.add(i.id);
  }
  return null;
}

export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { error: 'This file is not valid JSON.' };
  }
  const error = validateState(data);
  return error ? { error } : { state: data };
}
