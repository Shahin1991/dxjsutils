import React, { useMemo } from 'react';
import { ME, shiftMonth, sortEntries, spendingByCategory, spendingByMonth, today, usedCurrencies } from './utils/ledger';
import { formatMoney } from './utils/money';
import { useToolState } from '../../utils/toolState';
import { EntryList, formatMonth } from './shared';

const MONTHS_SHOWN = 12;

function MonthChart({ data, month, currency, onPick }) {
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => shiftMonth(today().slice(0, 7), i - MONTHS_SHOWN + 1));
  if (!months.includes(month)) months.splice(0, 1, month);
  months.sort();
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

export function Spending({ state, actions }) {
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
      <div className="tl-panel">
        <h3 className="em-heading">By category</h3>
        {categories.length ? <CategoryBars rows={categories} currency={currency} /> : <p className="tl-muted">No spending in {currency} this month.</p>}
      </div>
      <div className="tl-panel">
        <h3 className="em-heading">Month by month</h3>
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
