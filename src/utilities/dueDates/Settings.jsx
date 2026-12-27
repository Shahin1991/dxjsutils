import React, { useRef, useState } from 'react';
import { downloadFile } from '../../utils/clipboard';
import { CURRENCIES } from '../expenseManager/utils/money';
import { WEEKEND_PRESETS } from '../workingDays/utils/workdays';
import { parseBackup } from './utils/items';
import { formatDate, today } from './utils/schedule';

const canNotify = () => typeof window !== 'undefined' && 'Notification' in window;
const presetFor = (days) => Object.keys(WEEKEND_PRESETS).find((k) => WEEKEND_PRESETS[k].days.join() === days.join()) || 'sat-sun';

function CalendarPanel({ state, stale, exportCalendar }) {
  const active = state.items.filter((i) => !i.archived).length;
  return (
    <div className="tl-panel">
      <h3 className="em-heading">Reminders in your calendar</h3>
      <p className="tl-muted">
        Tool Hangar can't remind you while it is closed. Download a calendar file and open it in your calendar app: each item becomes an all-day event
        with a 9 am reminder on the day and another one when its warning starts. Monthly items due on the 29th or 30th get their next 24 dates,
        and this page tells you when to export again.
      </p>
      <div className="tl-row">
        <button type="button" className="tl-btn" disabled={!active} onClick={exportCalendar}>Download calendar file</button>
        {state.lastExport && (
          <span className={stale ? 'tl-warn' : 'tl-muted'}>
            Last exported {formatDate(today(new Date(state.lastExport.at)))}. {{ changed: 'You have changed items since, so export again.', runningOut: 'Some reminders end within 30 days, so export again.' }[stale] || 'Up to date.'}
          </span>
        )}
      </div>
      <h4 className="em-subheading">How to import it</h4>
      <ul className="dd-steps">
        <li><b>Google Calendar</b> (on a computer): Settings, then Import &amp; export, then Import.</li>
        <li><b>Apple Calendar</b> on a Mac: File, then Import. On an iPhone, open the file from Files or Mail.</li>
        <li><b>Outlook</b>: Add calendar, then Upload from file.</li>
      </ul>
      <p className="tl-muted em-small">
        Some calendar apps replace the reminder times in the file with their own defaults, so check one event after importing. When you import again
        after a change, delete the older copy of any item that shows up twice.
      </p>
    </div>
  );
}

function NotifyPanel({ state, commit }) {
  const [error, setError] = useState('');
  const on = state.settings.notify;
  const toggle = async (want) => {
    setError('');
    if (!want) {
      commit((s) => ({ ...s, settings: { ...s.settings, notify: false } }), 'Notifications turned off.');
      return;
    }
    let permission = window.Notification.permission;
    if (permission === 'default') permission = await window.Notification.requestPermission();
    if (permission !== 'granted') {
      setError('Notifications are blocked for this app. Allow them in your browser or system settings, then try again.');
      return;
    }
    commit((s) => ({ ...s, settings: { ...s.settings, notify: true } }), 'Notifications turned on.');
  };
  return (
    <div className="tl-panel">
      <h3 className="em-heading">While Tool Hangar is open</h3>
      {canNotify() ? (
        <label className="tl-check">
          <input type="checkbox" checked={on} onChange={(e) => toggle(e.target.checked)} />
          Show a notification when something is due soon or overdue, once a day per item
        </label>
      ) : (
        <p className="tl-muted">This browser can't show notifications here. The Upcoming tab still lists what is due.</p>
      )}
      {error && <p className="tl-err em-error" role="alert">{error}</p>}
    </div>
  );
}

function DatesPanel({ state, commit }) {
  const { settings } = state;
  const set = (changes) => commit((s) => ({ ...s, settings: { ...s.settings, ...changes } }));
  return (
    <div className="tl-panel">
      <h3 className="em-heading">Dates and money</h3>
      <label className="tl-check">
        <input type="checkbox" checked={settings.shift} onChange={(e) => set({ shift: e.target.checked })} />
        When a bill is due on a weekend or UAE public holiday, show the working day before as "pay by"
      </label>
      <p className="tl-muted em-small">Islamic holidays follow the Umm al-Qura calendar and can move by a day with the moon sighting.</p>
      <div className="em-form tl-gap">
        <div>
          <label className="tl-label" htmlFor="dd-weekend">Weekend</label>
          <select id="dd-weekend" value={presetFor(settings.weekend)} onChange={(e) => set({ weekend: WEEKEND_PRESETS[e.target.value].days })}>
            {Object.entries(WEEKEND_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
          </select>
        </div>
        <div>
          <label className="tl-label" htmlFor="dd-default-currency">Currency for new items</label>
          <select id="dd-default-currency" value={settings.currency} onChange={(e) => set({ currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
    </div>
  );
}

function BackupPanel({ state, commit }) {
  const inputRef = useRef(null);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');

  const choose = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    setError('');
    const res = parseBackup(await file.text());
    if (res.error) setError(`${file.name}: ${res.error}`);
    else setPending({ name: file.name, state: res.state });
  };

  return (
    <div className="tl-panel">
      <h3 className="em-heading">Backup</h3>
      <p className="tl-muted">Your items are stored on this device only, and clearing the app's data erases them. Download a backup now and then.</p>
      <div className="tl-row">
        <button type="button" className="tl-btn secondary" onClick={() => downloadFile(`due-dates-backup-${today()}.json`, JSON.stringify(state, null, 2), 'application/json')}>Download backup</button>
        <button type="button" className="tl-btn secondary" onClick={() => inputRef.current.click()}>Restore from backup</button>
        <input ref={inputRef} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={choose} />
      </div>
      {error && <p className="tl-err em-error" role="alert">{error}</p>}
      {pending && (
        <div className="em-confirm" role="alert">
          <p>Replace your {state.items.length} items with the {pending.state.items.length} in {pending.name}? This can't be undone.</p>
          <div className="tl-row">
            <button type="button" className="tl-btn em-danger" onClick={() => { commit(pending.state, `Restored ${pending.name}.`); setPending(null); }}>Replace my items</button>
            <button type="button" className="tl-btn secondary" onClick={() => setPending(null)}>Keep my items</button>
          </div>
        </div>
      )}
    </div>
  );
}

// `view` also holds the dates from My Records; `state` is only what Due Dates itself stores.
export function Settings({ state, view, commit, stale, exportCalendar }) {
  return (
    <>
      <CalendarPanel state={view} stale={stale} exportCalendar={exportCalendar} />
      <NotifyPanel state={state} commit={commit} />
      <DatesPanel state={state} commit={commit} />
      <BackupPanel state={state} commit={commit} />
    </>
  );
}
