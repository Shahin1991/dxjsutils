import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CopyButton } from '../../components/CopyButton';
import { Walkthrough } from '../../components/Walkthrough';
import { saveFile } from '../../utils/files';
import { readJSON, writeJSON } from '../../utils/storage';
import { allZones } from '../meetingPlanner/utils/zones';
import {
  MAX_YEAR, MIN_YEAR, MONTHS, formatHijri, formatHijriArabic, fromHijri, inRange, monthLength, toHijri,
} from '../../utils/hijri';
import {
  CITIES, DEFAULT_SETTINGS, METHODS, PRAYERS, addDays, compassPoint, dayIn, formatCountdown, formatTime,
  monthTimes, nextPrayer, placeFor, qibla, timesFor, timetableCsv,
} from './utils/prayer';
import { prayerSteps } from './utils/walkthrough';

export const SETTINGS_KEY = 'hijriPrayer:settings';
const FIRST_DAY = fromHijri(MIN_YEAR, 1, 1);
const LAST_DAY = fromHijri(MAX_YEAR, 12, monthLength(MAX_YEAR, 12));
const isoOf = (d) => format(d, 'yyyy-MM-dd');
const localOf = ({ y, m, d }) => new Date(y, m - 1, d);

function useNow(ms) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function Converter() {
  const today = toHijri(new Date());
  const [greg, setGreg] = useState(() => isoOf(new Date()));
  const [hy, setHy] = useState(String(today.year));
  const [hm, setHm] = useState(today.month);
  const [hd, setHd] = useState(String(today.day));

  const gDate = /^\d{4}-\d{2}-\d{2}$/.test(greg) ? new Date(`${greg}T00:00:00`) : null;
  const gHijri = gDate && !Number.isNaN(gDate.getTime()) ? toHijri(gDate) : null;
  const gOk = gHijri && inRange(gHijri);

  const y = Number(hy);
  const d = Number(hd);
  const hDate = fromHijri(y, hm, d);
  let hError = '';
  if (!hDate) {
    if (!Number.isInteger(y) || y < MIN_YEAR || y > MAX_YEAR) hError = `Enter a Hijri year from ${MIN_YEAR} to ${MAX_YEAR}.`;
    else if (d === 30 && monthLength(y, hm) === 29) hError = `${MONTHS[hm - 1]} ${y} has 29 days.`;
    else hError = 'Enter a day from 1 to 30.';
  }

  return (
    <div className="tl-panel">
      <strong>Convert a date</strong>
      <div className="tl-split tl-gap">
        <div>
          <label className="tl-label" htmlFor="hp-greg">Gregorian date</label>
          <input id="hp-greg" type="date" value={greg} min={isoOf(FIRST_DAY)} max={isoOf(LAST_DAY)} onChange={(e) => setGreg(e.target.value)} />
          {gOk ? (
            <div className="hp-result" aria-live="polite">
              <span id="hp-greg-out">{formatHijri(gHijri)}</span>
              <CopyButton text={formatHijri(gHijri)} />
              <div className="hp-ar" lang="ar" dir="rtl">{formatHijriArabic(gHijri)}</div>
            </div>
          ) : (
            <p className="tl-err">⚠ Choose a date from {format(FIRST_DAY, 'd MMM yyyy')} to {format(LAST_DAY, 'd MMM yyyy')}.</p>
          )}
        </div>
        <div>
          <span className="tl-label" id="hp-hijri-label">Hijri date</span>
          <div className="hp-hijri-inputs" role="group" aria-labelledby="hp-hijri-label">
            <input type="number" min="1" max="30" value={hd} onChange={(e) => setHd(e.target.value)} aria-label="Hijri day" className="hp-day" />
            <select value={hm} onChange={(e) => setHm(Number(e.target.value))} aria-label="Hijri month">
              {MONTHS.map((name, i) => <option key={name} value={i + 1}>{i + 1}. {name}</option>)}
            </select>
            <input type="number" min={MIN_YEAR} max={MAX_YEAR} value={hy} onChange={(e) => setHy(e.target.value)} aria-label="Hijri year" className="hp-year" />
          </div>
          {hDate ? (
            <div className="hp-result" aria-live="polite">
              <span id="hp-hijri-out">{format(hDate, 'EEEE, d MMMM yyyy')}</span>
              <CopyButton text={format(hDate, 'EEEE, d MMMM yyyy')} />
            </div>
          ) : (
            <p className="tl-err">⚠ {hError}</p>
          )}
        </div>
      </div>
      <p className="tl-muted">Umm al-Qura calendar. The UAE starts Ramadan, Shawwal and Dhu al-Hijjah when the new moon is sighted, so the real date can be a day later or earlier.</p>
    </div>
  );
}

