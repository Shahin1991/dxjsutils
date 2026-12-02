import { CALCULATORS, defaultValues, runCalculator } from '../utilities/financeCalculator/utils/calculators';

const run = (over) => {
  const c = CALCULATORS.find((x) => x.id === 'flat-rate');
  return runCalculator(c, { ...defaultValues(c), ...over });
};
const val = (r, label) => r.rows.find((x) => x.label === label).value;

describe('flat rate to reducing-balance rate', () => {
  // Worked example, by hand: 100,000 at 5% flat for 5 years = 25,000 interest, 125,000 / 60 = 2,083.33 a month.
  // The reducing-balance rate with that payment, found by trial, is 9.154% a year.
  const r = run({ amount: '100000', rate: '5', term: '5', unit: 'years', direction: 'flat' });

  test('monthly payment and interest follow the flat-rate rule', () => {
    expect(val(r, 'Monthly payment')).toBeCloseTo(2083.33, 2);
    expect(val(r, 'Total interest')).toBeCloseTo(25000, 2);
  });

  test('the reducing-balance rate is much higher than the flat rate suggests', () => {
    expect(val(r, 'Equivalent reducing-balance rate')).toBeCloseTo(9.154, 2);
  });

  test('the schedule at that rate ends at zero, so the rate really repays the loan', () => {
    expect(r.table.rows).toHaveLength(60);
    expect(r.table.rows[59][4]).toBeCloseTo(0, 4);
    expect(r.table.rows[0][1]).toBeCloseTo(2083.33, 2);
  });

  test('a reducing-balance rate gives the flat rate that costs the same', () => {
    const back = run({ amount: '100000', rate: '9.154', term: '5', direction: 'reducing' });
    expect(val(back, 'Equivalent flat rate')).toBeCloseTo(5, 2);
    expect(val(back, 'Monthly payment')).toBeCloseTo(2083.33, 0);
  });

  test('a zero rate costs nothing extra', () => {
    const zero = run({ amount: '1200', rate: '0', term: '12', unit: 'months' });
    expect(val(zero, 'Monthly payment')).toBe(100);
    expect(val(zero, 'Equivalent reducing-balance rate')).toBe(0);
  });

  test('bad input gets a plain message', () => {
    expect(run({ amount: '0' }).error).toMatch(/Loan amount/);
    expect(run({ rate: '-1' }).error).toMatch(/negative/);
    expect(run({ term: '1.5', unit: 'months' }).error).toMatch(/whole number/);
  });
});
