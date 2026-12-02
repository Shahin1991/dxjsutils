import { holidayFor } from '../utils/uaeHolidays';

describe('UAE public holidays', () => {
  test('the fixed days', () => {
    expect(holidayFor(new Date(2026, 0, 1))).toBe("New Year's Day");
    expect(holidayFor(new Date(2026, 11, 2))).toBe('UAE National Day');
    expect(holidayFor(new Date(2026, 11, 3))).toBe('UAE National Day');
    expect(holidayFor(new Date(2026, 5, 10))).toBeNull();
  });

  test('Eid Al Fitr is the 1st to 3rd of Shawwal', () => {
    // 1 Shawwal 1447 fell on 20 March 2026 (Umm al-Qura)
    expect(holidayFor(new Date(2026, 2, 20))).toBe('Eid Al Fitr');
    expect(holidayFor(new Date(2026, 2, 22))).toBe('Eid Al Fitr');
    expect(holidayFor(new Date(2026, 2, 23))).toBeNull();
  });

  test('the 30th of Ramadan is also a holiday, in years when Ramadan has 30 days', () => {
    // u.ae: "30th of Ramadan if Ramadan has 30 days". Ramadan 1447 had 30 days, Ramadan 1448 begins after a 29-day month.
    expect(holidayFor(new Date(2026, 2, 19))).toBe('Eid Al Fitr');
    expect(holidayFor(new Date(2026, 2, 18))).toBeNull(); // 29 Ramadan
    expect(holidayFor(new Date(2027, 2, 8))).toBeNull(); // 29 Ramadan 1448, a 29-day month
  });

  test('the other Islamic holidays', () => {
    expect(holidayFor(new Date(2026, 4, 26))).toBe('Arafat Day');
    expect(holidayFor(new Date(2026, 4, 27))).toBe('Eid Al Adha');
  });
});
