import React, { useMemo, useState } from 'react';
import {
  differenceInDays,
  differenceInHours,
  differenceInMinutes,
  differenceInMonths,
  differenceInSeconds,
  differenceInWeeks,
  differenceInYears,
  intervalToDuration,
} from 'date-fns';
import { shiftDate } from './utils/shift';

function nowLocal() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function DateDiffCalculator() {
  const [start, setStart] = useState(nowLocal);
  const [end, setEnd] = useState(nowLocal);
  const [mode, setMode] = useState('between');
  const [base, setBase] = useState(() => nowLocal().slice(0, 10));
  const [direction, setDirection] = useState('add');
  const [amounts, setAmounts] = useState({ years: '', months: '', weeks: '', days: '90' });
  const shifted = useMemo(() => shiftDate(base, amounts, direction), [base, amounts, direction]);

  const result = useMemo(() => {
    const a = new Date(start);
    const b = new Date(end);
    if (isNaN(a) || isNaN(b)) return null;
    const [from, to] = a <= b ? [a, b] : [b, a];
    const dur = intervalToDuration({ start: from, end: to });
    return {
      negative: a > b,
      parts: {
        Years: dur.years || 0,
        Months: dur.months || 0,
        Weeks: Math.floor((dur.days || 0) / 7),
        Days: (dur.days || 0) % 7,
        Hours: dur.hours || 0,
        Minutes: dur.minutes || 0,
        Seconds: dur.seconds || 0,
      },
      totals: {
        'Total years': differenceInYears(to, from),
        'Total months': differenceInMonths(to, from),
        'Total weeks': differenceInWeeks(to, from),
        'Total days': differenceInDays(to, from),
        'Total hours': differenceInHours(to, from),
        'Total minutes': differenceInMinutes(to, from),
        'Total seconds': differenceInSeconds(to, from),
      },
    };
  }, [start, end]);

  return (
    <div className="dd-container">
      <h2 className="dd-title">📅 Date Difference Calculator</h2>
      <p className="dd-desc">Find the gap between two dates, or add and subtract time from a date.</p>
      <div className="dd-panel dd-row" role="group" aria-label="Mode">
        <button type="button" className={`dd-btn${mode === 'between' ? '' : ' secondary'}`} aria-pressed={mode === 'between'} onClick={() => setMode('between')}>Between two dates</button>
        <button type="button" className={`dd-btn${mode === 'from' ? '' : ' secondary'}`} aria-pressed={mode === 'from'} onClick={() => setMode('from')}>Add / subtract from a date</button>
      </div>
      {mode === 'from' && (
        <>
          <div className="dd-panel dd-row">
            <div>
              <label className="dd-label" htmlFor="dd-base">Start date</label>
              <input id="dd-base" type="date" value={base} onChange={(e) => setBase(e.target.value)} />
            </div>
            <div>
              <label className="dd-label" htmlFor="dd-dir">Action</label>
              <select id="dd-dir" value={direction} onChange={(e) => setDirection(e.target.value)}>
                <option value="add">Add</option>
                <option value="subtract">Subtract</option>
              </select>
            </div>
            {['years', 'months', 'weeks', 'days'].map((u) => (
              <div key={u}>
                <label className="dd-label" htmlFor={`dd-${u}`}>{u[0].toUpperCase() + u.slice(1)}</label>
                <input id={`dd-${u}`} type="number" min="0" step="1" value={amounts[u]} onChange={(e) => setAmounts({ ...amounts, [u]: e.target.value })} />
              </div>
            ))}
            <button type="button" className="dd-btn secondary" onClick={() => { setBase(nowLocal().slice(0, 10)); setAmounts({ years: '', months: '', weeks: '', days: '' }); }}>
              Reset
            </button>
          </div>
          {shifted.error && <p className="dd-err">{shifted.error}.</p>}
          {!shifted.error && (
            <div className="dd-panel">
              <strong>Result</strong>
              <div className="dd-grid dd-spaced">
                <div className="dd-stat"><b>Date</b>{shifted.pretty}</div>
                <div className="dd-stat"><b>Weekday</b>{shifted.weekday}</div>
                <div className="dd-stat"><b>ISO format</b>{shifted.iso}</div>
                <div className="dd-stat"><b>From today</b>{shifted.relative}</div>
                <div className="dd-stat"><b>Day of year</b>{shifted.dayOfYear}</div>
                <div className="dd-stat"><b>ISO week</b>{shifted.isoWeek}</div>
              </div>
              <p className="dd-desc dd-spaced">For working days only (skipping weekends and UAE holidays), use the Working Days Calculator.</p>
            </div>
          )}
        </>
      )}
      {mode === 'between' && (<>
      <div className="dd-panel dd-row">
        <div>
          <label className="dd-label" htmlFor="dd-from">From</label>
          <input id="dd-from" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div>
          <label className="dd-label" htmlFor="dd-to">To</label>
          <input id="dd-to" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <button type="button" className="dd-btn secondary" onClick={() => { setStart(nowLocal()); setEnd(nowLocal()); }}>
          Reset to now
        </button>
      </div>
      {!result && <p className="dd-err">Enter two valid dates.</p>}
      {result && (
        <>
          <div className="dd-panel">
            <strong>Breakdown{result.negative ? ' (end is before start)' : ''}</strong>
            <div className="dd-grid dd-spaced">
              {Object.entries(result.parts).map(([k, v]) => (
                <div key={k} className="dd-stat"><b>{k}</b>{v}</div>
              ))}
            </div>
          </div>
          <div className="dd-panel">
            <strong>Totals</strong>
            <div className="dd-grid dd-spaced">
              {Object.entries(result.totals).map(([k, v]) => (
                <div key={k} className="dd-stat"><b>{k}</b>{v.toLocaleString()}</div>
              ))}
            </div>
          </div>
        </>
      )}
      </>)}
    </div>
  );
}
