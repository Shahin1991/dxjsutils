import React, { useEffect, useRef, useState } from 'react';
import { CURRENCIES } from '../expenseManager/utils/money';
import { CATEGORIES, KINDS, MAX_LEAD_DAYS, changeKind, formToItem } from './utils/items';

function Field({ id, label, wide, hint, children }) {
  return (
    <div className={wide ? 'em-wide' : ''}>
      <label className="tl-label" htmlFor={id}>{label}</label>
      {children}
      {hint && <p className="tl-muted em-small" id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}

const UNIT_OPTIONS = [['month', 'months'], ['year', 'years'], ['week', 'weeks'], ['day', 'days'], ['once', "doesn't repeat"]];

export function ItemForm({ form, setForm, existing, onSave, onCancel }) {
  const [error, setError] = useState('');
  const firstRef = useRef(null);
  const patch = (changes) => setForm((f) => ({ ...f, ...changes }));
  const k = KINDS[form.kind];

  useEffect(() => {
    firstRef.current?.focus();
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const res = formToItem(form, existing);
    if (res.error) setError(res.error);
    else onSave(res.item);
  };

  const passportHint = form.kind === 'renewal' && /passport/i.test(form.name) && Number(form.leadDays) < 180
    ? "Many countries want 6 months' validity left on a passport, so 180 days' warning is safer."
    : null;

  return (
    <form className="tl-panel em-form-panel" onSubmit={submit} noValidate>
      <h3 className="em-heading">{form.id ? `Edit ${existing?.name || 'item'}` : 'Add something to track'}</h3>
      <div className="em-form">
        <fieldset className="em-seg">
          <legend className="tl-label">What is it?</legend>
          {Object.entries(KINDS).map(([id, def]) => (
            <label key={id} className={`em-seg-opt ${form.kind === id ? 'on' : ''}`}>
              <input type="radio" name="dd-kind" value={id} checked={form.kind === id} onChange={() => setForm((f) => changeKind(f, id))} />
              {def.label}
            </label>
          ))}
        </fieldset>

        <Field id="dd-name" label="Name" wide>
          <input id="dd-name" ref={firstRef} value={form.name} onChange={(e) => patch({ name: e.target.value })} placeholder={k.name} maxLength={120} />
        </Field>

        <Field id="dd-amount" label={form.kind === 'trial' ? 'Price after the trial (optional)' : 'Amount (optional)'}>
          <input id="dd-amount" inputMode="decimal" value={form.amount} onChange={(e) => patch({ amount: e.target.value })} placeholder="0.00" />
        </Field>
        <Field id="dd-currency" label="Currency">
          <select id="dd-currency" value={form.currency} onChange={(e) => patch({ currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field id="dd-start" label={k.dateLabel} hint={form.kind === 'trial' ? 'You will be told to cancel by the day before.' : null}>
          <input id="dd-start" type="date" value={form.start} onChange={(e) => patch({ start: e.target.value })} />
        </Field>

        {form.kind !== 'trial' && (
          <div>
            <span className="tl-label" id="dd-repeat-label">Repeats</span>
            <div className="dd-inline" role="group" aria-labelledby="dd-repeat-label">
              {form.unit !== 'once' && <span>every</span>}
              {form.unit !== 'once' && <input id="dd-every" aria-label="Repeat every" inputMode="numeric" value={form.every} onChange={(e) => patch({ every: e.target.value })} />}
              <select id="dd-unit" aria-label="Repeat unit" value={form.unit} onChange={(e) => patch({ unit: e.target.value })}>
                {UNIT_OPTIONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            </div>
          </div>
        )}
        {form.kind !== 'trial' && form.unit !== 'once' && (
          <Field id="dd-end" label="Last date (optional)" hint="For a loan or contract that stops.">
            <input id="dd-end" type="date" value={form.end} onChange={(e) => patch({ end: e.target.value })} />
          </Field>
        )}

        <div>
          <label className="tl-label" htmlFor="dd-lead">Warn me</label>
          <div className="dd-inline">
            <input id="dd-lead" inputMode="numeric" value={form.leadDays} onChange={(e) => patch({ leadDays: e.target.value })} aria-describedby={passportHint ? 'dd-lead-hint' : undefined} />
            <span>days before</span>
          </div>
          {passportHint && <p className="tl-warn em-small" id="dd-lead-hint">{passportHint}</p>}
          {!passportHint && <p className="tl-muted em-small">0 to {MAX_LEAD_DAYS} days.</p>}
        </div>
        <Field id="dd-category" label="Category">
          <select id="dd-category" value={form.category} onChange={(e) => patch({ category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field id="dd-notes" label="Notes (optional)" wide>
          <input id="dd-notes" value={form.notes} onChange={(e) => patch({ notes: e.target.value })} placeholder="Pay in the app, not by card" />
        </Field>
      </div>
      {error && <p className="tl-err em-error" role="alert">{error}</p>}
      <div className="tl-row tl-gap">
        <button type="submit" className="tl-btn">Save</button>
        <button type="button" className="tl-btn secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
