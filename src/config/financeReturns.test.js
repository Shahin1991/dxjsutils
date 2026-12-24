import { CALCULATORS, defaultValues, parseDatedFlows, runCalculator } from '../utilities/financeCalculator/utils/calculators';

const run = (id, over) => {
  const c = CALCULATORS.find((x) => x.id === id);
  return runCalculator(c, { ...defaultValues(c), ...over });
};
const first = (r) => r.rows[0].value;

// Answers you can check in your head. financejs got most of these wrong or gave up.
test.each([5, 8, 10, 12, 20, 50, 1500, 0, -50, -99])('a single payment a year later returns exactly %s%%', (pct) => {
  expect(first(run('irr', { initial: '-100', flows: String(100 + pct) }))).toBeCloseTo(pct, 8);
  expect(first(run('xirr', { flows: `2023-01-01, -100\n2024-01-01, ${100 + pct}` }))).toBeCloseTo(pct, 8);
});

test('a long run of payments still has a return', () => {
  // 100 a year for 200 years on 1,000: very nearly a perpetuity, 10%
  expect(first(run('irr', { initial: '-1000', flows: Array(200).fill('100').join(' ') }))).toBeCloseTo(10, 5);
});

test('borrowing first gives the same rate as lending first', () => {
  expect(first(run('irr', { initial: '1000', flows: '-1100' }))).toBeCloseTo(10, 8);
});

test('flows that change direction twice can have two answers, and both are shown', () => {
  // -100, 230, -132 is zero at 10% and at 20%
  const r = run('irr', { initial: '-100', flows: '230, -132' });
  expect(first(r)).toBeCloseTo(10, 6);
  expect(r.rows[1].value).toMatch(/^20\.00%/);
});

test('the order of the dated lines does not matter', () => {
  expect(first(run('xirr', { flows: '2024-01-01, 1100\n2023-01-01, -1000' }))).toBeCloseTo(10, 8);
  expect(run('xirr', { flows: '2024-01-01, 1100\n2024-01-01, -1000' }).error).toMatch(/two different dates/);
});

test('dates that do not exist are refused', () => {
  expect(() => parseDatedFlows('2024-02-30, -1000\n2024-08-01, 1200')).toThrow(/invalid date/);
  expect(parseDatedFlows('2024-02-29, -1000\n2024-08-01, 1200').amounts).toEqual([-1000, 1200]);
});

test.each([['25, 25', 2], ['25, 25, 10', 2], ['50, 0', 1], ['20, 20, 20', 2.5], ['20', 2.5]])('50 is paid back by %s after %s years', (flows, years) => {
  expect(first(run('payback', { initial: '-50', flows }))).toBeCloseTo(years, 10);
});
test.each(['10, 10', '0', '-5'])('50 is never paid back by %s', (flows) => {
  expect(run('payback', { initial: '-50', flows }).error).toMatch(/never paid back/);
});

test('WACC keeps its second decimal', () => {
  expect(first(run('wacc', { ke: '6.25' }))).toBeCloseTo(5.05, 8);
});
