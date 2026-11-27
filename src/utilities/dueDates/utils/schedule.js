import { addDays, addMonths, addYears, differenceInCalendarDays, differenceInCalendarMonths, differenceInCalendarYears, format } from 'date-fns';
import { holidayFor } from '../../../utils/uaeHolidays';
import { parseDate, toISO } from '../../workingDays/utils/workdays';

// Pure date logic. Every date is a local "YYYY-MM-DD" string, so a due date never moves with the time zone,
// and strings compare correctly with < and >.
export const UNITS = ['once', 'day', 'week', 'month', 'year'];

export function today(now = new Date()) {
  return toISO(now);
}

export const isDate = (s) => typeof s === 'string' && parseDate(s) !== null;
export const shiftDays = (iso, n) => toISO(addDays(parseDate(iso), n));
export const daysFrom = (from, to) => differenceInCalendarDays(parseDate(to), parseDate(from));

// The k-th due date (k = 0 is the start). Always counted from the start, never from the previous date,
// so a bill on the 31st is due 31 Jan, 28 Feb, 31 Mar rather than sticking at the 28th.
export function occurrence({ start, unit, every }, k) {
  if (unit === 'once') return k === 0 ? start : null;
  const d = parseDate(start);
  const n = k * every;
  if (unit === 'day') return toISO(addDays(d, n));
  if (unit === 'week') return toISO(addDays(d, 7 * n));
  if (unit === 'month') return toISO(addMonths(d, n));
  return toISO(addYears(d, n));
}

// Index of the first occurrence after `date` (all of them when date is null).
export function indexAfter(schedule, date) {
  if (!date || date < schedule.start) return 0;
  if (schedule.unit === 'once') return 1;
  const a = parseDate(schedule.start);
  const b = parseDate(date);
  const span = {
    day: differenceInCalendarDays(b, a),
    week: Math.floor(differenceInCalendarDays(b, a) / 7),
    month: differenceInCalendarMonths(b, a),
    year: differenceInCalendarYears(b, a),
  }[schedule.unit];
  // Start one step early so month-end clamping can never make us skip past the answer.
  let k = Math.max(0, Math.floor(span / schedule.every) - 1);
  while (occurrence(schedule, k) <= date) k += 1;
  return k;
}

const withinEnd = (schedule, d) => d !== null && (!schedule.end || d <= schedule.end);

// The next date that hasn't been marked done, or null when the item has run its course.
export function nextDue(item) {
  const d = occurrence(item.schedule, indexAfter(item.schedule, item.paidThrough));
  return withinEnd(item.schedule, d) ? d : null;
}

// The day the user has to act: the day before a free trial turns into a charge, otherwise the due date.
export const actionDate = (item, due) => (item.kind === 'trial' ? shiftDays(due, -1) : due);

// 'archived' | 'finished' | 'overdue' | 'dueSoon' | 'upcoming'
export function status(item, now) {
  if (item.archived) return 'archived';
  const due = nextDue(item);
  if (!due) return 'finished';
  const act = actionDate(item, due);
  if (act < now) return 'overdue';
  if (shiftDays(act, -item.leadDays) <= now) return 'dueSoon';
  return 'upcoming';
}

// How many unhandled dates are already past (capped, for a daily item left alone for years).
export function missedCount(item, now) {
  const s = item.schedule;
  let k = indexAfter(s, item.paidThrough);
  let n = 0;
  for (;;) {
    const d = occurrence(s, k);
    if (!withinEnd(s, d) || actionDate(item, d) >= now || n >= 999) return n;
    n += 1;
    k += 1;
  }
}

// When a date falls on a weekend or UAE public holiday, the working day before it, and why.
export function payBy(date, { shift, weekend }) {
  let d = parseDate(date);
  let reason = null;
  if (!shift) return { date, reason };
  for (let i = 0; i < 14; i += 1) {
    const holiday = holidayFor(d);
    if (!weekend.includes(d.getDay()) && !holiday) break;
    reason = reason || holiday || 'weekend';
    d = addDays(d, -1);
  }
  return { date: toISO(d), reason };
}

// An amount in minor units spread over a year. One-off items have no yearly cost.
export function yearlyCost(item) {
  const { unit, every } = item.schedule;
  if (!item.amount || unit === 'once') return 0;
  const perYear = { day: 365.25, week: 365.25 / 7, month: 12, year: 1 }[unit];
  return Math.round((item.amount * perYear) / every);
}

export function dayPhrase(now, date) {
  const n = daysFrom(now, date);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

// "Mon 30 Nov", with the year added when it isn't this year.
export function formatDay(date, now) {
  return format(parseDate(date), date.slice(0, 4) === now.slice(0, 4) ? 'EEE d MMM' : 'EEE d MMM yyyy');
}

export function formatDate(date) {
  return format(parseDate(date), 'd MMM yyyy');
}

export function repeatText({ unit, every, end }) {
  if (unit === 'once') return "Doesn't repeat";
  const names = { day: ['day', 'days'], week: ['week', 'weeks'], month: ['month', 'months'], year: ['year', 'years'] }[unit];
  const base = every === 1 ? `Every ${names[0]}` : `Every ${every} ${names[1]}`;
  return end ? `${base} until ${formatDate(end)}` : base;
}
