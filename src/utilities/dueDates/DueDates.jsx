import React, { useEffect, useMemo, useRef, useState } from 'react';
import { downloadFile } from '../../utils/clipboard';
import { handoff, peekHandoff, useClearHandoff } from '../../utils/handoff';
import { useToolState } from '../../utils/toolState';
import { ItemForm } from './ItemForm';
import { Settings } from './Settings';
import { AllItems, Costs, Upcoming } from './Views';
import { formFromDraft } from './utils/draft';
import { buildIcs, coveredUntil, fingerprint } from './utils/ics';
import { blankForm, itemToForm, markDone, markNotified, reminderText, removeItem, resolveTrial, saveItem, upcomingGroups } from './utils/items';
import { shiftDays, status, today } from './utils/schedule';
import { askToPersist } from '../../utils/storage';
import { STORAGE_KEY as RECORDS_KEY, loadRecordItems, markRecordsNotified } from '../myRecords/utils/reminders';
import { STORAGE_KEY, loadState, readRecovery, saveState } from './utils/store';

const TABS = [['upcoming', 'Upcoming'], ['all', 'All items'], ['costs', 'Costs'], ['settings', 'Reminders & backup']];

export function DueDates() {
  const [{ state, warning, recoverable }, setStore] = useState(loadState);
  // Dates kept in My Records are shown and exported here, but stored and changed only there.
  const [recordItems, setRecordItems] = useState(loadRecordItems);
  const view = useMemo(() => ({ ...state, items: [...state.items, ...recordItems] }), [state, recordItems]);
  const [saveFailed, setSaveFailed] = useState(false);
  const [tab, setTab] = useToolState('tab', 'upcoming');
  const [form, setForm] = useToolState('form', null);
  const [notice, setNotice] = useState(null); // { text, undo?: previous state }
  const [now, setNow] = useState(today);
  const stateRef = useRef(state);
  stateRef.current = state;
  const bodyRef = useRef(null);
  const wasOpen = useRef(false);

  // The Document Reader can send a bill or expiry date: open the form filled in, for you to check and save.
  const [incoming] = useState(() => peekHandoff('due-dates')?.draft);
  useClearHandoff('due-dates');
  useEffect(() => {
    if (incoming) setForm(formFromDraft(incoming, stateRef.current));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep "today" right if the app is left open past midnight.
  useEffect(() => {
    const id = setInterval(() => setNow(today()), 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // Another window of the app saved: show its items rather than overwrite them on the next save.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setStore(loadState());
      if (e.key === RECORDS_KEY) setRecordItems(loadRecordItems());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (wasOpen.current && !form) bodyRef.current?.focus();
    wasOpen.current = Boolean(form);
  }, [form]);

  // next may be a state or a function of the current state. Any change retires the previous Undo.
  const commit = (next, text, undo) => {
    const prev = stateRef.current;
    const value = typeof next === 'function' ? next(prev) : next;
    if (!prev.items.length && value.items.length) askToPersist();
    setSaveFailed(!saveState(value));
    stateRef.current = value;
    setStore((s) => ({ ...s, state: value }));
    setNotice(text ? { text, undo } : null);
  };

  // While the app is open, one notification a day for each item that needs attention.
  useEffect(() => {
    if (!state.settings.notify || window.Notification?.permission !== 'granted') return;
    const due = view.items.filter((i) => ['overdue', 'dueSoon'].includes(status(i, now)) && i.lastNotified !== now);
    if (!due.length) return;
    try {
      new window.Notification('Tool Hangar due dates', { body: reminderText(due, now, state.settings) });
    } catch (e) {
      return; // some mobile browsers only allow notifications from a service worker
    }
    const fromRecords = due.filter((i) => i.source);
    if (fromRecords.length) {
      markRecordsNotified(fromRecords, now);
      setRecordItems(loadRecordItems());
    }
    const next = markNotified(state, due.map((i) => i.id), now);
    setSaveFailed(!saveState(next));
    stateRef.current = next;
    setStore((s) => ({ ...s, state: next }));
  }, [state, view, now]);

  // Why the exported calendar needs exporting again: 'changed', 'runningOut' (expanded dates end soon) or null.
  const stale = useMemo(() => {
    const e = state.lastExport;
    if (!e) return null;
    if (e.fingerprint !== fingerprint(view)) return 'changed';
    return e.coveredUntil && e.coveredUntil <= shiftDays(now, 30) ? 'runningOut' : null;
  }, [state, view, now]);

  const actions = useMemo(() => {
    const update = (next, text) => commit((s) => saveItem(s, next), text, state);
    return {
      add: (kind) => setForm(blankForm(kind, state)),
      edit: (item) => setForm(itemToForm(item)),
      done: (item, how) => {
        const words = { paid: 'Marked paid', skipped: 'Skipped', renewed: 'Marked renewed' }[how];
        update(markDone(item, how, now), `${words}: ${item.name}.`);
      },
      resolveTrial: (item, kept) => update(resolveTrial(item, kept, now), kept ? `${item.name} is now a monthly subscription. Check its amount and date.` : `Archived ${item.name}.`),
      archive: (item, archived) => update({ ...item, archived }, archived ? `Archived ${item.name}.` : `Restored ${item.name}.`),
      remove: (item) => commit((s) => removeItem(s, item.id), `Deleted ${item.name}.`, state),
      openRecord: (item) => handoff('my-records', { recordId: item.source.recordId }),
      // Only a file that was really saved counts as exported. A cancelled Save dialog changes nothing,
      // and the app's save notice already reports errors.
      exportCalendar: async () => {
        const res = await downloadFile('due-dates.ics', buildIcs(view, now), 'text/calendar');
        if (!res?.ok) return;
        commit(
          (s) => ({ ...s, lastExport: { at: new Date().toISOString(), fingerprint: fingerprint({ ...s, items: [...s.items, ...recordItems] }), coveredUntil: coveredUntil(s, now) } }),
          `Calendar file ${res.status === 'saved' ? 'saved' : 'downloaded'}. Open it with your calendar app to import it.`,
        );
      },
    };
  }, [state, view, now, setForm]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (item) => {
    commit((s) => saveItem(s, item), `Saved ${item.name}.`);
    setForm(null);
  };

  const groups = upcomingGroups(view, now);
  const attention = groups.overdue.length + groups.dueSoon.length;
  const existing = form?.id ? state.items.find((i) => i.id === form.id) : undefined;

  return (
    <div className="tl-container em-container dd-container">
      <h2 className="tl-title">⏳ Due Dates</h2>
      <p className="tl-desc">Bills, subscriptions, free trials and renewals in one list, with a warning before each date. Dates from My Records appear here too. Stored on this device only.</p>

      {saveFailed && <p className="tl-err em-error" role="alert">Your last change could not be saved. Storage may be full or blocked, so download a backup before closing the app.</p>}
      {warning && (
        <p className="tl-warn em-error" role="alert">
          {warning}{' '}
          {recoverable && readRecovery() && (
            <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => downloadFile('due-dates-unreadable-data.json', readRecovery(), 'application/json')}>Download the old data</button>
          )}
        </p>
      )}
      {notice && (
        <p className="em-notice" role="status">
          {notice.text}{' '}
          {notice.undo && <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => commit(notice.undo, 'Undone.')}>Undo</button>}
          <button type="button" className="em-link em-dismiss" aria-label="Dismiss message" onClick={() => setNotice(null)}>×</button>
        </p>
      )}

      {form ? (
        <ItemForm form={form} setForm={setForm} existing={existing} onSave={save} onCancel={() => setForm(null)} />
      ) : (
        <div ref={bodyRef} tabIndex={-1} className="em-body">
          <div className="tl-row tl-gap">
            <button type="button" className="tl-btn" onClick={() => actions.add('bill')}>Add bill</button>
            <button type="button" className="tl-btn secondary" onClick={() => actions.add('subscription')}>Add subscription</button>
            <button type="button" className="tl-btn secondary" onClick={() => actions.add('trial')}>Add free trial</button>
            <button type="button" className="tl-btn secondary" onClick={() => actions.add('renewal')}>Add renewal</button>
          </div>
          <div className="tl-row fc-tabs em-tabs" role="tablist" aria-label="Due Dates sections">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={id === tab} className={`tl-btn ${id === tab ? '' : 'secondary'}`} onClick={() => setTab(id)}>
                {label}
                {id === 'upcoming' && attention > 0 && <span className="dd-count"> ({attention} need attention)</span>}
              </button>
            ))}
          </div>
          {tab === 'upcoming' && <Upcoming state={view} now={now} actions={actions} stale={stale} />}
          {tab === 'all' && <AllItems state={view} now={now} actions={actions} />}
          {tab === 'costs' && <Costs state={state} now={now} actions={actions} />}
          {tab === 'settings' && <Settings state={state} view={view} commit={commit} stale={stale} exportCalendar={actions.exportCalendar} />}
        </div>
      )}
    </div>
  );
}
