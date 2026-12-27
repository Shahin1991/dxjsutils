import React, { useEffect, useMemo, useRef, useState } from 'react';
import { downloadFile } from '../../utils/clipboard';
import { handoff, peekHandoff, useClearHandoff } from '../../utils/handoff';
import { askToPersist } from '../../utils/storage';
import { today } from '../dueDates/utils/schedule';
import { LockSettings, UnlockPanel } from './Lock';
import { RecordForm } from './RecordForm';
import { TypeEditor } from './TypeEditor';
import { AddPicker, Records, Types } from './Views';
import { blankRecord, removeRecord, removeType, saveRecord, saveType, usedFields } from './utils/records';
import { STORAGE_KEY, dropUnlockedCopies, isSaving, loadStore, queueSave, readRecovery, unlock, whenSaved } from './utils/store';
import { blankType, duplicateType, exportType, importType, typeFileName, typeFromTemplate } from './utils/types';

const TABS = [['records', 'Records'], ['types', 'Record types'], ['lock', 'Lock']];
const IDLE_MS = 10 * 60 * 1000;
const NOT_SAVED = 'Your last change could not be saved. Storage may be full or blocked, so keep a copy of it before closing the app.';

// The passphrase and the open records live only in this component, so leaving the tool locks them.
// For the same reason forms are not kept as drafts, unlike in other tools.
export function MyRecords() {
  const [store, setStore] = useState(loadStore); // { data } or { locked }, plus any warning
  const [hasLock, setHasLock] = useState(() => Boolean(store.locked));
  const [saveFailed, setSaveFailed] = useState(false);
  const [tab, setTab] = useState('records');
  const [screen, setScreen] = useState(null); // { name: 'pick' } | { name: 'record', type, record } | { name: 'type', type, isNew }
  const [notice, setNotice] = useState(null); // { text, undo?: previous data }
  const [typeError, setTypeError] = useState('');
  const [incoming] = useState(() => peekHandoff('my-records')?.recordId || null);
  useClearHandoff('my-records');
  const [openId, setOpenId] = useState(incoming);
  const passphrase = useRef(null);
  const bodyRef = useRef(null);
  const { data } = store;
  const now = today();

  // Came back before the last save had finished: show what it saved.
  useEffect(() => {
    if (!isSaving()) return;
    whenSaved().then(() => {
      const next = loadStore();
      setHasLock(Boolean(next.locked));
      setStore(next);
    });
  }, []);

  const persist = async (value) => {
    const ok = await queueSave(value, passphrase.current);
    setSaveFailed(!ok);
    return ok;
  };

  const commit = (value, text, undo) => {
    if (!data.records.length && value.records.length) askToPersist();
    setStore({ data: value });
    setNotice(text ? { text, undo } : null);
    return persist(value);
  };

  const lockNow = async () => {
    if (!(await whenSaved())) return; // never throw away changes that are not on disk
    passphrase.current = null;
    setScreen(null);
    setNotice(null);
    setOpenId(null);
    setStore(loadStore());
  };
  const lockRef = useRef(lockNow);
  lockRef.current = lockNow;

  // Lock after ten minutes without a key press or a click.
  const isOpen = Boolean(data) && hasLock;
  useEffect(() => {
    if (!isOpen) return undefined;
    let timer;
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => lockRef.current(), IDLE_MS);
    };
    restart();
    window.addEventListener('keydown', restart);
    window.addEventListener('pointerdown', restart);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', restart);
      window.removeEventListener('pointerdown', restart);
    };
  }, [isOpen]);

  // Another window saved: show its records, so this one does not overwrite them.
  useEffect(() => {
    const onStorage = async (e) => {
      if (e.key !== STORAGE_KEY) return;
      let next = loadStore();
      if (next.locked && passphrase.current) {
        try {
          next = { data: await unlock(next.locked, passphrase.current) };
        } catch (err) {
          passphrase.current = null; // the passphrase was changed there
        }
      }
      if (next.data && !next.locked && !e.newValue?.includes('"locked"')) passphrase.current = null;
      setHasLock(Boolean(next.locked || passphrase.current));
      setScreen(null);
      setStore(next);
      setNotice({ text: 'Your records were changed in another window, so they were reloaded here.' });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const close = () => {
    setScreen(null);
    setTimeout(() => bodyRef.current?.focus(), 0);
  };

  const actions = useMemo(() => {
    if (!data) return {};
    const editType = (type, isNew) => {
      setNotice(null);
      setTypeError('');
      setScreen({ name: 'type', type, isNew });
    };
    const addRecord = (type) => setScreen({ name: 'record', type, record: blankRecord(type) });
    return {
      openPicker: () => { setNotice(null); setScreen({ name: 'pick' }); },
      closePicker: close,
      addRecord,
      addFromTemplate: (t) => addRecord(typeFromTemplate(t)),
      editRecord: (record) => { setNotice(null); setScreen({ name: 'record', type: data.types.find((t) => t.id === record.typeId), record }); },
      removeRecord: (record) => commit(removeRecord(data, record.id), `Deleted ${record.title}.`, data),
      newType: () => editType(blankType(), true),
      editType: (t) => editType(t, false),
      customise: (t) => editType(typeFromTemplate(t), true),
      copyType: (t) => editType(duplicateType(t), true),
      removeType: (t) => commit(removeType(data, t.id), `Deleted ${t.name}.`, data),
      exportType: (t) => downloadFile(typeFileName(t), exportType(t), 'application/json'),
      importFile: async (file) => {
        setTypeError('');
        const res = importType(await file.text());
        if (res.error) setTypeError(`${file.name}: ${res.error}`);
        else editType(res.type, true); // shown first, saved only if the user agrees
      },
    };
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (pass) => {
    await whenSaved();
    const opened = await unlock(loadStore().locked || store.locked, pass);
    passphrase.current = pass;
    setStore({ data: opened });
  };

  const setLock = async (pass) => {
    passphrase.current = pass;
    setHasLock(Boolean(pass));
    const ok = await commit(data, '');
    if (!ok) return;
    if (pass) dropUnlockedCopies();
    setNotice({ text: pass ? 'The lock is on. Your records are encrypted on this device.' : 'The lock is off.' });
  };

  const onSaveType = (type) => {
    const wasNew = screen.isNew;
    commit(saveType(data, type), `Saved ${type.name}.${wasNew ? ' You can add records with it now.' : ''}`);
    setTab('types');
    close();
  };

  const onSaveRecord = (record) => {
    commit(saveRecord(data, record, screen.type), `Saved ${record.title}.`);
    setOpenId(record.id);
    setTab('records');
    close();
  };

  return (
    <div className="tl-container em-container dd-container mr-container">
      <h2 className="tl-title">🪪 My Records</h2>
      <p className="tl-desc">Keep the details of licences, IDs, policies and anything else you define, with a reminder before they run out. Stored on this device only.</p>

      {saveFailed && <p className="tl-err em-error" role="alert">{NOT_SAVED}</p>}
      {store.warning && (
        <p className="tl-warn em-error" role="alert">
          {store.warning}{' '}
          {store.recoverable && readRecovery() && <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => downloadFile('my-records-unreadable-data.json', readRecovery(), 'application/json')}>Download the old data</button>}
        </p>
      )}
      {notice && (
        <p className="em-notice" role="status">
          {notice.text}{' '}
          {notice.undo && data && <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => commit(notice.undo, 'Undone.')}>Undo</button>}
          <button type="button" className="em-link em-dismiss" aria-label="Dismiss message" onClick={() => setNotice(null)}>×</button>
        </p>
      )}

      {!data && <UnlockPanel onUnlock={open} />}
      {data && screen?.name === 'pick' && <AddPicker data={data} actions={actions} />}
      {data && screen?.name === 'record' && <RecordForm type={screen.type} initial={screen.record} onSave={onSaveRecord} onCancel={close} />}
      {data && screen?.name === 'type' && <TypeEditor key={screen.type.id} initial={screen.type} isNew={screen.isNew} used={usedFields(data, screen.type.id)} onSave={onSaveType} onCancel={close} />}
      {data && !screen && (
        <div ref={bodyRef} tabIndex={-1} className="em-body">
          <div className="tl-row fc-tabs em-tabs" role="tablist" aria-label="My Records sections">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={id === tab} className={`tl-btn ${id === tab ? '' : 'secondary'}`} onClick={() => setTab(id)}>{label}</button>
            ))}
            {hasLock && <button type="button" className="tl-btn secondary mr-lock-now" onClick={lockNow}>🔒 Lock now</button>}
          </div>
          {tab === 'records' && (
            <>
              <Records data={data} now={now} openId={openId} setOpenId={setOpenId} actions={actions} />
              {data.records.length > 0 && (
                <p className="tl-muted">
                  Reminder dates also show in Due Dates, where you can turn on notifications or send them to your calendar.{' '}
                  <button type="button" className="em-link" onClick={() => whenSaved().then(() => handoff('due-dates', {}))}>Open Due Dates</button>
                  {!hasLock && <> These records are not encrypted. <button type="button" className="em-link" onClick={() => setTab('lock')}>Add a passphrase</button></>}
                </p>
              )}
            </>
          )}
          {tab === 'types' && <Types data={data} actions={actions} error={typeError} />}
          {tab === 'lock' && <LockSettings key={String(hasLock)} locked={hasLock} onSet={setLock} onRemove={() => setLock(null)} />}
        </div>
      )}
    </div>
  );
}