function Timetable({ place, settings, day }) {
  const rows = useMemo(() => monthTimes(place, day.y, day.m, settings), [place, settings, day.y, day.m]);
  const title = format(new Date(day.y, day.m - 1, 1), 'MMMM yyyy');
  const hijriOf = (x) => formatHijri(toHijri(localOf(x)));
  const download = () => {
    const name = `prayer-times-${place.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${day.y}-${String(day.m).padStart(2, '0')}.csv`;
    saveFile(name, timetableCsv(rows, place.zone, hijriOf), 'text/csv');
  };
  return (
    <details className="tl-panel hp-month">
      <summary><strong>Timetable for {title}</strong></summary>
      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn secondary" onClick={download}>Download CSV</button>
        <span className="tl-muted">{place.name}, times in {place.zone.replace(/_/g, ' ')}</span>
      </div>
      <div className="hp-table-wrap">
        <table className="tl-table hp-table">
          <thead>
            <tr><th>Date</th><th>Hijri</th>{PRAYERS.map((p) => <th key={p.key}>{p.name}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const h = toHijri(localOf(r.day));
              const current = r.day.d === day.d;
              return (
                <tr key={r.day.d} className={current ? 'hp-row-current' : ''}>
                  <td>{format(localOf(r.day), 'EEE d')}</td>
                  <td>{h.day} {MONTHS[h.month - 1]}</td>
                  {PRAYERS.map((p) => <td key={p.key}>{formatTime(r.times[p.key], place.zone)}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function PrayerTimesPanel() {
  const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...readJSON(SETTINGS_KEY, {}) }));
  const [offset, setOffset] = useState(0); // days from today at the place
  const now = useNow(15000);
  const zones = useMemo(allZones, []);

  const update = (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    writeJSON(SETTINGS_KEY, next);
  };

  const place = useMemo(() => placeFor(settings), [settings]);
  const ok = !place.error;
  const day = ok ? addDays(dayIn(place.zone, now), offset) : null;
  const times = ok ? timesFor(place, day, settings) : null;
  const next = ok ? nextPrayer(place, settings, now) : null;
  const sameDay = (a, b) => a && b && a.y === b.y && a.m === b.m && a.d === b.d;
  const bearing = ok ? qibla(place) : 0;
  const { y, m, d } = day || {};
  const walk = useCallback(() => (place.error ? null : prayerSteps(place, { y, m, d }, settings)), [place, y, m, d, settings]);

  return (
    <>
      <div className="tl-panel">
        <strong>Prayer times</strong>
        <div className="tl-row tl-gap">
          <div>
            <label className="tl-label" htmlFor="hp-place">Place</label>
            <select id="hp-place" value={settings.city} onChange={(e) => update({ city: e.target.value })}>
              {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="custom">Somewhere else (coordinates)</option>
            </select>
          </div>
          <div>
            <label className="tl-label" htmlFor="hp-method">Calculation method</label>
            <select id="hp-method" value={settings.method} onChange={(e) => update({ method: e.target.value })}>
              {METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </div>
          <div>
            <label className="tl-label" htmlFor="hp-madhab">Asr time</label>
            <select id="hp-madhab" value={settings.madhab} onChange={(e) => update({ madhab: e.target.value })}>
              <option value="shafi">Standard (Shafi&#39;i, Maliki, Hanbali)</option>
              <option value="hanafi">Hanafi (later)</option>
            </select>
          </div>
        </div>
        {settings.city === 'custom' && (
          <div className="tl-row">
            <div>
              <label className="tl-label" htmlFor="hp-lat">Latitude</label>
              <input id="hp-lat" className="hp-coord" inputMode="decimal" placeholder="25.2048" value={settings.lat} onChange={(e) => update({ lat: e.target.value })} />
            </div>
            <div>
              <label className="tl-label" htmlFor="hp-lng">Longitude</label>
              <input id="hp-lng" className="hp-coord" inputMode="decimal" placeholder="55.2708" value={settings.lng} onChange={(e) => update({ lng: e.target.value })} />
            </div>
            <div>
              <label className="tl-label" htmlFor="hp-zone">Time zone</label>
              <select id="hp-zone" value={settings.zone} onChange={(e) => update({ zone: e.target.value })}>
                {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
          </div>
        )}
        {!ok && <p className="tl-err">⚠ {place.error}</p>}
        {ok && (
          <>
            <div className="tl-row hp-daynav">
              <button type="button" className="tl-btn secondary" onClick={() => setOffset((o) => o - 1)} aria-label="Previous day">‹</button>
              <div className="hp-dayname">
                <strong>{format(localOf(day), 'EEEE, d MMMM yyyy')}</strong>
                <span className="tl-muted">{formatHijri(toHijri(localOf(day)))}</span>
              </div>
              <button type="button" className="tl-btn secondary" onClick={() => setOffset((o) => o + 1)} aria-label="Next day">›</button>
              {offset !== 0 && <button type="button" className="tl-btn" onClick={() => setOffset(0)}>Today</button>}
            </div>
            <ol className="hp-times" aria-label={`Prayer times for ${place.name}`}>
              {PRAYERS.map((p) => {
                const isNext = next && next.key === p.key && sameDay(next.day, day);
                return (
                  <li key={p.key} className={`hp-time${isNext ? ' hp-next' : ''}${p.key === 'sunrise' ? ' hp-sunrise' : ''}`}>
                    <span className="hp-name">{p.name}</span>
                    <span className="hp-clock">{formatTime(times[p.key], place.zone)}</span>
                    {isNext && <span className="hp-in">Next, in {formatCountdown(next.at - now)}</span>}
                  </li>
                );
              })}
            </ol>
            <p className="tl-gap">
              Qibla from {place.name}: <strong>{bearing.toFixed(1)}°</strong> from true north ({compassPoint(bearing)})
            </p>
            <p className="tl-muted">Calculated from the sun&#39;s position for {place.name}, shown in {place.zone.replace(/_/g, ' ')} time. A mosque timetable can differ by a minute or two.</p>
          </>
        )}
      </div>
      <Walkthrough build={walk} label="Show me how these times are worked out" note="using your place, day and method" empty="Choose a place above and the steps will appear here." />
      {ok && <Timetable place={place} settings={settings} day={day} />}
    </>
  );
}

export function HijriPrayer() {
  const now = useNow(60000);
  const h = toHijri(now);
  return (
    <div className="tl-container">
      <h2 className="tl-title">🕌 Hijri Dates &amp; Prayer Times</h2>
      <p className="tl-desc">Today&#39;s Hijri date, conversion between the Hijri and Gregorian calendars, and prayer times for the UAE or any other place. Works offline.</p>
      <div className="tl-panel hp-today">
        <span className="tl-label">Today</span>
        <div className="hp-big" id="hp-today">{formatHijri(h)}</div>
        <div className="hp-ar" lang="ar" dir="rtl">{formatHijriArabic(h)}</div>
        <div className="tl-muted">{format(now, 'EEEE, d MMMM yyyy')}</div>
      </div>
      <Converter />
      <PrayerTimesPanel />
    </div>
  );
}
