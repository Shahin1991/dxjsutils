import { moneyToInput } from '../../expenseManager/utils/money';
import { actionDate, indexAfter, occurrence, shiftDays } from './schedule';

// iCalendar (RFC 5545) export, so the user's own calendar app does the reminding when Tool Hangar is closed.

const icsDate = (iso) => iso.replace(/-/g, '');

// TEXT values escape backslash, semicolon, comma and line breaks (RFC 5545 §3.3.11).
export function escapeText(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

const utf8Length = (ch) => {
  const cp = ch.codePointAt(0);
  return cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
};

// Lines longer than 75 octets continue on the next line after a single space (§3.1). Never splits a character.
export function foldLine(line) {
  const out = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = utf8Length(ch);
    if (bytes + n > 75) {
      out.push(cur);
      cur = ' ';
      bytes = 1;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n');
}

// Repeats as an RRULE. The app puts a 31st-of-the-month date on the last day of shorter months, and
// 29 February on 28 February in other years: BYMONTHDAY=-1 ("last day") says exactly that. Plain
// BYMONTHDAY=31 would skip short months, because the RFC drops impossible dates, and BYSETPOS (the
// textbook fix for the 29th and 30th) is ignored by some calendar apps, which then show the event on
// several days a month. So the 29th and 30th are written as separate events instead (see expandedDates).
export function rrule(schedule) {
  const { unit, every, start, end } = schedule;
  if (unit === 'once' || needsExpansion(schedule)) return null;
  const parts = [`FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[unit]}`];
  if (every > 1) parts.push(`INTERVAL=${every}`);
  const [, month, day] = start.split('-').map(Number);
  if (unit === 'month' && day === 31) parts.push('BYMONTHDAY=-1');
  if (unit === 'year' && month === 2 && day === 29) parts.push('BYMONTH=2', 'BYMONTHDAY=-1');
  if (end) parts.push(`UNTIL=${icsDate(end)}`);
  return parts.join(';');
}

export const EXPANDED_COUNT = 24;
export const needsExpansion = ({ unit, start }) => unit === 'month' && ['29', '30'].includes(start.slice(8));

// The next dates of a 29th/30th monthly item, from today on. Null for items that use an RRULE.
export function expandedDates(item, now) {
  if (!needsExpansion(item.schedule)) return null;
  const dates = [];
  for (let k = indexAfter(item.schedule, shiftDays(now, -1)); dates.length < EXPANDED_COUNT; k += 1) {
    const d = occurrence(item.schedule, k);
    if (item.schedule.end && d > item.schedule.end) break;
    dates.push(d);
  }
  return dates;
}

// The last date the exported file covers for expanded items, so the app can ask for a fresh export in time.
export function coveredUntil(state, now) {
  const ends = state.items
    .filter((i) => !i.archived)
    .map((i) => expandedDates(i, now))
    .filter((d) => d && d.length === EXPANDED_COUNT)
    .map((d) => d[d.length - 1]);
  return ends.length ? ends.sort()[0] : null;
}

// An all-day event starts at midnight, so 09:00 on the day is +9h and 09:00 n days before is -(n-1)d 15h.
export function alarmTrigger(daysBefore) {
  if (daysBefore === 0) return 'PT9H';
  if (daysBefore === 1) return '-PT15H';
  return `-P${daysBefore - 1}DT15H`;
}

function summary(item) {
  const amount = item.amount ? ` (${item.currency} ${moneyToInput(item.amount, item.currency)})` : '';
  if (item.kind === 'bill') return `Pay ${item.name}${amount}`;
  if (item.kind === 'subscription') return `${item.name} renews${amount}`;
  if (item.kind === 'trial') return `Last day to cancel ${item.name}${amount ? ` before it charges${amount}` : ''}`;
  if (item.source) return `${item.name}: ${item.label}`;
  return `${item.name} expires`;
}

function alarm(trigger, text) {
  return ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(text)}`, `TRIGGER:${trigger}`, 'END:VALARM'];
}

function event(item, stamp, date, uid, rule) {
  const title = summary(item);
  const lines = [
    'BEGIN:VEVENT',
    `UID:${uid}@dxjsutils`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(date)}`,
    `DTEND;VALUE=DATE:${icsDate(shiftDays(date, 1))}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText([item.notes, 'Added from Tool Hangar Due Dates.'].filter(Boolean).join('\n'))}`,
    'TRANSP:TRANSPARENT',
  ];
  if (rule) lines.push(`RRULE:${rule}`);
  if (item.leadDays > 0) lines.push(...alarm(alarmTrigger(item.leadDays), `${title}: in ${item.leadDays} day${item.leadDays === 1 ? '' : 's'}`));
  lines.push(...alarm(alarmTrigger(0), `${title}: today`), 'END:VEVENT');
  return lines;
}

// One repeating event per item, starting at its first date (so marking something paid never changes the
// file), on the day to act: for a free trial that's the day before the first charge.
function itemEvents(item, stamp, now) {
  const dates = expandedDates(item, now);
  if (dates) return dates.flatMap((d) => event(item, stamp, d, `${item.id}-${icsDate(d)}`, null));
  return event(item, stamp, actionDate(item, item.schedule.start), item.id, rrule(item.schedule));
}

const utcStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// The whole calendar: every item that isn't archived.
export function buildIcs(state, now, at = new Date()) {
  const stamp = utcStamp(at);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//dxjsutils//Due Dates//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Due dates'];
  state.items.filter((i) => !i.archived).forEach((item) => lines.push(...itemEvents(item, stamp, now)));
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

// Changes when an item is added, edited, archived or deleted, but not when one is paid, so the app can
// say "your calendar is out of date" only when it really is.
export function fingerprint(state) {
  const text = JSON.stringify(state.items.filter((i) => !i.archived).map((i) => [i.id, i.name, i.kind, i.amount, i.currency, i.schedule, i.leadDays, i.notes, ...(i.source ? [i.label] : [])]));
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
