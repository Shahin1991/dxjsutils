import React, { useEffect, useRef, useState } from 'react';
import { FIELD_KINDS, blankField, finishType, visibleFields } from './utils/types';

function FieldEditor({ field, index, count, used, patch, move, remove }) {
  const id = `mr-t-${field.id}`;
  const name = field.label.trim() || `field ${index + 1}`;
  return (
    <li className="mr-field">
      <div className="em-form">
        <div>
          <label className="tl-label" htmlFor={`${id}-label`}>Field name</label>
          <input id={`${id}-label`} data-field-name="" value={field.label} maxLength={60} placeholder="Expiry date" onChange={(e) => patch({ label: e.target.value })} />
        </div>
        <div>
          <label className="tl-label" htmlFor={`${id}-kind`}>Kind</label>
          <select id={`${id}-kind`} value={field.kind} disabled={used} aria-describedby={used ? `${id}-used` : undefined} onChange={(e) => patch({ kind: e.target.value })}>
            {Object.entries(FIELD_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          {used && <p className="tl-muted em-small" id={`${id}-used`}>Records already use this, so its kind can't change. Add a new field instead.</p>}
        </div>
        {field.kind === 'text' && (
          <div>
            <label className="tl-label" htmlFor={`${id}-format`}>Must look like (optional)</label>
            <input id={`${id}-format`} value={field.format || ''} maxLength={40} placeholder="AAAAA9999A" aria-describedby={`${id}-format-hint`} onChange={(e) => patch({ format: e.target.value })} />
            <p className="tl-muted em-small" id={`${id}-format-hint`}>A is a letter, 9 is a digit, * is either.</p>
          </div>
        )}
        {field.kind === 'choice' && (
          <div>
            <label className="tl-label" htmlFor={`${id}-options`}>Choices, one per line</label>
            <textarea id={`${id}-options`} rows={4} value={(field.options || []).join('\n')} onChange={(e) => patch({ options: e.target.value.split('\n') })} />
          </div>
        )}
      </div>
      <div className="tl-row mr-field-options">
        <label className="tl-check"><input type="checkbox" checked={field.required} onChange={(e) => patch({ required: e.target.checked })} /> Required</label>
        {field.kind !== 'date' && field.kind !== 'yesno' && (
          <label className="tl-check"><input type="checkbox" checked={field.secret} onChange={(e) => patch({ secret: e.target.checked })} /> Hide until I press Show</label>
        )}
        {field.kind === 'date' && (
          <label className="tl-check"><input type="checkbox" checked={field.remind !== null} onChange={(e) => patch({ remind: e.target.checked ? 30 : null })} /> Remind me</label>
        )}
        {field.kind === 'date' && field.remind !== null && (
          <span className="dd-inline">
            <input inputMode="numeric" aria-label={`Days before ${name} to remind`} value={field.remind} onChange={(e) => patch({ remind: /^\d{1,4}$/.test(e.target.value) ? Number(e.target.value) : '' })} />
            <span>days before</span>
          </span>
        )}
        <span className="mr-field-actions">
          <button type="button" className="tl-btn secondary em-btn-sm" disabled={index === 0} aria-label={`Move ${name} up`} onClick={() => move(-1)}>↑</button>
          <button type="button" className="tl-btn secondary em-btn-sm" disabled={index === count - 1} aria-label={`Move ${name} down`} onClick={() => move(1)}>↓</button>
          <button type="button" className="tl-btn secondary em-btn-sm" disabled={count === 1} aria-label={`Remove ${name}`} onClick={remove}>Remove</button>
        </span>
      </div>
    </li>
  );
}

export function TypeEditor({ initial, isNew, used, onSave, onCancel }) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState('');
  const rootRef = useRef(null);
  const focusLast = useRef(false);
  const shown = visibleFields(draft);
  const removed = draft.fields.filter((x) => x.removed);

  useEffect(() => {
    rootRef.current?.querySelector('#mr-type-name')?.focus();
  }, []);
  useEffect(() => {
    if (!focusLast.current) return;
    focusLast.current = false;
    [...rootRef.current.querySelectorAll('[data-field-name]')].pop()?.focus();
  }, [draft.fields.length]);

  const setFields = (change) => setDraft((d) => ({ ...d, fields: change(d.fields) }));
  const patchField = (id, changes) => setFields((list) => list.map((x) => (x.id === id ? { ...x, ...changes } : x)));
  // Swaps with the neighbour the user can see, stepping over removed fields.
  const move = (index, by) => setFields((list) => {
    const visible = list.filter((x) => !x.removed);
    [visible[index], visible[index + by]] = [visible[index + by], visible[index]];
    return [...visible, ...list.filter((x) => x.removed)];
  });
  const remove = (field) => {
    if (used.has(field.id)) patchField(field.id, { removed: true });
    else setFields((list) => list.filter((x) => x.id !== field.id));
  };
  const restore = (id) => setFields((list) => list.map(({ removed: gone, ...x }) => (x.id === id || !gone ? x : { ...x, removed: gone })));

  const submit = (e) => {
    e.preventDefault();
    const res = finishType(draft);
    if (res.error) setError(res.error);
    else onSave(res.type);
  };

  return (
    <form ref={rootRef} className="tl-panel em-form-panel" onSubmit={submit} noValidate>
      <h3 className="em-heading">{isNew ? 'New record type' : `Edit ${initial.name}`}</h3>
      <div className="em-form">
        <div>
          <label className="tl-label" htmlFor="mr-type-name">What is it called?</label>
          <input id="mr-type-name" value={draft.name} maxLength={60} placeholder="Indian PAN Card" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </div>
        <div>
          <label className="tl-label" htmlFor="mr-type-icon">Icon (an emoji)</label>
          <input id="mr-type-icon" value={draft.icon} maxLength={16} onChange={(e) => setDraft({ ...draft, icon: e.target.value })} />
        </div>
      </div>
      <h4 className="em-subheading">Fields</h4>
      <ol className="em-list">
        {shown.map((x, i) => (
          <FieldEditor key={x.id} field={x} index={i} count={shown.length} used={used.has(x.id)} patch={(c) => patchField(x.id, c)} move={(by) => move(i, by)} remove={() => remove(x)} />
        ))}
      </ol>
      <button type="button" className="tl-btn secondary tl-gap" onClick={() => { focusLast.current = true; setFields((list) => [...list, blankField()]); }}>Add a field</button>
      {removed.length > 0 && (
        <>
          <h4 className="em-subheading">Removed fields</h4>
          <p className="tl-muted em-small">These are hidden, but what you saved in them is kept.</p>
          <ul className="em-list">
            {removed.map((x) => (
              <li key={x.id} className="tl-row">
                <span>{x.label}</span>
                <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Put back ${x.label}`} onClick={() => restore(x.id)}>Put back</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p className="tl-err em-error" role="alert">{error}</p>}
      <div className="tl-row tl-gap">
        <button type="submit" className="tl-btn">Save record type</button>
        <button type="button" className="tl-btn secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
