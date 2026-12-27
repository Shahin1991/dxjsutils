import React, { useRef, useState } from 'react';
import { CopyButton } from '../../components/CopyButton';
import { describeWhen } from '../dueDates/utils/items';
import { formatDate, status } from '../dueDates/utils/schedule';
import { dueDatesItem, recordsOf, remindersOf } from './utils/records';
import { MAX_FIELDS, TEMPLATES, visibleFields } from './utils/types';

const TONE = { overdue: 'tl-err', dueSoon: 'tl-warn' };

function Value({ field, value }) {
  const [shown, setShown] = useState(false);
  if (!value) return <span className="tl-muted">Not set</span>;
  const text = field.kind === 'date' ? formatDate(value) : value;
  const hidden = field.secret && !shown;
  return (
    <span className="mr-value">
      <span className={field.kind === 'notes' ? 'mr-notes' : ''}>{hidden ? <><span aria-hidden="true">••••••••</span><span className="mr-sr">Hidden</span></> : text}</span>
      {field.secret && <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`${shown ? 'Hide' : 'Show'} ${field.label}`} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>}
      {['text', 'number'].includes(field.kind) && <CopyButton text={value} label="" title={`Copy ${field.label}`} />}
    </span>
  );
}

function RecordRow({ record, type, reminders, now, open, onToggle, actions }) {
  const [asking, setAsking] = useState(false);
  return (
    <li className="mr-record">
      <button type="button" className="mr-record-head" aria-expanded={open} onClick={onToggle}>
        <span className="mr-icon" aria-hidden="true">{type.icon}</span>
        <span className="em-entry-main">
          <span className="em-entry-title">{record.title}</span>
          <span className="tl-muted em-small">{type.name}</span>
          {reminders.map((r) => {
            const item = dueDatesItem(r);
            return <span key={r.fieldId} className={`em-small ${TONE[status(item, now)] || 'tl-muted'}`}>{describeWhen(item, now)}</span>;
          })}
        </span>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="mr-details">
          <dl>
            {visibleFields(type).map((field) => (
              <div key={field.id}>
                <dt>{field.label}</dt>
                <dd><Value field={field} value={record.values[field.id]} /></dd>
              </div>
            ))}
          </dl>
          <div className="tl-row">
            <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Edit ${record.title}`} onClick={() => actions.editRecord(record)}>Edit</button>
            {asking ? (
              <>
                <span>Delete this record?</span>
                <button type="button" className="tl-btn em-danger em-btn-sm" onClick={() => actions.removeRecord(record)}>Delete</button>
                <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => setAsking(false)}>Keep it</button>
              </>
            ) : (
              <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Delete ${record.title}`} onClick={() => setAsking(true)}>Delete</button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

// Every type the user has, then the ready-made ones they have not used yet.
const unusedTemplates = (data) => TEMPLATES.filter((t) => !data.types.some((x) => x.template === t.key));

export function AddPicker({ data, actions }) {
  return (
    <div className="tl-panel">
      <h3 className="em-heading">What would you like to add?</h3>
      <div className="mr-picker">
        {data.types.map((t) => <button key={t.id} type="button" className="tl-btn secondary" onClick={() => actions.addRecord(t)}><span aria-hidden="true">{t.icon}</span> {t.name}</button>)}
        {unusedTemplates(data).map((t) => <button key={t.key} type="button" className="tl-btn secondary" onClick={() => actions.addFromTemplate(t)}><span aria-hidden="true">{t.icon}</span> {t.name}</button>)}
      </div>
      <p className="tl-muted">Something else? <button type="button" className="em-link" onClick={actions.newType}>Make your own record type</button> with the fields you need.</p>
      <button type="button" className="tl-btn secondary" onClick={actions.closePicker}>Cancel</button>
    </div>
  );
}

export function Records({ data, now, openId, setOpenId, actions }) {
  const [query, setQuery] = useState('');
  if (!data.records.length) {
    return (
      <div className="tl-panel">
        <h3 className="em-heading">No records yet</h3>
        <p className="tl-muted">Keep the details of your licence, passport, insurance and other documents here, and be reminded before they run out. If a document isn't in the list, you can describe it yourself.</p>
        <button type="button" className="tl-btn" onClick={actions.openPicker}>Add your first record</button>
      </div>
    );
  }
  const typeOf = (r) => data.types.find((t) => t.id === r.typeId);
  const reminders = remindersOf(data);
  const nextDate = (r) => reminders.filter((x) => x.recordId === r.id).map((x) => x.date).sort()[0] || '9999';
  const q = query.trim().toLowerCase();
  const list = data.records
    .filter((r) => !q || `${r.title} ${typeOf(r).name}`.toLowerCase().includes(q))
    .sort((a, b) => (nextDate(a) < nextDate(b) ? -1 : nextDate(a) > nextDate(b) ? 1 : a.title.localeCompare(b.title)));
  return (
    <div className="tl-panel">
      <div className="em-head-row">
        <h3 className="em-heading">Records <span className="dd-count">{data.records.length}</span></h3>
        <button type="button" className="tl-btn em-btn-sm" onClick={actions.openPicker}>Add a record</button>
      </div>
      {data.records.length > 5 && <input type="search" className="mr-search" aria-label="Find a record" placeholder="Find by name or type" value={query} onChange={(e) => setQuery(e.target.value)} />}
      {!list.length && <p className="tl-muted">No records match.</p>}
      <ul className="em-list">
        {list.map((r) => (
          <RecordRow key={r.id} record={r} type={typeOf(r)} now={now} reminders={reminders.filter((x) => x.recordId === r.id)} open={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)} actions={actions} />
        ))}
      </ul>
    </div>
  );
}

