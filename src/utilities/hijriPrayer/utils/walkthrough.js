import { METHODS, PRAYERS, formatTime, isRamadan, rawTimes, timesFor } from './prayer';

const RAD = Math.PI / 180;
const HORIZON = -50 / 60; // the sun's centre when its top edge touches the horizon
const mod = (n, m) => ((n % m) + m) % m;

// The height of the sun's centre in degrees, from the Astronomical Almanac's short formula (good to
// about 0.01°). Separate from adhan on purpose, so the walkthrough checks its answers.
export function sunHeight({ lat, lng }, instant) {
  const n = instant.getTime() / 86400000 + 2440587.5 - 2451545;
  const g = (357.528 + 0.9856003 * n) * RAD;
  const lambda = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const tilt = (23.439 - 0.0000004 * n) * RAD;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(tilt) * Math.sin(lambda));
  const hour = (280.46062 + 360.98564737 * n + lng) * RAD - ra;
  return Math.asin(Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(hour)) / RAD;
}

// Seconds after midnight on the clock in a time zone.
function clockSeconds(instant, zone) {
  const p = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(instant)
    .forEach((x) => { p[x.type] = Number(x.value); });
  return p.hour * 3600 + p.minute * 60 + p.second;
}

// Minutes the zone's clock is ahead of UTC at an instant (summer time included).
function zoneOffset(instant, zone) {
  const utc = instant.getUTCHours() * 3600 + instant.getUTCMinutes() * 60 + instant.getUTCSeconds();
  const diff = Math.round((clockSeconds(instant, zone) - utc) / 60);
  // The clock and UTC can be on different days; offsets run from −12 to +14 hours.
  return diff > 840 ? diff - 1440 : diff < -720 ? diff + 1440 : diff;
}

// How many minutes after 12:00 the sun is highest, split into its two causes.
export function noonShift(place, noon) {
  const line = zoneOffset(noon, place.zone) / 4; // the longitude the clock is set for: 15° an hour
  const west = mod(line - place.lng + 180, 360) - 180;
  const total = (clockSeconds(noon, place.zone) - 43200) / 60;
  return { line, west, position: west * 4, season: total - west * 4, total };
}

