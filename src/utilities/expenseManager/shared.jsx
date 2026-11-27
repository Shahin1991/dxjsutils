import React from 'react';
import { format, parseISO } from 'date-fns';
import { ME, describeEntry, entryImpact, groupOf } from './utils/ledger';
import { formatMoney } from './utils/money';

export const formatDate = (date) => format(parseISO(date), 'd MMM yyyy');
export const formatMonth = (month) => format(parseISO(`${month}-01`), 'MMM yyyy');

// What an entry means for you, as words and a figure, so nothing relies on colour alone.
export function entryOutcome(e) {
  const money = (n) => formatMoney(Math.abs(n), e.currency);
  if (e.kind === 'loan') return e.lender === ME ? { label: 'you lent', value: money(e.amount), tone: 'ok' } : { label: 'you borrowed', value: money(e.amount), tone: 'err' };
  if (e.kind === 'payment') {
    if (e.from === ME) return { label: 'you paid', value: money(e.amount) };
    if (e.to === ME) return { label: 'you received', value: money(e.amount) };
    return { label: 'not you', value: money(e.amount) };
  }
  const impact = entryImpact(e);
  const parts = Object.keys(e.shares);
  if (e.paidBy === ME && parts.length === 1 && parts[0] === ME) return { label: 'your spending', value: money(e.amount) };
  if (impact > 0) return { label: 'you get back', value: money(impact), tone: 'ok' };
  if (impact < 0) return { label: 'you owe', value: money(impact), tone: 'err' };
  return { label: e.shares[ME] ? 'your share, paid' : 'not you', value: money(e.shares[ME] || e.amount) };
}

export function EntryRow({ entry, state, actions }) {
  const outcome = entryOutcome(entry);
  const group = entry.groupId ? groupOf(state, entry.groupId) : null;
  const tag = entry.kind === 'expense' ? entry.category : entry.kind === 'loan' ? 'Loan' : 'Payment';
  return (
    <li className="em-entry">
      <div className="em-entry-main">
        <div className="em-entry-title">{entry.description}</div>
        <div className="tl-muted em-small">
          {formatDate(entry.date)} · {tag}{group ? ` · ${group.name}` : ''}
        </div>
        <div className="tl-muted em-small">{describeEntry(state, entry)}</div>
        {entry.notes && <div className="tl-muted em-small">{entry.notes}</div>}
      </div>
      <div className="em-entry-side">
        <div className={`em-amount ${outcome.tone ? `tl-${outcome.tone}` : ''}`}>{outcome.value}</div>
        <div className="tl-muted em-small">{outcome.label}</div>
      </div>
      <div className="em-entry-actions">
        <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Edit ${entry.description}`} onClick={() => actions.edit(entry)}>Edit</button>
        <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Delete ${entry.description}`} onClick={() => actions.remove(entry)}>Delete</button>
      </div>
    </li>
  );
}

export function EntryList({ entries, state, actions, limit = 100 }) {
  const [shown, setShown] = React.useState(limit);
  return (
    <>
      <ul className="em-list">
        {entries.slice(0, shown).map((e) => <EntryRow key={e.id} entry={e} state={state} actions={actions} />)}
      </ul>
      {entries.length > shown && (
        <button type="button" className="tl-btn secondary tl-gap" onClick={() => setShown((n) => n + limit)}>
          Show more ({entries.length - shown} left)
        </button>
      )}
    </>
  );
}

// "Ali owes you AED 50.00" / "You owe Ali AED 50.00", one line per currency.
export function balanceSentence(name, n, currency) {
  const amount = formatMoney(Math.abs(n), currency);
  return n > 0 ? `${name} owes you ${amount}` : `You owe ${name} ${amount}`;
}

// The same fact when the person's name is already beside it in a list.
export const balancePhrase = (n, currency) => `${n > 0 ? 'owes you' : 'you owe'} ${formatMoney(Math.abs(n), currency)}`;

// A figure per currency for the summary tiles.
export function MoneyLines({ amounts, fallbackCurrency, tone }) {
  const list = Object.entries(amounts).filter(([, n]) => n !== 0);
  if (!list.length) return <span className="em-tile-value">{formatMoney(0, fallbackCurrency)}</span>;
  return list.map(([cur, n]) => <span key={cur} className={`em-tile-value ${tone ? `tl-${tone}` : ''}`}>{formatMoney(n, cur)}</span>);
}

export function InlineError({ children }) {
  return children ? <p className="tl-err em-error" role="alert">{children}</p> : null;
}
