import { add, differenceInCalendarDays, format, getISOWeek, getDayOfYear, sub } from 'date-fns';

const UNITS = ['years', 'months', 'weeks', 'days'];

// Parses a whole, non-negative amount; blank counts as 0.
function amount(v) {
  if (v === '' || v == null) return 0;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

// Adds or subtracts calendar years/months/weeks/days. Month ends clamp (31 Jan + 1 month = 28 Feb).
export function shiftDate(startISO, amounts, direction, today = new Date()) {
  const start = new Date(`${startISO}T00:00:00`);
  if (!startISO || isNaN(start)) return { error: 'Pick a start date' };
  const duration = {};
  for (const u of UNITS) {
    const n = amount(amounts[u]);
    if (isNaN(n)) return { error: 'Amounts must be whole numbers, zero or more' };
    duration[u] = n;
  }
  const date = (direction === 'subtract' ? sub : add)(start, duration);
  if (isNaN(date) || date.getFullYear() < 1 || date.getFullYear() > 9999) return { error: 'That date is out of range' };
  const away = differenceInCalendarDays(date, today);
  return {
    date,
    iso: format(date, 'yyyy-MM-dd'),
    weekday: format(date, 'EEEE'),
    pretty: format(date, 'd MMMM yyyy'),
    dayOfYear: getDayOfYear(date),
    isoWeek: getISOWeek(date),
    relative: away === 0 ? 'today' : away > 0 ? `in ${away} day${away === 1 ? '' : 's'}` : `${-away} day${away === -1 ? '' : 's'} ago`,
  };
}
