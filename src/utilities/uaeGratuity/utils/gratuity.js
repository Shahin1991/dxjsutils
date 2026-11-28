// UAE end-of-service gratuity for full-time foreign workers in the private sector, following
// Article 51 of Federal Decree-Law No. 33 of 2021 on the Regulation of Labour Relations:
//   (2) one year of continuous service or more: 21 days' Basic Salary for each of the first five
//       years, 30 days' for each year after that;
//   (3) part of a year is paid in proportion, once the first year is complete;
//   (4) days of absence without pay are not counted in the length of service;
//   (5) the last Basic Salary is used;
//   (6) the total may not exceed two years' Remuneration (basic salary plus allowances).
// The law does not say how one day's pay is worked out, so the basis is a choice the caller makes.
import { addDays, addYears, differenceInCalendarDays } from 'date-fns';

export const FIRST_TIER_YEARS = 5;
export const FIRST_TIER_DAYS = 21;
export const LATER_DAYS = 30;
export const CAP_MONTHS = 24;

export const DAY_BASES = {
  month30: { label: 'Monthly basic ÷ 30', perDay: (basic) => basic / 30 },
  year365: { label: 'Monthly basic × 12 ÷ 365', perDay: (basic) => (basic * 12) / 365 },
};

export function parseDate(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

export function parseAmount(text) {
  const s = String(text ?? '').replace(/[,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

const fils = (n) => Math.round(n * 100);

// inputs: { start, lastDay, basic, total, unpaidDays, dayBasis } as typed (strings).
// Returns { error } or the calculation, with amounts in fils (1/100 dirham) to keep sums exact.
export function calculateGratuity(inputs) {
  const start = parseDate(inputs.start);
  const lastDay = parseDate(inputs.lastDay);
  if (!start) return { error: 'Enter the date you started work.' };
  if (!lastDay) return { error: 'Enter your last working day.' };
  if (lastDay < start) return { error: 'The last working day is before the start date.' };
  const basic = parseAmount(inputs.basic);
  if (basic === null || basic <= 0) return { error: 'Enter your monthly basic salary, without allowances.' };
  const totalText = String(inputs.total ?? '').trim();
  const total = totalText ? parseAmount(totalText) : basic;
  if (total === null) return { error: 'Total monthly pay must be a number, or leave it empty.' };
  if (total < basic) return { error: 'Total monthly pay includes the basic salary, so it cannot be less than it.' };
  const unpaidText = String(inputs.unpaidDays ?? '').trim();
  const unpaid = unpaidText ? Number(unpaidText) : 0;
  if (!Number.isInteger(unpaid) || unpaid < 0) return { error: 'Unpaid days must be a whole number of days.' };

  const servedDays = differenceInCalendarDays(lastDay, start) + 1; // the last day counts
  if (unpaid >= servedDays) return { error: 'There are more unpaid days than days of service.' };
  // Leaving out unpaid days moves the end of counted service earlier by that many days.
  const end = addDays(lastDay, 1 - unpaid); // first day after counted service

  const basis = DAY_BASES[inputs.dayBasis] || DAY_BASES.month30;
  const dayPay = basis.perDay(basic);

  const years = [];
  for (let n = 0; ; n += 1) {
    const from = addYears(start, n);
    if (from >= end) break;
    const next = addYears(start, n + 1);
    const full = next <= end;
    const share = full ? 1 : differenceInCalendarDays(end, from) / differenceInCalendarDays(next, from);
    const rate = n < FIRST_TIER_YEARS ? FIRST_TIER_DAYS : LATER_DAYS;
    const payDays = share * rate;
    years.push({
      n: n + 1, from, to: addDays(full ? next : end, -1), days: differenceInCalendarDays(full ? next : end, from),
      full, share, rate, payDays, amount: fils(payDays * dayPay),
    });
  }

  const countedDays = servedDays - unpaid;
  const fullYears = years.filter((y) => y.full).length;
  const extraDays = years.length && !years[years.length - 1].full ? years[years.length - 1].days : 0;
  const base = { servedDays, unpaid, countedDays, fullYears, extraDays, basic, total, dayPay, dayBasis: basis.label };
  if (fullYears < 1) return { ...base, eligible: false, years, payDays: 0, uncapped: 0, cap: fils(total * CAP_MONTHS), capped: false, amount: 0 };

  const payDays = years.reduce((s, y) => s + y.payDays, 0);
  const uncapped = years.reduce((s, y) => s + y.amount, 0);
  const cap = fils(total * CAP_MONTHS);
  return { ...base, eligible: true, years, payDays, uncapped, cap, capped: uncapped > cap, amount: Math.min(uncapped, cap) };
}

export function formatAed(filsAmount) {
  return `AED ${(filsAmount / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
