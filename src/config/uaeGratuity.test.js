import { calculateGratuity, formatAed } from '../utilities/uaeGratuity/utils/gratuity';

const base = { start: '2019-03-01', lastDay: '2026-08-31', basic: '10000', total: '', unpaidDays: '', dayBasis: 'month30' };
const calc = (over) => calculateGratuity({ ...base, ...over });

test('21 days a year for the first five years, 30 after, and part years in proportion', () => {
  const r = calc();
  expect(r.eligible).toBe(true);
  expect(r.fullYears).toBe(7);
  expect(r.extraDays).toBe(184); // 1 Mar to 31 Aug 2026
  expect(r.years.map((y) => y.rate)).toEqual([21, 21, 21, 21, 21, 30, 30, 30]);
  expect(r.years.slice(0, 5).every((y) => y.amount === 700000)).toBe(true);
  expect(r.years[7]).toMatchObject({ full: false, days: 184, amount: 504110 });
  expect(r.payDays).toBeCloseTo(180.123, 3);
  expect(formatAed(r.amount)).toBe('AED 60,041.10');
  expect(r.capped).toBe(false);
});

test('exactly five years is 105 days of pay; the last day counts as service', () => {
  const r = calc({ lastDay: '2024-02-29' });
  expect(r.fullYears).toBe(5);
  expect(r.extraDays).toBe(0);
  expect(r.amount).toBe(3500000);
});

test('nothing is due before one full year, and unpaid absence is not counted', () => {
  expect(calc({ start: '2024-01-01', lastDay: '2024-12-30' }).eligible).toBe(false);
  const year = calc({ start: '2024-01-01', lastDay: '2024-12-31' });
  expect(year.eligible).toBe(true);
  expect(year.amount).toBe(700000);
  const absent = calc({ start: '2024-01-01', lastDay: '2024-12-31', unpaidDays: '1' });
  expect(absent).toMatchObject({ eligible: false, countedDays: 365, amount: 0 });
  // Unpaid days shorten the last part year.
  expect(calc({ unpaidDays: '10' }).years[7].days).toBe(174);
});

test('the total is limited to two years of pay, including allowances when given', () => {
  const long = calc({ start: '1995-01-01', lastDay: '2024-12-31' }); // 30 years: 105 + 25 × 30 = 855 days
  expect(long.payDays).toBeCloseTo(855, 6);
  expect(long.uncapped).toBe(28500000);
  expect(long).toMatchObject({ capped: true, cap: 24000000, amount: 24000000 });
  const withAllowances = calc({ start: '1995-01-01', lastDay: '2024-12-31', total: '15,000' });
  expect(withAllowances).toMatchObject({ capped: false, amount: 28500000 });
});

test('one day of pay can be monthly ÷ 30 or yearly ÷ 365', () => {
  const r = calc({ start: '2024-01-01', lastDay: '2024-12-31', dayBasis: 'year365' });
  expect(r.dayPay).toBeCloseTo(328.767, 3);
  expect(formatAed(r.amount)).toBe('AED 6,904.11');
});

test('a start on 29 February has a service year ending on 28 February', () => {
  const r = calc({ start: '2020-02-29', lastDay: '2021-02-27' });
  expect(r.eligible).toBe(true);
  expect(r.years[0].full).toBe(true);
});

test('bad input gives a clear message', () => {
  expect(calc({ start: '' }).error).toMatch(/started/);
  expect(calc({ lastDay: '2018-01-01' }).error).toMatch(/before the start/);
  expect(calc({ basic: 'ten' }).error).toMatch(/basic salary/);
  expect(calc({ basic: '0' }).error).toMatch(/basic salary/);
  expect(calc({ total: '5000' }).error).toMatch(/cannot be less/);
  expect(calc({ unpaidDays: '2.5' }).error).toMatch(/whole number/);
  expect(calc({ start: '2024-01-01', lastDay: '2024-01-10', unpaidDays: '10' }).error).toMatch(/more unpaid days/);
  expect(calc({ start: '2023-02-30' }).error).toMatch(/started/);
});
