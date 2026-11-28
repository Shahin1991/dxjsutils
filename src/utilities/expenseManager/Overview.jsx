import React, { useMemo, useRef, useState } from 'react';
import { directBalances, entriesToCsv, entriesToSheetRows, myGroupNet, parseBackup, sortEntries, spendingByMonth, today, totals, usedCurrencies } from './utils/ledger';
import { formatMoney, moneyToInput } from './utils/money';
import { downloadFile } from '../../utils/clipboard';
import { EntryList, InlineError, MoneyLines, balancePhrase } from './shared';

function Tiles({ state }) {
  const all = useMemo(() => totals(state), [state]);
  const pick = (fn) => Object.fromEntries(Object.entries(all).map(([c, t]) => [c, fn(t)]));
  const month = today().slice(0, 7);
  const spent = {};
  usedCurrencies(state).forEach((c) => {
    spent[c] = spendingByMonth(state.entries, c)[month] || 0;
  });
  return (
    <div className="tl-grid tl-gap em-tiles">
      <div className="tl-stat"><b>You are owed</b><MoneyLines amounts={pick((t) => t.owed)} fallbackCurrency={state.currency} /></div>
      <div className="tl-stat"><b>You owe</b><MoneyLines amounts={pick((t) => t.owe)} fallbackCurrency={state.currency} /></div>
      <div className="tl-stat"><b>Your net balance</b><MoneyLines amounts={pick((t) => t.owed - t.owe)} fallbackCurrency={state.currency} /></div>
      <div className="tl-stat"><b>Spent this month</b><MoneyLines amounts={spent} fallbackCurrency={state.currency} /></div>
    </div>
  );
}

function Balances({ state, actions }) {
  const direct = directBalances(state);
  const people = state.people.filter((p) => Object.keys(direct[p.id]).length);
  const groups = state.groups.map((g) => ({ group: g, net: myGroupNet(state, g.id) })).filter((g) => Object.keys(g.net).length);
  if (!people.length && !groups.length) return <p className="tl-muted">You are all settled up.</p>;
  return (
    <ul className="em-list">
      {people.flatMap((p) => Object.entries(direct[p.id]).map(([cur, n]) => (
        <li key={`${p.id}-${cur}`} className="em-balance">
          <button type="button" className="em-link" onClick={() => actions.openPerson(p.id)}>{p.name}</button>
          <span className={n > 0 ? 'tl-ok' : 'tl-err'}>{balancePhrase(n, cur)}</span>
          <button
            type="button"
            className="tl-btn secondary em-btn-sm"
            aria-label={`Settle up with ${p.name}`}
            onClick={() => actions.add('payment', { person: p.id, direction: n > 0 ? 'received' : 'paid', amount: moneyToInput(Math.abs(n), cur), currency: cur })}
          >
            Settle up
          </button>
        </li>
      )))}
      {groups.flatMap(({ group, net }) => Object.entries(net).map(([cur, n]) => (
        <li key={`${group.id}-${cur}`} className="em-balance">
          <button type="button" className="em-link" onClick={() => actions.openGroup(group.id)}>{group.name}</button>
          <span className={n > 0 ? 'tl-ok' : 'tl-err'}>{n > 0 ? `owes you ${formatMoney(n, cur)}` : `you owe ${formatMoney(-n, cur)}`}</span>
          <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`See who pays whom in ${group.name}`} onClick={() => actions.openGroup(group.id)}>See who pays</button>
        </li>
      )))}
    </ul>
  );
}

function Backup({ state, commit }) {
  const inputRef = useRef(null);
  const [pending, setPending] = useState(null); // backup waiting for a yes
  const [error, setError] = useState('');
  const stamp = today();

  const exportExcel = async () => {
    setError('');
    try {
      const { utils, write } = await import('xlsx');
      const ws = utils.aoa_to_sheet(entriesToSheetRows(state));
      ws['!cols'] = [11, 9, 32, 16, 16, 9, 12, 44, 12, 14, 30].map((wch) => ({ wch }));
      ws['!autofilter'] = { ref: ws['!ref'] };
      const wb = utils.book_new();
      utils.book_append_sheet(wb, ws, 'Entries');
      const bytes = write(wb, { type: 'array', bookType: 'xlsx' });
      downloadFile(`expenses-${stamp}.xlsx`, new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    } catch (err) {
      setError(`The Excel file could not be made: ${err.message}`);
    }
  };

  const choose = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    setError('');
    const res = parseBackup(await file.text());
    if (res.error) setError(`${file.name}: ${res.error}`);
    else setPending({ name: file.name, state: res.state });
  };

  return (
    <div className="tl-panel">
      <h3 className="em-heading">Backup</h3>
      <p className="tl-muted">Your records stay on this device only, and clearing the app's data erases them. Download a backup now and then.</p>
      <div className="tl-row">
        <button type="button" className="tl-btn secondary" onClick={() => downloadFile(`expenses-backup-${stamp}.json`, JSON.stringify(state, null, 2), 'application/json')}>Download backup</button>
        <button type="button" className="tl-btn secondary" onClick={() => inputRef.current.click()}>Restore from backup</button>
        <button type="button" className="tl-btn secondary" disabled={!state.entries.length} onClick={() => downloadFile(`expenses-${stamp}.csv`, entriesToCsv(state), 'text/csv')}>Export CSV</button>
        <button type="button" className="tl-btn secondary" disabled={!state.entries.length} onClick={exportExcel}>Export Excel</button>
        <input ref={inputRef} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={choose} />
      </div>
      <InlineError>{error}</InlineError>
      {pending && (
        <div className="em-confirm" role="alert">
          <p>
            Replace everything here ({state.entries.length} entries, {state.people.length} people) with {pending.name} ({pending.state.entries.length} entries, {pending.state.people.length} people)? This can't be undone.
          </p>
          <div className="tl-row">
            <button type="button" className="tl-btn em-danger" onClick={() => { commit(pending.state, `Restored ${pending.name}.`); setPending(null); }}>Replace my records</button>
            <button type="button" className="tl-btn secondary" onClick={() => setPending(null)}>Keep my records</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Overview({ state, actions, commit }) {
  const recent = sortEntries(state.entries).slice(0, 5);
  return (
    <>
      <Tiles state={state} />
      {state.entries.length === 0 ? (
        <div className="tl-panel">
          <h3 className="em-heading">Nothing logged yet</h3>
          <p className="tl-muted">Log something you bought, a bill you shared, or money you lent or borrowed. Balances and spending totals build themselves from those entries.</p>
        </div>
      ) : (
        <>
          <div className="tl-panel">
            <h3 className="em-heading">Who owes what</h3>
            <Balances state={state} actions={actions} />
          </div>
          <div className="tl-panel">
            <div className="em-head-row">
              <h3 className="em-heading">Recent activity</h3>
              <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => actions.setTab('activity')}>See all</button>
            </div>
            <EntryList entries={recent} state={state} actions={actions} />
          </div>
        </>
      )}
      <Backup state={state} commit={commit} />
    </>
  );
}