export function Types({ data, actions, error }) {
  const inputRef = useRef(null);
  const describe = (t) => visibleFields(t).map((x) => x.label).join(', ');
  return (
    <>
      <div className="tl-panel">
        <h3 className="em-heading">Your record types</h3>
        <p className="tl-muted">A record type is the list of fields for one kind of document. Make as many as you like, with up to {MAX_FIELDS} fields each.</p>
        <div className="tl-row">
          <button type="button" className="tl-btn" onClick={actions.newType}>New record type</button>
          <button type="button" className="tl-btn secondary" onClick={() => inputRef.current.click()}>Import a type</button>
          <input ref={inputRef} type="file" accept=".json,application/json" hidden aria-label="Record type file" onChange={(e) => { const [file] = e.target.files; e.target.value = ''; if (file) actions.importFile(file); }} />
        </div>
        {error && <p className="tl-err em-error" role="alert">{error}</p>}
        <ul className="em-list">
          {data.types.map((t) => {
            const count = recordsOf(data, t.id).length;
            return (
              <li key={t.id} className="em-entry">
                <div className="em-entry-main">
                  <div className="em-entry-title"><span aria-hidden="true">{t.icon}</span> {t.name}</div>
                  <div className="tl-muted em-small">{describe(t)}</div>
                  <div className="tl-muted em-small">{count === 1 ? '1 record' : `${count} records`}</div>
                </div>
                <div className="em-entry-side" />
                <div className="em-entry-actions mr-wrap">
                  <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Edit ${t.name}`} onClick={() => actions.editType(t)}>Edit</button>
                  <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Copy ${t.name}`} onClick={() => actions.copyType(t)}>Copy</button>
                  <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Export ${t.name}`} title="Saves the fields only, never your records" onClick={() => actions.exportType(t)}>Export</button>
                  <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Delete ${t.name}`} disabled={count > 0} title={count ? 'Delete its records first' : undefined} onClick={() => actions.removeType(t)}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      {unusedTemplates(data).length > 0 && (
        <div className="tl-panel">
          <h3 className="em-heading">Ready-made types</h3>
          <p className="tl-muted">Use one as it is, or change its fields to suit you.</p>
          <ul className="em-list">
            {unusedTemplates(data).map((t) => (
              <li key={t.key} className="em-entry">
                <div className="em-entry-main">
                  <div className="em-entry-title"><span aria-hidden="true">{t.icon}</span> {t.name}</div>
                  <div className="tl-muted em-small">{describe(t)}</div>
                </div>
                <div className="em-entry-side" />
                <div className="em-entry-actions">
                  <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Customise ${t.name}`} onClick={() => actions.customise(t)}>Customise</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
