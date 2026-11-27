import { moneyToInput } from '../../expenseManager/utils/money';
import { actionDate, shiftDays } from './schedule';

// iCalendar (RFC 5545) export, so the user's own calendar app does the reminding when dxjsutils is closed.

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

// Repeats as an RRULE. Days 29–31 use "that day, or the last day of a shorter month", because the RFC
// says impossible dates such as 31 February are skipped, which would silently drop short months.
export function rrule(schedule) {
  const { unit, every, start, end } = schedule;
  if (unit === 'once') return null;
  const parts = [`FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[unit]}`];
  if (every > 1) parts.push(`INTERVAL=${every}`);
  const [, month, day] = start.split('-').map(Number);
  if (unit === 'month' && day > 28) {
    const days = [];
    for (let d = 28; d <= day; d += 1) days.push(d);
    parts.push(`BYMONTHDAY=${days.join(',')}`, 'BYSETPOS=-1');
  }
  if (unit === 'year' && month === 2 && day === 29) parts.push('BYMONTH=2', 'BYMONTHDAY=28,29', 'BYSETPOS=-1');
  if (end) parts.push(`UNTIL=${icsDate(end)}`);
  return parts.join(';');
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
  return `${item.name} expires`;
}

function alarm(trigger, text) {
  return ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(text)}`, `TRIGGER:${trigger}`, 'END:VALARM'];
}

function event(item, stamp) {
  // The event sits on the day to act: for a free trial that's the day before the first charge.
  // It starts at the first date, not the next unpaid one, so marking something paid never changes the file.
  const date = actionDate(item, item.schedule.start);
  const title = summary(item);
  const rule = rrule(item.schedule);
  const lines = [
    'BEGIN:VEVENT',
    `UID:${item.id}@dxjsutils`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(date)}`,
    `DTEND;VALUE=DATE:${icsDate(shiftDays(date, 1))}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText([item.notes, 'Added from dxjsutils Due Dates.'].filter(Boolean).join('\n'))}`,
    'TRANSP:TRANSPARENT',
  ];
  if (rule) lines.push(`RRULE:${rule}`);
  if (item.leadDays > 0) lines.push(...alarm(alarmTrigger(item.leadDays), `${title}: in ${item.leadDays} day${item.leadDays === 1 ? '' : 's'}`));
  lines.push(...alarm(alarmTrigger(0), `${title}: today`), 'END:VEVENT');
  return lines;
}

const utcStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// The whole calendar: every item that isn't archived.
export function buildIcs(state, at = new Date()) {
  const stamp = utcStamp(at);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//dxjsutils//Due Dates//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Due dates'];
  state.items.filter((i) => !i.archived).forEach((item) => lines.push(...event(item, stamp)));
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

// Changes whenever the exported calendar would change, so the app can say "your calendar is out of date".
export function fingerprint(state) {
  const text = buildIcs(state, new Date(0));
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