const degrees = (n) => `${n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}°`;
const below = (h) => (h < 0 ? `${Math.abs(h).toFixed(1)}° below the horizon` : `${h.toFixed(1)}° above the horizon`);
const minutes = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(1)} min`;
const compass = (n, pos, neg) => `${Math.abs(n).toFixed(1)}° ${n < 0 ? neg : pos}`;
const gap = (a, b) => `${Math.round(Math.abs(a - b) / 60000)} min`;

export function prayerSteps(place, day, settings) {
  const { rules, times: raw } = rawTimes(place, day, settings);
  const shown = timesFor(place, day, settings);
  const method = METHODS.find((m) => m.id === settings.method) || METHODS[0];
  const name = method.label.replace(/ \(.*\)$/, '');
  const exact = (t) => (Number.isNaN(t.getTime()) ? '—' : new Intl.DateTimeFormat('en-GB', { timeZone: place.zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(t));
  const where = {
    title: 'Start with the place and the day',
    text: 'The sun follows a path that can be calculated for any place and day. Nothing is looked up online. Each prayer begins when the sun reaches a certain position.',
    rows: [
      ['Place', `${compass(place.lat, 'N', 'S')}, ${compass(place.lng, 'E', 'W')}`],
      ['Day', new Date(day.y, day.m - 1, day.d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })],
      ['Clock', place.zone.replace(/_/g, ' ')],
    ],
  };
  if (Number.isNaN(raw.sunrise.getTime()) || Number.isNaN(raw.maghrib.getTime())) {
    return [where, { title: 'The sun does not rise and set', text: 'This close to the pole, the sun stays up or stays down all day at this time of year, so these times cannot be calculated. People there usually follow a nearby city or a local ruling.', value: 'No sunrise or sunset on this day', tone: 'err' }];
  }

  const height = Object.fromEntries(PRAYERS.map(({ key }) => [key, sunHeight(place, raw[key])]));
  const shift = noonShift(place, raw.dhuhr);
  const side = Math.abs(shift.west) < 0.05 ? 'right on that line' : `${Math.abs(shift.west).toFixed(1)}° ${shift.west > 0 ? 'west' : 'east'} of it, and each degree is 4 minutes`;
  const steps = [
    where,
    {
      title: 'Dhuhr: the sun passes its highest point',
      text: `This is rarely at 12:00. The clock is set for a line at ${compass(shift.line, 'E', 'W')}; ${place.name} is ${side}. The sun also runs a little early or late through the year, because the Earth is tilted and its path is not a perfect circle.`,
      rows: [['Noon on the clock', '12:00'], ['Because of the place', minutes(shift.position)], ['Because of the date', minutes(shift.season)], ['Sun at its highest', exact(raw.dhuhr)], ['Its height', degrees(height.dhuhr)]],
    },
    {
      title: 'Sunrise and Maghrib: the sun’s top edge at the horizon',
      text: `Both are counted from the top edge of the sun, not its middle, and air bends its light upwards. So the middle is really ${Math.abs(HORIZON).toFixed(2)}° below the horizon. Sunrise is when Fajr ends.${rules.maghribAngle ? ` The ${name} method waits longer for Maghrib, until the sun is ${rules.maghribAngle}° below and the redness in the east has gone.` : ' Maghrib begins at sunset.'}`,
      rows: [['Sunrise', exact(raw.sunrise), below(height.sunrise)], ['Maghrib', exact(raw.maghrib), below(height.maghrib)]],
    },
  ];

  // Far from the equator in summer the sky may never get dark enough, and adhan uses a share of the night.
  const fajrLimited = Math.abs(height.fajr + rules.fajrAngle) > 0.2;
  const ishaLimited = !rules.ishaInterval && Math.abs(height.isha + rules.ishaAngle) > 0.2;
  const ramadan = settings.method === 'UmmAlQura' && isRamadan(day);
  steps.push({
    title: 'Fajr: the first light',
    text: `Light appears before the sun does. How far below the horizon the sun is at that moment is a judgement, and authorities differ: the methods here use from 15° to 20°. The ${name} method uses ${rules.fajrAngle}°.${fajrLimited ? ' That angle cannot be used here on this day: the sky stays too light, or it would come too early. So Fajr is set from the length of the night instead.' : ''}`,
    rows: [['Fajr', exact(raw.fajr), below(height.fajr)], ['Before sunrise', gap(raw.sunrise, raw.fajr)]],
  }, {
    title: 'Asr: when shadows have grown enough',
    text: `Even at midday a stick has a shadow. Asr begins when the shadow has grown by ${settings.madhab === 'hanafi' ? 'twice the stick’s height, which is the Hanafi view. The other schools use once, which is earlier.' : 'the stick’s own height. The Hanafi view is twice the height, which is later.'}`,
    rows: height.dhuhr > 0 && height.asr > 0 ? [
      ['Stick', '1.0 m'],
      ['Shadow at midday', `${(1 / Math.tan(height.dhuhr * RAD)).toFixed(1)} m`],
      ['Shadow at Asr', `${(1 / Math.tan(height.asr * RAD)).toFixed(1)} m`],
      ['Asr', exact(raw.asr)],
    ] : [['Asr', exact(raw.asr)]],
  }, {
    title: 'Isha: when the last light has gone',
    text: rules.ishaInterval
      ? `The ${name} method does not use an angle. It counts ${rules.ishaInterval} minutes from sunset${ramadan ? ', and 30 more because this day is in Ramadan. Those are added in the next step.' : settings.method === 'UmmAlQura' ? ', or 120 during Ramadan.' : '.'}`
      : `This is Fajr in reverse: the sun has gone far enough down for the glow to fade. The ${name} method uses ${rules.ishaAngle}°.${ishaLimited ? ' That angle cannot be used here on this day: the sky stays too light, or it would come too late. So Isha is set from the length of the night instead.' : ''}`,
    rows: [['Isha', exact(raw.isha), below(height.isha)], ['After Maghrib', gap(raw.isha, raw.maghrib)]],
  }, {
    title: 'Add the method’s minutes and round',
    text: `${Object.values(rules.added).some(Boolean) ? `The ${name} method moves some times by a few minutes${ramadan ? ', and Isha by 30 in Ramadan' : ''}, mostly as a margin so that nobody starts too early.` : `The ${name} method adds no extra minutes.`} The result is rounded ${rules.roundUp ? 'up' : 'to the nearest minute'}. Your mosque may use another method or margin, so follow it if the two differ.`,
    rows: PRAYERS.map((p) => [p.name, `${exact(raw[p.key])}${rules.added[p.key] ? ` ${rules.added[p.key] > 0 ? '+' : '−'} ${Math.abs(rules.added[p.key])} min` : ''}`, `→ ${formatTime(shown[p.key], place.zone)}`]),
  });
  return steps;
}
