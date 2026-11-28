// Hijri (Umm al-Qura) dates, from the Intl calendar built into the browser and Electron.
// Intl only formats dates, so Hijri → Gregorian is found by stepping towards the right day.
// Umm al-Qura is the calculated Saudi calendar. The UAE fixes Ramadan and the Eids by moon
// sighting, so the real date can differ by a day.

export const MONTHS = [
  'Muharram', 'Safar', "Rabi' al-Awwal", "Rabi' al-Thani", 'Jumada al-Ula', 'Jumada al-Akhirah',
  'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qi'dah", 'Dhu al-Hijjah',
];
export const MONTHS_AR = [
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة',
];

// The years the published Umm al-Qura tables cover (1924–2077). Outside them Intl falls back to
// arithmetic that matches no official calendar.
export const MIN_YEAR = 1343;
export const MAX_YEAR = 1500;

const DAY = 86400000;
const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
  timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric',
});
const arDigits = new Intl.NumberFormat('ar-AE-u-nu-arab', { useGrouping: false });

function partsAt(utcMs) {
  const p = {};
  fmt.formatToParts(new Date(utcMs)).forEach((x) => {
    if (x.type === 'day' || x.type === 'month' || x.type === 'year') p[x.type] = parseInt(x.value, 10);
  });
  return { year: p.year, month: p.month, day: p.day };
}

// Noon UTC on a calendar day, so no time zone can move it to the day before or after.
const utcNoon = (y, m, d) => Date.UTC(y, m - 1, d, 12);

// The Hijri date of a local calendar day (only its year, month and day are used).
export function toHijri(date) {
  return partsAt(utcNoon(date.getFullYear(), date.getMonth() + 1, date.getDate()));
}

export function inRange(h) {
  return Boolean(h) && h.year >= MIN_YEAR && h.year <= MAX_YEAR;
}

// The local Date (midnight) for a Hijri day, or null when that day does not exist
// (the 30th of a 29-day month) or is outside the supported years.
export function fromHijri(year, month, day) {
  if (![year, month, day].every(Number.isInteger)) return null;
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12 || day < 1 || day > 30) return null;
  // Average month length gives a first guess within a day or two; then step to the exact day.
  const epoch = Date.UTC(622, 6, 19, 12);
  let t = epoch + Math.round(((year - 1) * 12 + (month - 1)) * 29.530588 + (day - 1)) * DAY;
  for (let i = 0; i < 6; i += 1) {
    const h = partsAt(t);
    const months = (year - h.year) * 12 + (month - h.month);
    const step = months === 0 ? day - h.day : Math.round(months * 29.530588 + (day - h.day));
    if (step === 0) break;
    t += step * DAY;
  }
  const h = partsAt(t);
  if (h.year !== year || h.month !== month || h.day !== day) return null;
  const g = new Date(t);
  return new Date(g.getUTCFullYear(), g.getUTCMonth(), g.getUTCDate());
}

export function monthLength(year, month) {
  return fromHijri(year, month, 30) ? 30 : 29;
}

export function formatHijri(h) {
  return `${h.day} ${MONTHS[h.month - 1]} ${h.year} AH`;
}

export function formatHijriArabic(h) {
  return `${arDigits.format(h.day)} ${MONTHS_AR[h.month - 1]} ${arDigits.format(h.year)} هـ`;
}

// "Jumada al-Akhirah – Rajab 1448 AH" for the Hijri months a Gregorian month overlaps.
export function hijriMonthsSpan(firstDay, lastDay) {
  const a = toHijri(firstDay);
  const b = toHijri(lastDay);
  if (a.month === b.month && a.year === b.year) return `${MONTHS[a.month - 1]} ${a.year} AH`;
  if (a.year === b.year) return `${MONTHS[a.month - 1]} – ${MONTHS[b.month - 1]} ${b.year} AH`;
  return `${MONTHS[a.month - 1]} ${a.year} – ${MONTHS[b.month - 1]} ${b.year} AH`;
}
