import { formatHijri, formatHijriArabic, fromHijri, hijriMonthsSpan, inRange, monthLength, toHijri } from '../utils/hijri';
import {
  CITIES, DEFAULT_SETTINGS, addDays, compassPoint, dayIn, formatCountdown, formatTime, monthTimes, nextPrayer,
  placeFor, qibla, timesFor, timetableCsv,
} from '../utilities/hijriPrayer/utils/prayer';

const ymd = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

test('Gregorian days convert to their Umm al-Qura Hijri dates', () => {
  expect(toHijri(new Date(2026, 10, 28))).toEqual({ year: 1448, month: 6, day: 18 });
  expect(toHijri(new Date(2026, 1, 18))).toEqual({ year: 1447, month: 9, day: 1 }); // 1 Ramadan 1447
  expect(toHijri(new Date(2025, 5, 26))).toEqual({ year: 1447, month: 1, day: 1 }); // Islamic New Year 1447
  expect(formatHijri({ year: 1448, month: 6, day: 18 })).toBe('18 Jumada al-Akhirah 1448 AH');
  expect(formatHijriArabic({ year: 1448, month: 6, day: 18 })).toBe('١٨ جمادى الآخرة ١٤٤٨ هـ');
});

test('Hijri dates convert back, and days that do not exist are refused', () => {
  expect(ymd(fromHijri(1447, 9, 1))).toEqual([2026, 2, 18]);
  expect(ymd(fromHijri(1447, 10, 1))).toEqual([2026, 3, 20]);
  expect(ymd(fromHijri(1343, 1, 1))).toEqual([1924, 8, 2]); // first day of the supported range
  expect(fromHijri(1447, 10, 30)).toBeNull(); // Shawwal 1447 has 29 days
  expect(monthLength(1447, 10)).toBe(29);
  expect(monthLength(1447, 9)).toBe(30);
  expect(fromHijri(1342, 12, 1)).toBeNull();
  expect(fromHijri(1501, 1, 1)).toBeNull();
  expect(fromHijri(1447, 13, 1)).toBeNull();
  expect(fromHijri(1447.5, 1, 1)).toBeNull();
  expect(inRange(toHijri(new Date(1900, 0, 1)))).toBe(false);
});

test('every day over several years goes there and back', () => {
  for (let t = new Date(2020, 0, 1); t.getFullYear() < 2031; t.setDate(t.getDate() + 1)) {
    const h = toHijri(t);
    expect(ymd(fromHijri(h.year, h.month, h.day))).toEqual(ymd(t));
  }
});

test('the Calendar header names the Hijri months a month overlaps', () => {
  expect(hijriMonthsSpan(new Date(2026, 10, 1), new Date(2026, 10, 30))).toBe('Jumada al-Ula – Jumada al-Akhirah 1448 AH');
  expect(hijriMonthsSpan(new Date(2025, 5, 1), new Date(2025, 5, 30))).toBe("Dhu al-Hijjah 1446 – Muharram 1447 AH");
});

test('Dubai prayer times use the UAE method and are shown in UAE time', () => {
  const place = placeFor(DEFAULT_SETTINGS);
  expect(place).toMatchObject({ name: 'Dubai', zone: 'Asia/Dubai' });
  const t = timesFor(place, { y: 2026, m: 11, d: 28 }, DEFAULT_SETTINGS);
  const shown = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, formatTime(v, place.zone)]));
  expect(shown).toEqual({ fajr: '05:24', sunrise: '06:42', dhuhr: '12:10', asr: '15:11', maghrib: '17:31', isha: '18:50' });
  // Hanafi Asr is later; other times stay the same.
  const hanafi = timesFor(place, { y: 2026, m: 11, d: 28 }, { ...DEFAULT_SETTINGS, madhab: 'hanafi' });
  expect(hanafi.asr > t.asr).toBe(true);
  expect(hanafi.dhuhr.getTime()).toBe(t.dhuhr.getTime());
});

