import { shiftDate } from '../utilities/dateDiffCalculator/utils/shift';

const T = new Date('2026-12-05T00:00:00');
const none = { years: '', months: '', weeks: '', days: '' };

describe('shiftDate', () => {
  test('adds days and reports weekday and distance from today', () => {
    const r = shiftDate('2026-12-05', { ...none, days: '90' }, 'add', T);
    expect(r.iso).toBe('2027-03-05');
    expect(r.weekday).toBe('Friday');
    expect(r.relative).toBe('in 90 days');
  });
  test('subtracts, and mixes units', () => {
    expect(shiftDate('2026-12-05', { ...none, weeks: '2', days: '1' }, 'subtract', T).iso).toBe('2026-11-20');
    expect(shiftDate('2026-12-05', { years: '1', months: '2', weeks: '', days: '' }, 'add', T).iso).toBe('2028-02-05');
  });
  test('month ends clamp', () => {
    expect(shiftDate('2026-01-31', { ...none, months: '1' }, 'add', T).iso).toBe('2026-02-28');
    expect(shiftDate('2028-02-29', { ...none, years: '1' }, 'add', T).iso).toBe('2029-02-28');
  });
  test('rejects bad input', () => {
    expect(shiftDate('', none, 'add', T).error).toBeTruthy();
    expect(shiftDate('2026-12-05', { ...none, days: '-3' }, 'add', T).error).toBeTruthy();
    expect(shiftDate('2026-12-05', { ...none, days: '1.5' }, 'add', T).error).toBeTruthy();
  });
});
