import { CITIES, DEFAULT_SETTINGS, METHODS, PRAYERS, UAE_ZONE, formatTime, rawTimes, timesFor } from '../utilities/hijriPrayer/utils/prayer';
import { noonShift, prayerSteps, sunHeight } from '../utilities/hijriPrayer/utils/walkthrough';

const dubai = { ...CITIES[1], zone: UAE_ZONE };
const london = { name: 'London', lat: 51.5072, lng: -0.1276, zone: 'Europe/London' };
const day = { y: 2026, m: 11, d: 28 };
const DAYS = [{ y: 2026, m: 3, d: 20 }, { y: 2026, m: 6, d: 21 }, { y: 2026, m: 9, d: 23 }, { y: 2026, m: 12, d: 21 }];
const step = (steps, start) => steps.find((s) => s.title.startsWith(start));
const text = (steps) => steps.map((s) => [s.title, s.text, s.value, ...(s.rows || []).flat()].join(' ')).join('\n');

test.each(METHODS.map((m) => [m.id]))('%s: at each time the sun really is where the step says, by a separate formula', (method) => {
  DAYS.forEach((d) => {
    const { rules, times } = rawTimes(dubai, d, { ...DEFAULT_SETTINGS, method });
    expect(sunHeight(dubai, times.sunrise)).toBeCloseTo(-0.83, 1);
    // Moonsighting Committee has its own seasonal rule, so its Fajr and Isha are not held to the angle.
    if (method !== 'MoonsightingCommittee') {
      expect(Math.abs(sunHeight(dubai, times.fajr) + rules.fajrAngle)).toBeLessThan(0.05);
      if (!rules.ishaInterval) expect(Math.abs(sunHeight(dubai, times.isha) + rules.ishaAngle)).toBeLessThan(0.05);
    }
    expect(Math.abs(sunHeight(dubai, times.maghrib) + (rules.maghribAngle || 0.833))).toBeLessThan(0.05);
    const noon = sunHeight(dubai, times.dhuhr);
    [-10, 10].forEach((m) => expect(sunHeight(dubai, new Date(times.dhuhr.getTime() + m * 60000))).toBeLessThan(noon));
  });
});

test.each([['shafi', 1], ['hanafi', 2]])('Asr (%s): the shadow has grown by %d times the height', (madhab, times) => {
  DAYS.forEach((d) => {
    const raw = rawTimes(dubai, d, { ...DEFAULT_SETTINGS, madhab }).times;
    const shadow = (t) => 1 / Math.tan((sunHeight(dubai, t) * Math.PI) / 180);
    expect(Math.abs(shadow(raw.asr) - shadow(raw.dhuhr) - times)).toBeLessThan(0.02);
  });
});

test.each(METHODS.map((m) => [m.id]))('%s: exact time, plus the minutes, rounded, is the time shown', (method) => {
  [dubai, london].forEach((place) => DAYS.forEach((d) => {
    const s = { ...DEFAULT_SETTINGS, method };
    const { rules, times } = rawTimes(place, d, s);
    const shown = timesFor(place, d, s);
    PRAYERS.forEach(({ key }) => {
      const late = shown[key] - (times[key].getTime() + rules.added[key] * 60000);
      expect(late).toBeGreaterThanOrEqual(rules.roundUp ? 0 : -30000);
      expect(late).toBeLessThanOrEqual(rules.roundUp ? 60000 : 30000);
    });
  }));
});

test('the last step ends at the same times the tool shows', () => {
  const steps = prayerSteps(dubai, day, DEFAULT_SETTINGS);
  const t = timesFor(dubai, day, DEFAULT_SETTINGS);
  expect(steps[steps.length - 1].rows.map((r) => r[2])).toEqual(PRAYERS.map((p) => `→ ${formatTime(t[p.key], UAE_ZONE)}`));
  expect(steps).toHaveLength(7);
});

test('noon is explained by the place and the date', () => {
  const s = noonShift(dubai, rawTimes(dubai, day, DEFAULT_SETTINGS).times.dhuhr);
  expect(s.line).toBe(60);
  expect(s.position).toBeCloseTo(18.9, 1);
  expect(s.season).toBeGreaterThan(-12.7); // the sun is about 12 minutes early in late November
  expect(s.season).toBeLessThan(-11.7);
  const at = (place, d) => noonShift(place, rawTimes(place, d, DEFAULT_SETTINGS).times.dhuhr);
  expect(at(london, DAYS[1])).toMatchObject({ line: 15 }); // summer time
  [
    { name: 'Auckland', lat: -36.85, lng: 174.76, zone: 'Pacific/Auckland' },
    { name: 'Apia', lat: -13.83, lng: -171.77, zone: 'Pacific/Apia' },
    { name: 'Los Angeles', lat: 34.05, lng: -118.24, zone: 'America/Los_Angeles' },
    { name: 'Kolkata', lat: 22.57, lng: 88.36, zone: 'Asia/Kolkata' },
  ].forEach((place) => DAYS.forEach((d) => expect(Math.abs(at(place, d).season)).toBeLessThan(17))); // never more in any year
});

test('fixed Isha, Ramadan, Hanafi, light summer nights and the midnight sun are explained', () => {
  const uq = { ...DEFAULT_SETTINGS, method: 'UmmAlQura' };
  expect(step(prayerSteps(dubai, day, uq), 'Isha').text).toContain('90 minutes from sunset, or 120 during Ramadan');
  const ramadan = prayerSteps(dubai, { y: 2026, m: 2, d: 20 }, uq);
  expect(step(ramadan, 'Isha').text).toContain('this day is in Ramadan');
  expect(step(ramadan, 'Add').rows[5][1]).toContain('+ 30 min');
  expect(step(prayerSteps(dubai, day, { ...DEFAULT_SETTINGS, madhab: 'hanafi' }), 'Asr').text).toContain('twice');
  expect(step(prayerSteps(dubai, day, DEFAULT_SETTINGS), 'Fajr').text).not.toContain('length of the night');
  const mwl = { ...DEFAULT_SETTINGS, method: 'MuslimWorldLeague' };
  expect(step(prayerSteps(london, DAYS[1], mwl), 'Fajr').text).toContain('length of the night');
  const tromso = { name: 'Tromsø', lat: 69.65, lng: 18.96, zone: 'Europe/Oslo' };
  const polar = prayerSteps(tromso, DAYS[1], mwl);
  expect(polar).toHaveLength(2);
  expect(polar[1].tone).toBe('err');
  expect(text(ramadan) + text(polar)).not.toMatch(/NaN|undefined/);
});
