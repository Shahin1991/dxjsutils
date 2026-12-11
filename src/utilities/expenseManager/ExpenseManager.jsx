import React, { useEffect, useMemo, useRef, useState } from 'react';
import { downloadFile } from '../../utils/clipboard';
import { peekHandoff, useClearHandoff } from '../../utils/handoff';
import { useToolState } from '../../utils/toolState';
import { Activity } from './Activity';
import { EntryForm } from './EntryForm';
import { Groups } from './Groups';
import { Overview } from './Overview';
import { People } from './People';
import { Spending } from './Spending';
import { StatementImport } from './StatementImport';
import { formFromDraft } from './utils/draft';
import { blankForm, entryToForm, removeEntry, saveEntry } from './utils/ledger';
import { STORAGE_KEY, loadLedger, readRecovery, saveLedger } from './utils/store';

const TABS = [['overview', 'Overview'], ['activity', 'Activity'], ['people', 'People'], ['groups', 'Groups'], ['spending', 'Spending']];

export function ExpenseManager() {
  const [{ state, warning, recoverable }, setLedger] = useState(loadLedger);
  const [saveFailed, setSaveFailed] = useState(false);
  const [tab, setTab] = useToolState('tab', 'overview');
  const [form, setForm] = useToolState('form', null);
  const [person, setPerson] = useToolState('person', null);
  const [group, setGroup] = useToolState('group', null);
  const [importing, setImporting] = useToolState('importing', false);
  const [notice, setNotice] = useState(null); // { text, undo?: entry, restore?: state before an import }
  const bodyRef = useRef(null);
  const wasOpen = useRef(false);

  // The Document Reader can send a receipt: open the expense form filled in, for you to check and save.
  const [incoming] = useState(() => peekHandoff('expense-manager')?.draft);
  useClearHandoff('expense-manager');
  useEffect(() => {
    if (incoming) {
      setImporting(false);
      setForm(formFromDraft(incoming, state));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Another window of the app saved: show its records rather than overwrite them on the next save.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setLedger(loadLedger());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // When a form closes, keep keyboard focus in the tool instead of dropping it on the page.
  useEffect(() => {
    const open = Boolean(form) || importing;
    if (wasOpen.current && !open) bodyRef.current?.focus();
    wasOpen.current = open;
  }, [form, importing]);

  const commit = (next, text) => {
    setSaveFailed(!saveLedger(next));
    setLedger((l) => ({ ...l, state: next }));
    // Any later change retires Undo: the deleted entry may name someone who has since been removed.
    setNotice(text ? { text } : null);
  };

  const actions = useMemo(() => ({
    add: (kind, preset) => setForm(blankForm(kind, state, preset)),
    edit: (entry) => setForm(entryToForm(entry)),
    remove: (entry) => {
      const next = removeEntry(state, entry.id);
      setSaveFailed(!saveLedger(next));
      setLedger((l) => ({ ...l, state: next }));
      setNotice({ text: `Deleted “${entry.description}”.`, undo: entry });
    },
    setTab,
    openPerson: (id) => {
      setPerson(id);
      setTab('people');
    },
    openGroup: (id) => {
      setGroup(id);
      setTab('groups');
    },
  }), [state, setForm, setTab, setPerson, setGroup]);

  const undo = () => (notice.restore ? commit(notice.restore, 'The import was undone.') : commit(saveEntry(state, notice.undo), 'Entry restored.'));

  // The whole import can be undone until the next change, like a deleted entry.
  const imported = (next, count, fileName) => {
    const before = state;
    setSaveFailed(!saveLedger(next));
    setLedger((l) => ({ ...l, state: next }));
    setNotice({ text: `Imported ${count} ${count === 1 ? 'expense' : 'expenses'} from ${fileName}.`, restore: before });
    setImporting(false);
    setTab('activity');
  };

  const save = (entry) => {
    commit(saveEntry(state, entry), `Saved “${entry.description}”.`);
    setForm(null);
  };

  const shared = { state, actions, commit };

  return (
    <div className="tl-container em-container">
      <h2 className="tl-title">💸 Expense Manager</h2>
      <p className="tl-desc">Track what you spend, split bills, and keep count of money you lend and borrow. Stored on this device only.</p>

      {saveFailed && <p className="tl-err em-error" role="alert">Your last change could not be saved. Storage may be full or blocked, so download a backup before closing the app.</p>}
      {warning && (
        <p className="tl-warn em-error" role="alert">
          {warning}{' '}
          {recoverable && readRecovery() && (
            <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => downloadFile('expenses-unreadable-data.json', readRecovery(), 'application/json')}>Download the old data</button>
          )}
        </p>
      )}
      {notice && (
        <p className="em-notice" role="status">
          {notice.text}{' '}
          {(notice.undo || notice.restore) && <button type="button" className="tl-btn secondary em-btn-sm" onClick={undo}>Undo</button>}
          <button type="button" className="em-link em-dismiss" aria-label="Dismiss message" onClick={() => setNotice(null)}>×</button>
        </p>
      )}

      {form && <EntryForm form={form} setForm={setForm} state={state} commit={commit} onSave={save} onCancel={() => setForm(null)} />}
      {!form && importing && <StatementImport state={state} onImport={imported} onCancel={() => setImporting(false)} />}
      {!form && !importing && (
        <div ref={bodyRef} tabIndex={-1} className="em-body">
          <div className="tl-row tl-gap">
            <button type="button" className="tl-btn" onClick={() => actions.add('expense')}>Add expense</button>
            <button type="button" className="tl-btn secondary" onClick={() => actions.add('loan')}>Lend or borrow</button>
            <button type="button" className="tl-btn secondary" onClick={() => actions.add('payment')}>Record payment</button>
            <button type="button" className="tl-btn secondary" onClick={() => setImporting(true)}>Import statement</button>
          </div>
          <div className="tl-row fc-tabs em-tabs" role="tablist" aria-label="Expense Manager sections">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={id === tab}
                className={`tl-btn ${id === tab ? '' : 'secondary'}`}
                onClick={() => {
                  setTab(id);
                  if (id === 'people') setPerson(null);
                  if (id === 'groups') setGroup(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === 'overview' && <Overview {...shared} />}
          {tab === 'activity' && <Activity {...shared} />}
          {tab === 'people' && <People {...shared} selected={person} onSelect={setPerson} />}
          {tab === 'groups' && <Groups {...shared} selected={group} onSelect={setGroup} />}
          {tab === 'spending' && <Spending {...shared} />}
        </div>
      )}
    </div>
  );
}
