import React, { useEffect, useRef, useState } from 'react';
import { finishRecord } from './utils/records';
import { visibleFields } from './utils/types';

function Input({ field, id, value, onChange, invalid, describedBy }) {
  const common = { id, value, onChange: (e) => onChange(e.target.value), 'aria-invalid': invalid || undefined, 'aria-describedby': describedBy, autoComplete: 'off' };
  if (field.kind === 'date') return <input type="date" {...common} />;
  if (field.kind === 'notes') return <textarea rows={3} {...common} />;
  if (field.kind === 'choice' || field.kind === 'yesno') {
    const options = field.kind === 'yesno' ? ['Yes', 'No'] : field.options;
    return (
      <select {...common}>
        <option value="">Choose…</option>
        {/* A choice that was later taken out of the type is still this record's value. */}
        {value && !options.includes(value) && <option value={value}>{value}</option>}
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  return <input inputMode={field.kind === 'number' ? 'decimal' : undefined} spellCheck={false} placeholder={field.format || ''} {...common} />;
}

// The whole form comes from the record type: nothing here knows about any particular document.
export function RecordForm({ type, initial, onSave, onCancel }) {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const formRef = useRef(null);

  useEffect(() => {
    formRef.current?.querySelector('input')?.focus();
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const res = finishRecord(form, type);
    if (res.record) {
      onSave(res.record);
      return;
    }
    setErrors(res.errors);
    const first = ['title', ...visibleFields(type).map((x) => x.id)].find((id) => res.errors[id]);
    formRef.current?.querySelector(`#mr-${first}`)?.focus();
  };

  return (
    <form ref={formRef} className="tl-panel em-form-panel" onSubmit={submit} noValidate>
      <h3 className="em-heading"><span aria-hidden="true">{type.icon}</span> {initial.id ? `Edit ${initial.title}` : `Add ${type.name}`}</h3>
      <div className="em-form">
        <div className="em-wide">
          <label className="tl-label" htmlFor="mr-title">Name for this record (required)</label>
          <input id="mr-title" value={form.title} maxLength={120} placeholder={`Sara's ${type.name}`} autoComplete="off" aria-invalid={Boolean(errors.title) || undefined} aria-describedby={errors.title ? 'mr-title-error' : undefined} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          {errors.title && <p className="tl-err em-small" id="mr-title-error">{errors.title}</p>}
        </div>
        {visibleFields(type).map((field) => {
          const id = `mr-${field.id}`;
          const error = errors[field.id];
          return (
            <div key={field.id} className={field.kind === 'notes' ? 'em-wide' : ''}>
              <label className="tl-label" htmlFor={id}>{field.label}{field.required ? ' (required)' : ''}</label>
              <Input field={field} id={id} value={form.values[field.id] || ''} invalid={Boolean(error)} describedBy={error ? `${id}-error` : undefined} onChange={(v) => setForm((s) => ({ ...s, values: { ...s.values, [field.id]: v } }))} />
              {error && <p className="tl-err em-small" id={`${id}-error`}>{error}</p>}
              {!error && field.kind === 'date' && field.remind !== null && <p className="tl-muted em-small">Reminds you {field.remind === 0 ? 'on the day' : `${field.remind} day${field.remind === 1 ? '' : 's'} before`}.</p>}
            </div>
          );
        })}
      </div>
      {Object.keys(errors).length > 0 && <p className="tl-err em-error" role="alert">Some details need fixing before this can be saved.</p>}
      <div className="tl-row tl-gap">
        <button type="submit" className="tl-btn">Save</button>
        <button type="button" className="tl-btn secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
