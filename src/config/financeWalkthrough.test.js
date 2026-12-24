import { CALCULATORS, defaultValues, formatValue, runCalculator } from '../utilities/financeCalculator/utils/calculators';
import { financeSteps } from '../utilities/financeCalculator/utils/walkthrough';

const get = (id, over = {}) => {
  const c = CALCULATORS.find((x) => x.id === id);
  const v = { ...defaultValues(c), ...over };
  return { result: runCalculator(c, v), steps: financeSteps(id, v) };
};
const CASES = [
  ...CALCULATORS.map((c) => [c.id, {}]),
  ['flat-rate', { direction: 'reducing' }], ['flat-rate', { rate: '0' }], ['flat-rate', { rate: '0', direction: 'reducing' }], ['flat-rate', { term: '1', unit: 'months' }],
  ['compound', { years: '0.5' }], ['compound', { rate: '-3' }], ['fv', { years: '2.5' }], ['pv', { rate: '0' }],
  ['npv', { rate: '40' }], ['npv', { initial: '0' }], ['irr', { flows: '100, 200' }], ['irr', { initial: '-100', flows: '230, -132' }], ['irr', { initial: '-100', flows: '100' }],
  ['xirr', { flows: '2024-01-01, 1100\n2023-01-01, -1000' }], ['roi', { earnings: '100' }],
  ['payback', { flows: '20' }], ['payback', { flows: '25, 25' }], ['payback', { flows: '60, 5' }], ['payback', { flows: '40, -10, 30' }],
  ['cagr', { end: '5000' }], ['cagr', { years: '0.5' }], ['rule72', { rate: '100' }], ['inflation', { infl: '12' }], ['wacc', { ke: '6.25' }], ['leverage', { debt: '0' }],
];

test.each(CASES)('%s %j reaches the calculator’s own answer', (id, over) => {
  const { result, steps } = get(id, over);
  expect(steps.length).toBeGreaterThan(2);
  expect(JSON.stringify(steps)).not.toMatch(/undefined|NaN|Infinity|∞|—|-0\.00(?!\d)/);
  const main = id === 'flat-rate' ? result.rows[2] : result.rows[0];
  const answers = steps.filter((s) => s.tone);
  expect(answers).toHaveLength(1);
  expect(answers[0].value.endsWith(formatValue(main.value, main.unit))).toBe(true);
});

test('the average owed really does give the reducing rate', () => {
  // 25,000 interest over 5 years at 9.154% needs an average balance of 54,618
  const { steps } = get('flat-rate');
  const average = Number(steps[2].rows.slice(-1)[0][1].replace(/,/g, ''));
  expect((25000 / average / 5) * 100).toBeCloseTo(9.154, 2);
  expect(steps[4].rows[1][1]).toBe('2,083.33 a month');
});

test('payback shows only the years it needs', () => {
  expect(get('payback').steps[1].rows.map((r) => r[2])).toEqual(['40.00 still to come', '27.00 still to come', '11.00 still to come', 'paid back']);
});

test('no steps when there is no answer', () => {
  expect(get('irr', { flows: 'x' }).steps).toBeNull();
  expect(get('payback', { flows: '1, 1' }).steps).toBeNull();
  expect(get('inflation', { infl: '-100' }).steps).toBeNull();
  expect(get('fv', { years: '0' }).steps).toBeNull();
});
