import React, { useMemo, useState } from 'react';
import {
  CATEGORIES, ME, budgetProgress, budgetsFor, setBudgets, shiftMonth, sortEntries, spendingByCategory, spendingByMonth, spendingChartCsv, today, usedCurrencies,
} from './utils/ledger';
import { formatMoney, moneyToInput, parseMoney } from './utils/money';
import { useToolState } from '../../utils/toolState';
import { handoff } from '../../utils/handoff';
import { EntryList, InlineError, formatMonth } from './shared';

const MONTHS_SHOWN = 12;

// The last 12 months, with the chosen month swapped in when it is older.
function shownMonths(month) {
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => shiftMonth(today().slice(0, 7), i - MONTHS_SHOWN + 1));
  if (!months.includes(month)) months.splice(0, 1, month);
  return months.sort();
}

function BudgetEditor({ state, currency, commit, onDone }) {
  const caps = budgetsFor(state, currency);
  const [values, setValues] = useState(() => Object.fromEntries(CATEGORIES.map((c) => [c, caps[c] ? moneyToInput(caps[c], currency) : ''])));
  const [error, setError] = useState('');
  const save = (e) => {
    e.preventDefault();
    const next = {};
    for (const c of CATEGORIES) {
      if (String(values[c]).trim()) {
        const { value, error: problem } = parseMoney(values[c], currency);
        if (problem) {
          setError(`${c}: ${problem}`);
          return;
        }
        next[c] = value;
      }
    }
    commit(setBudgets(state, currency, next), `Budgets in ${currency} saved.`);
    onDone();
  };
  return (
    <form onSubmit={save} noValidate>
      <p className="tl-muted em-small">A monthly limit for each category, in {currency}. Leave a category empty for no budget.</p>
      <div className="em-budget-form">
        {CATEGORIES.map((c) => (
          <label key={c} className="em-budget-field">
            <span>{c}</span>
            <input type="text" inputMode="decimal" value={values[c]} onChange={(e) => setValues({ ...values, [c]: e.target.value })} placeholder="No budget" />
          </label>
        ))}
      </div>
      <InlineError>{error}</InlineError>
      <div className="tl-row tl-gap">
        <button type="submit" className="tl-btn">Save budgets</button>
        <button type="button" className="tl-btn secondary" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

function Budgets({ state, currency, month, commit }) {
  const [editing, setEditing] = useState(false);
  const rows = budgetProgress(state, currency, month);
  const total = rows.reduce((t, r) => ({ spent: t.spent + r.spent, budget: t.budget + r.budget }), { spent: 0, budget: 0 });
  const status = (r) => (r.left >= 0 ? `${formatMoney(r.left, currency)} left` : `${formatMoney(-r.left, currency)} over`);
  return (
    <div className="tl-panel">
      <div className="em-head-row">
        <h3 className="em-heading">Budgets</h3>
        {!editing && <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => setEditing(true)}>{rows.length ? 'Change budgets' : 'Set budgets'}</button>}
      </div>
      {editing && <BudgetEditor state={state} currency={currency} commit={commit} onDone={() => setEditing(false)} />}
      {!editing && !rows.length && <p className="tl-muted">Set a monthly limit for any category to see how much is left as you spend.</p>}
      {!editing && rows.length > 0 && (
        <>
          <ul className="em-bars">
            {rows.map((r) => (
              <li key={r.category} className={`em-bar-row em-budget ${r.left < 0 ? 'over' : ''}`}>
                <span className="em-bar-name">{r.category}</span>
                <span className="em-bar-track em-budget-track" role="img" aria-label={`${r.category}: ${formatMoney(r.spent, currency)} of ${formatMoney(r.budget, currency)}, ${status(r)}`}>
                  <span className="em-bar" style={{ width: `${Math.min((r.spent / r.budget) * 100, 100)}%` }} />
                </span>
                <span className="em-bar-value">{formatMoney(r.spent, currency)} of {formatMoney(r.budget, currency)}</span>
                <span className={`em-budget-status ${r.left < 0 ? 'tl-err' : 'tl-muted'}`}>{status(r)}</span>
              </li>
            ))}
          </ul>
          {rows.length > 1 && (
            <p className="tl-muted em-small tl-gap">
              Budgeted categories together: {formatMoney(total.spent, currency)} of {formatMoney(total.budget, currency)}.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function MonthChart({ data, month, currency, onPick }) {
  const months = shownMonths(month);
  const max = Math.max(...months.map((m) => data[m] || 0), 1);
  return (
    <>
      <div className="em-chart-scale tl-muted em-small">
        <span>{formatMoney(max === 1 ? 0 : max, currency)}</span>
      </div>
      <div className="em-chart" role="group" aria-label={`Your spending per month in ${currency}`}>
        {months.map((m) => {
          const value = data[m] || 0;
          const label = `${formatMonth(m)}: ${formatMoney(value, currency)}`;
          return (
            <button key={m} type="button" className={`em-col ${m === month ? 'on' : ''}`} aria-label={label} aria-pressed={m === month} onClick={() => onPick(m)}>
              <span className="em-col-tip" aria-hidden="true">{label}</span>
              <span className="em-col-track">
                <span className="em-col-bar" style={{ height: value ? `${Math.max((value / max) * 100, 2)}%` : 0 }} />
              </span>
              <span className="em-col-label" aria-hidden="true">{formatMonth(m).slice(0, 3)}</span>
            </button>
          );
        })}
      </div>
      <details className="tl-gap">
        <summary className="tl-muted em-small">Show as a table</summary>
        <table className="tl-table em-table tl-gap">
          <thead><tr><th scope="col">Month</th><th scope="col">Your spending</th></tr></thead>
          <tbody>
            {[...months].reverse().map((m) => <tr key={m}><th scope="row">{formatMonth(m)}</th><td>{formatMoney(data[m] || 0, currency)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </>
  );
}

function CategoryBars({ rows, currency }) {
  const max = rows[0]?.amount || 1;
  const total = rows.reduce((sum, r) => sum + r.amount, 0);
  return (
    <ul className="em-bars">
      {rows.map((r) => (
        <li key={r.category} className="em-bar-row">
          <span className="em-bar-name">{r.category}</span>
          <span className="em-bar-track" aria-hidden="true">
            <span className="em-bar" style={{ width: `${Math.max((r.amount / max) * 100, 1)}%` }} />
          </span>
          <span className="em-bar-value">{formatMoney(r.amount, currency)}</span>
          <span className="em-bar-share tl-muted">{Math.round((r.amount / total) * 100)}%</span>
        </li>
      ))}
    </ul>
  );
}

export function Spending({ state, actions, commit }) {
  const currencies = usedCurrencies(state);
  const [chosen, setChosen] = useToolState('spendCurrency', null);
  const [month, setMonth] = useToolState('spendMonth', today().slice(0, 7));
  const currency = currencies.includes(chosen) ? chosen : currencies.includes(state.currency) ? state.currency : currencies[0];

  const byMonth = useMemo(() => spendingByMonth(state.entries, currency), [state.entries, currency]);
  const categories = useMemo(() => spendingByCategory(state.entries, currency, month), [state.entries, currency, month]);
  const expenses = useMemo(
    () => sortEntries(state.entries.filter((e) => e.kind === 'expense' && e.currency === currency && e.shares[ME] && e.date.startsWith(month))),
    [state.entries, currency, month]
  );
  const spent = byMonth[month] || 0;
  const before = byMonth[shiftMonth(month, -1)] || 0;
  const change = spent - before;

  return (
    <>
      <div className="tl-panel">
        <div className="em-month-nav">
          <button type="button" className="tl-btn secondary em-btn-sm" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>←</button>
          <strong className="em-month" aria-live="polite">{formatMonth(month)}</strong>
          <button type="button" className="tl-btn secondary em-btn-sm" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>→</button>
          {currencies.length > 1 && (
            <select aria-label="Currency" value={currency} onChange={(e) => setChosen(e.target.value)}>
              {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
        <div className="tl-grid tl-gap em-tiles">
          <div className="tl-stat"><b>Your spending</b><span className="em-tile-value">{formatMoney(spent, currency)}</span></div>
          <div className="tl-stat">
            <b>Compared with {formatMonth(shiftMonth(month, -1))}</b>
            <span className="em-tile-value">{change === 0 ? 'No change' : `${change > 0 ? 'Up' : 'Down'} ${formatMoney(Math.abs(change), currency)}`}</span>
          </div>
          <div className="tl-stat"><b>Biggest category</b><span className="em-tile-value">{categories[0]?.category || 'None yet'}</span></div>
        </div>
        <p className="tl-muted em-small tl-gap">This counts your own share of each expense, whoever paid. Loans and repayments aren't spending, so they are left out.</p>
      </div>
      <Budgets state={state} currency={currency} month={month} commit={commit} />
      <div className="tl-panel">
        <h3 className="em-heading">By category</h3>
        {categories.length ? <CategoryBars rows={categories} currency={currency} /> : <p className="tl-muted">No spending in {currency} this month.</p>}
      </div>
      <div className="tl-panel">
        <div className="em-head-row">
          <h3 className="em-heading">Month by month</h3>
          {Object.keys(byMonth).length > 0 ? (
            <button
              type="button"
              className="tl-btn secondary em-btn-sm"
              onClick={() => handoff('chart-maker', { text: spendingChartCsv(state.entries, currency, shownMonths(month)), cfg: { chart: 'stacked', title: `Your spending in ${currency}`, allSeries: true } })}
            >
              Open in Chart Maker
            </button>
          ) : null}
        </div>
        <MonthChart data={byMonth} month={month} currency={currency} onPick={setMonth} />
      </div>
      {expenses.length > 0 && (
        <div className="tl-panel">
          <h3 className="em-heading">Expenses in {formatMonth(month)}</h3>
          <EntryList entries={expenses} state={state} actions={actions} />
        </div>
      )}
    </>
  );
}
