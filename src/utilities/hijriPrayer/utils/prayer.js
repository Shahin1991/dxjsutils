// Prayer times from adhan (MIT). Times are absolute instants, shown in the place's own time zone.
import { CalculationMethod, Coordinates, Madhab, PrayerTimes, Qibla, Rounding } from 'adhan';
import { toHijri } from '../../../utils/hijri';

export const UAE_ZONE = 'Asia/Dubai';

// The seven emirates' capitals, plus Al Ain.
export const CITIES = [
  { id: 'abu-dhabi', name: 'Abu Dhabi', lat: 24.4539, lng: 54.3773 },
  { id: 'dubai', name: 'Dubai', lat: 25.2048, lng: 55.2708 },
  { id: 'sharjah', name: 'Sharjah', lat: 25.3463, lng: 55.4209 },
  { id: 'ajman', name: 'Ajman', lat: 25.4052, lng: 55.5136 },
  { id: 'umm-al-quwain', name: 'Umm Al Quwain', lat: 25.5647, lng: 55.5552 },
  { id: 'ras-al-khaimah', name: 'Ras Al Khaimah', lat: 25.8007, lng: 55.9762 },
  { id: 'fujairah', name: 'Fujairah', lat: 25.1288, lng: 56.3265 },
  { id: 'al-ain', name: 'Al Ain', lat: 24.2075, lng: 55.7447 },
];

export const METHODS = [
  { id: 'Dubai', label: 'UAE (Fajr and Isha at 18.2°)' },
  { id: 'UmmAlQura', label: 'Umm al-Qura, Makkah' },
  { id: 'MuslimWorldLeague', label: 'Muslim World League' },
  { id: 'Egyptian', label: 'Egyptian General Authority' },
  { id: 'Karachi', label: 'University of Islamic Sciences, Karachi' },
  { id: 'Kuwait', label: 'Kuwait' },
  { id: 'Qatar', label: 'Qatar' },
  { id: 'Singapore', label: 'Singapore' },
  { id: 'Turkey', label: 'Turkey (Diyanet)' },
  { id: 'Tehran', label: 'Tehran' },
  { id: 'NorthAmerica', label: 'North America (ISNA)' },
  { id: 'MoonsightingCommittee', label: 'Moonsighting Committee' },
];

export const PRAYERS = [
  { key: 'fajr', name: 'Fajr' },
  { key: 'sunrise', name: 'Sunrise' },
  { key: 'dhuhr', name: 'Dhuhr' },
  { key: 'asr', name: 'Asr' },
  { key: 'maghrib', name: 'Maghrib' },
  { key: 'isha', name: 'Isha' },
];
// Sunrise ends the Fajr time; it is not a prayer of its own.
const SALAH = PRAYERS.filter((p) => p.key !== 'sunrise');

export const DEFAULT_SETTINGS = { city: 'dubai', lat: '', lng: '', zone: UAE_ZONE, method: 'Dubai', madhab: 'shafi' };

// Umm al-Qura sets Isha 90 minutes after Maghrib, and 120 during Ramadan. adhan leaves the extra 30
// minutes to the caller (see its METHODS.md).
export const RAMADAN_ISHA_EXTRA = 30;
export const isRamadan = ({ y, m, d }) => toHijri(new Date(y, m - 1, d)).month === 9;

function params(settings, day) {
  const make = CalculationMethod[settings.method] || CalculationMethod.Dubai;
  const p = make();
  p.madhab = settings.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  if (p.method === 'UmmAlQura' && isRamadan(day)) p.adjustments.isha = RAMADAN_ISHA_EXTRA;
  return p;
}

export function parseCoordinate(text, max) {
  const n = Number(String(text).trim());
  return String(text).trim() !== '' && Number.isFinite(n) && Math.abs(n) <= max ? n : null;
}

// { name, lat, lng, zone } for the chosen settings, or { error } for bad coordinates.
export function placeFor(settings) {
  if (settings.city !== 'custom') {
    const c = CITIES.find((x) => x.id === settings.city) || CITIES[1];
    return { name: c.name, lat: c.lat, lng: c.lng, zone: UAE_ZONE };
  }
  const lat = parseCoordinate(settings.lat, 90);
  const lng = parseCoordinate(settings.lng, 180);
  if (lat === null || lng === null) return { error: 'Enter a latitude between −90 and 90 and a longitude between −180 and 180, as decimal degrees.' };
  return { name: `${lat.toFixed(4)}, ${lng.toFixed(4)}`, lat, lng, zone: settings.zone || UAE_ZONE };
}

// The calendar day it is in a time zone at an instant: { y, m, d }.
export function dayIn(zone, instant = new Date()) {
  const p = {};
  new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric' })
    .formatToParts(instant)
    .forEach((x) => { p[x.type] = parseInt(x.value, 10); });
  return { y: p.year, m: p.month, d: p.day };
}

export function addDays({ y, m, d }, n) {
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

// adhan reads the year, month and day of a local Date, so pass it a local midnight.
export function timesFor(place, day, settings) {
  const t = new PrayerTimes(new Coordinates(place.lat, place.lng), new Date(day.y, day.m - 1, day.d), params(settings, day));
  const out = {};
  PRAYERS.forEach((p) => {
    out[p.key] = t[p.key];
  });
  return out;
}

// What the walkthrough explains: the method's rules, and the times before minutes are added and rounded.
export function rawTimes(place, day, settings) {
  const p = params(settings, day);
  const added = Object.fromEntries(PRAYERS.map(({ key }) => [key, (p.adjustments[key] || 0) + (p.methodAdjustments[key] || 0)]));
  const rules = { fajrAngle: p.fajrAngle, ishaAngle: p.ishaAngle, ishaInterval: p.ishaInterval, maghribAngle: p.maghribAngle, roundUp: p.rounding === Rounding.Up, added };
  p.adjustments = {};
  p.methodAdjustments = {};
  p.rounding = Rounding.None;
  const t = new PrayerTimes(new Coordinates(place.lat, place.lng), new Date(day.y, day.m - 1, day.d), p);
  return { rules, times: Object.fromEntries(PRAYERS.map(({ key }) => [key, t[key]])) };
}

// The next prayer after an instant, looking into tomorrow after Isha: { key, name, at }.
export function nextPrayer(place, settings, now = new Date()) {
  const today = dayIn(place.zone, now);
  for (const day of [today, addDays(today, 1)]) {
    const times = timesFor(place, day, settings);
    const p = SALAH.find((x) => times[x.key] > now);
    if (p) return { key: p.key, name: p.name, at: times[p.key], day };
  }
  return null;
}

export function formatTime(instant, zone) {
  if (!instant || Number.isNaN(instant.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant);
}

export function formatCountdown(ms) {
  const mins = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// Degrees clockwise from true north to the Kaaba.
export function qibla(place) {
  return Qibla(new Coordinates(place.lat, place.lng));
}

export function compassPoint(deg) {
  const points = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return points[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

// Every day of a Gregorian month: [{ day, times }].
export function monthTimes(place, y, m, settings) {
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => {
    const day = { y, m, d: i + 1 };
    return { day, times: timesFor(place, day, settings) };
  });
}

export function timetableCsv(rows, zone, hijriOf) {
  const pad = (n) => String(n).padStart(2, '0');
  const header = ['Date', 'Hijri date', ...PRAYERS.map((p) => p.name)];
  const lines = rows.map(({ day, times }) => [
    `${day.y}-${pad(day.m)}-${pad(day.d)}`,
    hijriOf(day),
    ...PRAYERS.map((p) => formatTime(times[p.key], zone)),
  ]);
  return [header, ...lines].map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\r\n');
}
