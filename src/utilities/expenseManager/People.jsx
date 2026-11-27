import React, { useState } from 'react';
import { CopyButton } from '../../components/CopyButton';
import { addPerson, directBalances, loanTotals, myGroupNet, nameOf, personLedger, removePerson, renamePerson } from './utils/ledger';
import { formatMoney, moneyToInput } from './utils/money';
import { EntryRow, InlineError, balancePhrase, balanceSentence, formatDate } from './shared';

function statement(state, id) {
  const name = nameOf(state, id);
  const balances = Object.entries(directBalances(state)[id]);
  const lines = balances.length ? balances.map(([c, n]) => `${balanceSentence(name, n, c)}.`) : [`You and ${name} are settled up.`];
  const rows = personLedger(state, id).slice(0, 20).map(({ entry }) => `${formatDate(entry.date)}  ${entry.description}  ${formatMoney(entry.amount, entry.currency)}`);
  return [...lines, ...(rows.length ? ['', ...rows] : [])].join('\n');
}

function PersonDetail({ state, id, actions, commit, onBack }) {
  const [renaming, setRenaming] = useState(null);
  const [error, setError] = useState('');
  const name = nameOf(state, id);
  const balances = Object.entries(directBalances(state)[id]);
  const ledger = personLedger(state, id);
  const loans = Object.entries(loanTotals(state, id));
  const groups = state.groups.filter((g) => g.members.includes(id));

  const rename = (e) => {
    e.preventDefault();
    const res = renamePerson(state, id, renaming);
    if (res.error) setError(res.error);
    else {
      commit(res.state);
      setRenaming(null);
      setError('');
    }
  };
  const remove = () => {
    const res = removePerson(state, id);
    if (res.error) setError(res.error);
    else {
      commit(res.state, `Removed ${name}.`);
      onBack();
    }
  };

  return (
    <>
      <div className="tl-panel">
        <button type="button" className="em-link em-back" onClick={onBack}>← All people</button>
        {renaming === null ? <h3 className="em-heading">{name}</h3> : (
          <form className="em-inline-add" onSubmit={rename}>
            <input aria-label="Name" value={renaming} onChange={(e) => setRenaming(e.target.value)} />
            <button type="submit" className="tl-btn">Save</button>
            <button type="button" className="tl-btn secondary" onClick={() => { setRenaming(null); setError(''); }}>Cancel</button>
          </form>
        )}
        {balances.length ? balances.map(([c, n]) => (
          <div key={c} className="em-balance">
            <span className={`em-balance-text ${n > 0 ? 'tl-ok' : 'tl-err'}`}>{balanceSentence(name, n, c)}</span>
            <button
              type="button"
              className="tl-btn em-btn-sm"
              onClick={() => actions.add('payment', { person: id, direction: n > 0 ? 'received' : 'paid', amount: moneyToInput(Math.abs(n), c), currency: c })}
            >
              Settle up
            </button>
          </div>
        )) : <p className="tl-muted">You and {name} are settled up.</p>}
        {loans.map(([c, t]) => (
          <p key={c} className="tl-muted em-small">
            Loans in {c}, before repayments: {[t.lent && `you lent ${formatMoney(t.lent, c)}`, t.borrowed && `you borrowed ${formatMoney(t.borrowed, c)}`].filter(Boolean).join(' and ')}.
          </p>
        ))}
        {groups.map((g) => {
          const net = Object.entries(myGroupNet(state, g.id));
          return (
            <p key={g.id} className="tl-muted em-small">
              Also in <button type="button" className="em-link" onClick={() => actions.openGroup(g.id)}>{g.name}</button>, which is balanced separately.
              {net.length === 0 ? ' You are settled there.' : ''}
            </p>
          );
        })}
        <InlineError>{error}</InlineError>
        <div className="tl-row tl-gap">
          <button type="button" className="tl-btn secondary" onClick={() => actions.add('expense', { person: id })}>Add expense</button>
          <button type="button" className="tl-btn secondary" onClick={() => actions.add('loan', { person: id })}>Lend or borrow</button>
          <CopyButton text={() => statement(state, id)} label="Copy summary" />
          <button type="button" className="tl-btn secondary" onClick={() => { setRenaming(name); setError(''); }}>Rename</button>
          <button type="button" className="tl-btn secondary" onClick={remove}>Remove</button>
        </div>
      </div>
      <div className="tl-panel">
        <h3 className="em-heading">History with {name}</h3>
        {ledger.length === 0 ? <p className="tl-muted">Nothing between you yet.</p> : (
          <ul className="em-list">
            {ledger.map(({ entry, balance }) => (
              <React.Fragment key={entry.id}>
                <EntryRow entry={entry} state={state} actions={actions} />
                <li className="em-running tl-muted em-small">
                  {balance === 0 ? 'Settled after this' : `After this: ${balanceSentence(name, balance, entry.currency)}`}
                </li>
              </React.Fragment>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export function People({ state, actions, commit, selected, onSelect }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  if (selected && state.people.some((p) => p.id === selected)) {
    return <PersonDetail state={state} id={selected} actions={actions} commit={commit} onBack={() => onSelect(null)} />;
  }

  const direct = directBalances(state);
  const add = (e) => {
    e.preventDefault();
    const res = addPerson(state, name);
    if (res.error) setError(res.error);
    else {
      commit(res.state);
      setName('');
      setError('');
    }
  };

  return (
    <div className="tl-panel">
      <form className="em-inline-add" onSubmit={add}>
        <input aria-label="Person's name" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="tl-btn" disabled={!name.trim()}>Add person</button>
      </form>
      <InlineError>{error}</InlineError>
      {state.people.length === 0 ? <p className="tl-muted tl-gap">Add the people you share costs with or lend money to. They only exist in your own records and aren't contacted.</p> : (
        <ul className="em-list tl-gap">
          {state.people.map((p) => {
            const list = Object.entries(direct[p.id]);
            return (
              <li key={p.id} className="em-balance">
                <button type="button" className="em-link" onClick={() => onSelect(p.id)}>{p.name}</button>
                <span>
                  {list.length === 0 && <span className="tl-muted">Settled up</span>}
                  {list.map(([c, n]) => <div key={c} className={n > 0 ? 'tl-ok' : 'tl-err'}>{balancePhrase(n, c)}</div>)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
