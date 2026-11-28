import React, { useEffect, useRef, useState } from 'react';
import { CATEGORIES, ME, SPLIT_MODES, addPerson, directBalances, formToEntry, groupOf, nameOf, updateGroup } from './utils/ledger';
import { CURRENCIES, allocate, formatMoney, parseMoney, splitAmount } from './utils/money';
import { InlineError, balanceSentence } from './shared';

const TITLES = {
  expense: ['Add an expense', 'Edit expense'],
  loan: ['Lend or borrow', 'Edit loan'],
  payment: ['Record a payment', 'Edit payment'],
};

export function Segmented({ legend, name, value, options, onChange }) {
  return (
    <fieldset className="em-seg">
      <legend className="tl-label">{legend}</legend>
      {options.map(([val, label]) => (
        <label key={val} className={`em-seg-opt ${value === val ? 'on' : ''}`}>
          <input type="radio" name={name} value={val} checked={value === val} onChange={() => onChange(val)} />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

export function Field({ id, label, wide, children }) {
  return (
    <div className={wide ? 'em-wide' : ''}>
      <label className="tl-label" htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

function AddPersonInline({ state, commit, groupId, onAdded }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const add = () => {
    const res = addPerson(state, name);
    if (res.error) {
      setError(res.error);
      return;
    }
    let next = res.state;
    if (groupId) next = updateGroup(next, groupId, { members: [...groupOf(next, groupId).members, res.id] }).state;
    commit(next);
    setName('');
    setError('');
    onAdded(res.id);
  };
  return (
    <div className="em-wide">
      <div className="em-inline-add">
        <input
          aria-label="New person's name"
          placeholder="Add someone new"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="tl-btn secondary" onClick={add} disabled={!name.trim()}>Add person</button>
      </div>
      <InlineError>{error}</InlineError>
    </div>
  );
}

function PersonSelect({ id, label, value, onChange, state }) {
  return (
    <Field id={id} label={label}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a person</option>
        {state.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </Field>
  );
}

// Live figures beside each person, and how much is left to hand out in exact or percentage mode.
function splitPreview(form) {
  const parsed = parseMoney(form.amount, form.currency);
  const amount = parsed.error ? null : parsed.value;
  const none = { shares: {}, left: null };
  if (!form.participants?.length) return none;
  if (form.mode === 'exact') {
    if (amount === null) return none;
    let used = 0;
    form.participants.forEach((id) => {
      const v = parseMoney(form.values[id], form.currency);
      if (!v.error) used += v.value;
    });
    return { shares: {}, left: amount - used === 0 ? null : `${formatMoney(Math.abs(amount - used), form.currency)} ${amount - used > 0 ? 'left to assign' : 'over the total'}` };
  }
  if (form.mode === 'percent') {
    const total = form.participants.reduce((sum, id) => sum + (Number(form.values[id]) || 0), 0);
    const gap = Number((100 - total).toFixed(4));
    const weights = form.participants.map((id) => Number(form.values[id]) || 0);
    const shares = amount && total > 0 && gap === 0 ? allocate(amount, form.participants, weights) : {};
    return { shares, left: gap === 0 ? null : `${Math.abs(gap)}% ${gap > 0 ? 'left to assign' : 'over 100%'}` };
  }
  if (amount === null || amount === 0) return none;
  const res = splitAmount(amount, form.currency, form.mode, form.participants, form.values);
  return { shares: res.shares || {}, left: null };
}

function SplitFields({ form, patch, state, commit }) {
  const group = form.groupId ? groupOf(state, form.groupId) : null;
  const candidates = group ? group.members : [ME, ...state.people.map((p) => p.id)];
  const preview = splitPreview(form);
  const toggle = (id) => patch({ participants: form.participants.includes(id) ? form.participants.filter((p) => p !== id) : candidates.filter((c) => form.participants.includes(c) || c === id) });
  const setGroup = (groupId) => {
    const next = groupId ? groupOf(state, groupId) : null;
    patch({ groupId, participants: next ? [...next.members] : [ME], paidBy: ME, values: {} });
  };
  const hint = { exact: 'Amount', percent: '%', shares: 'Shares' }[form.mode];

  return (
    <>
      <Field id="em-group" label="Group (optional)">
        <select id="em-group" value={form.groupId} onChange={(e) => setGroup(e.target.value)}>
          <option value="">No group</option>
          {state.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </Field>
      <Field id="em-paid-by" label="Paid by">
        <select id="em-paid-by" value={form.paidBy} onChange={(e) => patch({ paidBy: e.target.value })}>
          {candidates.map((id) => <option key={id} value={id}>{nameOf(state, id)}</option>)}
        </select>
      </Field>
      <Field id="em-mode" label="Split">
        <select id="em-mode" value={form.mode} onChange={(e) => patch({ mode: e.target.value, values: {} })}>
          {SPLIT_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </Field>
      <fieldset className="em-wide em-people">
        <legend className="tl-label">Split between</legend>
        {candidates.map((id) => {
          const on = form.participants.includes(id);
          return (
            <div key={id} className="em-person-row">
              <label className="tl-check em-person-name">
                <input type="checkbox" checked={on} onChange={() => toggle(id)} />
                {nameOf(state, id)}
              </label>
              {on && hint && (
                <input
                  className="em-share-input"
                  inputMode="decimal"
                  aria-label={`${hint} for ${nameOf(state, id)}`}
                  placeholder={hint}
                  value={form.values[id] ?? ''}
                  onChange={(e) => patch({ values: { ...form.values, [id]: e.target.value } })}
                />
              )}
              <span className="em-share-figure tl-muted">
                {on && preview.shares[id] ? formatMoney(preview.shares[id], form.currency) : ''}
              </span>
            </div>
          );
        })}
        {preview.left && <p className="tl-muted em-small" aria-live="polite">{preview.left}</p>}
      </fieldset>
      <AddPersonInline
        state={state}
        commit={commit}
        groupId={form.groupId}
        onAdded={(id) => patch({ participants: [...form.participants, id] })}
      />
    </>
  );
}

function CurrentBalance({ state, person }) {
  if (!person) return null;
  const list = Object.entries(directBalances(state)[person] || {});
  const name = nameOf(state, person);
  return (
    <p className="tl-muted em-small em-wide">
      {list.length ? `Right now: ${list.map(([c, n]) => balanceSentence(name, n, c)).join(', ')}.` : `You and ${name} are settled up right now.`}
    </p>
  );
}

function PaymentFields({ form, patch, state }) {
  const group = form.groupId ? groupOf(state, form.groupId) : null;
  return (
    <>
      <Field id="em-pay-group" label="Group (optional)">
        <select id="em-pay-group" value={form.groupId} onChange={(e) => patch({ groupId: e.target.value, from: ME, to: '', person: '' })}>
          <option value="">No group</option>
          {state.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </Field>
      {group ? (
        <>
          <Field id="em-from" label="Who paid">
            <select id="em-from" value={form.from} onChange={(e) => patch({ from: e.target.value })}>
              <option value="">Choose a person</option>
              {group.members.map((id) => <option key={id} value={id}>{nameOf(state, id)}</option>)}
            </select>
          </Field>
          <Field id="em-to" label="Who received it">
            <select id="em-to" value={form.to} onChange={(e) => patch({ to: e.target.value })}>
              <option value="">Choose a person</option>
              {group.members.map((id) => <option key={id} value={id}>{nameOf(state, id)}</option>)}
            </select>
          </Field>
        </>
      ) : (
        <>
          <Segmented legend="Direction" name="em-direction" value={form.direction} onChange={(direction) => patch({ direction })} options={[['paid', 'I paid them'], ['received', 'They paid me']]} />
          <PersonSelect id="em-person" label="Person" value={form.person} onChange={(person) => patch({ person })} state={state} />
          <CurrentBalance state={state} person={form.person} />
        </>
      )}
    </>
  );
}

export function EntryForm({ form, setForm, state, commit, onSave, onCancel }) {
  const firstRef = useRef(null);
  const [error, setError] = useState('');
  const patch = (changes) => {
    setError('');
    setForm((f) => ({ ...f, ...changes }));
  };

  useEffect(() => {
    firstRef.current?.focus();
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const res = formToEntry(form, state);
    if (res.error) setError(res.error);
    else onSave(res.entry);
  };

  const { kind } = form;
  return (
    <form className="tl-panel em-form-panel" onSubmit={submit} noValidate>
      <h3 className="em-heading">{TITLES[kind][form.id ? 1 : 0]}</h3>
      <div className="em-form">
        {kind === 'expense' && (
          <Field id="em-description" label="What was it for?" wide>
            <input id="em-description" ref={firstRef} value={form.description} onChange={(e) => patch({ description: e.target.value })} placeholder="Dinner at the marina" />
          </Field>
        )}
        {kind === 'loan' && (
          <Segmented legend="Direction" name="em-direction" value={form.direction} onChange={(direction) => patch({ direction })} options={[['lent', 'I lent money'], ['borrowed', 'I borrowed money']]} />
        )}
        {kind === 'loan' && <PersonSelect id="em-person" label={form.direction === 'lent' ? 'Lent to' : 'Borrowed from'} value={form.person} onChange={(person) => patch({ person })} state={state} />}
        {kind === 'loan' && <AddPersonInline state={state} commit={commit} onAdded={(person) => patch({ person })} />}
        {kind === 'loan' && <CurrentBalance state={state} person={form.person} />}
        {kind === 'payment' && <PaymentFields form={form} patch={patch} state={state} />}
        {kind === 'payment' && !form.groupId && <AddPersonInline state={state} commit={commit} onAdded={(person) => patch({ person })} />}

        <Field id="em-amount" label="Amount">
          <input id="em-amount" ref={kind === 'expense' ? undefined : firstRef} inputMode="decimal" value={form.amount} onChange={(e) => patch({ amount: e.target.value })} placeholder="0.00" />
        </Field>
        <Field id="em-currency" label="Currency">
          <select id="em-currency" value={form.currency} onChange={(e) => patch({ currency: e.target.value, ...(form.mode === 'exact' ? { values: {} } : {}) })}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field id="em-date" label="Date">
          <input id="em-date" type="date" value={form.date} onChange={(e) => patch({ date: e.target.value })} />
        </Field>

        {kind === 'expense' && (
          <Field id="em-category" label="Category">
            <select id="em-category" value={form.category} onChange={(e) => patch({ category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
        )}
        {kind === 'expense' && (
          <Segmented
            legend="Who is it for?"
            name="em-shared"
            value={form.shared ? 'shared' : 'me'}
            onChange={(v) => patch({ shared: v === 'shared' })}
            options={[['me', 'Just me'], ['shared', 'Split with others']]}
          />
        )}
        {kind === 'expense' && form.shared && <SplitFields form={form} patch={patch} state={state} commit={commit} />}

        {kind !== 'expense' && (
          <Field id="em-label" label="Description (optional)" wide>
            <input id="em-label" value={form.description} onChange={(e) => patch({ description: e.target.value })} placeholder={kind === 'loan' ? 'Car deposit' : 'Bank transfer'} />
          </Field>
        )}
        <Field id="em-notes" label="Notes (optional)" wide>
          <input id="em-notes" value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
        </Field>
      </div>
      <InlineError>{error}</InlineError>
      <div className="tl-row tl-gap">
        <button type="submit" className="tl-btn">Save</button>
        <button type="button" className="tl-btn secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