test('Umm al-Qura Isha is 90 minutes after sunset, and 120 in Ramadan', () => {
  const s = { ...DEFAULT_SETTINGS, method: 'UmmAlQura' };
  const gap = (m, d, settings = s) => {
    const t = timesFor(placeFor(settings), { y: 2026, m, d }, settings);
    return Math.round((t.isha - t.maghrib) / 60000);
  };
  expect(gap(2, 17)).toBe(90); // 29 Sha'ban 1447
  expect(gap(2, 18)).toBe(120); // 1 Ramadan
  expect(gap(3, 19)).toBe(120); // 30 Ramadan
  expect(gap(3, 20)).toBe(90); // 1 Shawwal
  expect(gap(3, 1, { ...s, method: 'Qatar' })).toBe(90); // the extra time is only Umm al-Qura's
});

test('the next prayer skips sunrise and moves to tomorrow after Isha', () => {
  const place = placeFor(DEFAULT_SETTINGS);
  const at = (h, m) => new Date(Date.UTC(2026, 10, 28, h - 4, m)); // UAE time is UTC+4
  expect(nextPrayer(place, DEFAULT_SETTINGS, at(6, 0)).key).toBe('dhuhr');
  expect(nextPrayer(place, DEFAULT_SETTINGS, at(15, 0)).key).toBe('asr');
  const late = nextPrayer(place, DEFAULT_SETTINGS, at(23, 0));
  expect(late).toMatchObject({ key: 'fajr', day: { y: 2026, m: 11, d: 29 } });
  expect(formatCountdown(late.at - at(23, 0))).toMatch(/^6 h \d+ min$/);
  expect(formatCountdown(59 * 60000 + 1)).toBe('1 h');
  expect(formatCountdown(30000)).toBe('1 min');
});

test('the day is the one at the place, not on this computer', () => {
  const instant = new Date(Date.UTC(2026, 10, 28, 21, 0)); // 01:00 on the 29th in Dubai
  expect(dayIn('Asia/Dubai', instant)).toEqual({ y: 2026, m: 11, d: 29 });
  expect(dayIn('America/New_York', instant)).toEqual({ y: 2026, m: 11, d: 28 });
  expect(addDays({ y: 2026, m: 12, d: 31 }, 1)).toEqual({ y: 2027, m: 1, d: 1 });
});

test('other places need valid coordinates', () => {
  const custom = { ...DEFAULT_SETTINGS, city: 'custom', lat: '51.5072', lng: '-0.1276', zone: 'Europe/London' };
  expect(placeFor(custom)).toMatchObject({ lat: 51.5072, lng: -0.1276, zone: 'Europe/London' });
  expect(placeFor({ ...custom, lat: '' }).error).toBeTruthy();
  expect(placeFor({ ...custom, lat: '91' }).error).toBeTruthy();
  expect(placeFor({ ...custom, lng: 'east' }).error).toBeTruthy();
  const london = timesFor(placeFor(custom), { y: 2026, m: 6, d: 21 }, { ...custom, method: 'MuslimWorldLeague' });
  expect(formatTime(london.dhuhr, 'Europe/London')).toMatch(/^13:0\d$/); // summer time
});

test('Qibla bearings point towards Makkah', () => {
  const dubai = qibla(CITIES.find((c) => c.id === 'dubai'));
  expect(dubai).toBeGreaterThan(255);
  expect(dubai).toBeLessThan(260);
  expect(compassPoint(dubai)).toBe('WSW');
  expect(compassPoint(359)).toBe('N');
});

test('a month timetable has every day and exports as CSV', () => {
  const place = placeFor(DEFAULT_SETTINGS);
  const rows = monthTimes(place, 2026, 2, DEFAULT_SETTINGS);
  expect(rows).toHaveLength(28);
  const csv = timetableCsv(rows, place.zone, (d) => formatHijri(toHijri(new Date(d.y, d.m - 1, d.d)))).split('\r\n');
  expect(csv[0]).toBe('Date,Hijri date,Fajr,Sunrise,Dhuhr,Asr,Maghrib,Isha');
  expect(csv).toHaveLength(29);
  expect(csv[18]).toMatch(/^2026-02-18,1 Ramadan 1447 AH,05:\d\d,06:\d\d,12:\d\d,15:\d\d,18:\d\d,19:\d\d$/);
});
