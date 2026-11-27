import React, { useState } from 'react';
import { ME, addGroup, addPerson, groupOf, groupSummary, myGroupNet, nameOf, removeGroup, settlePlan, sortEntries, updateGroup } from './utils/ledger';
import { formatMoney, moneyToInput } from './utils/money';
import { EntryList, InlineError } from './shared';

function MemberPicker({ state, value, onChange }) {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((m) => m !== id) : [...value, id]);
  if (!state.people.length) return <p className="tl-muted em-small">Add people below or on the People tab to include them.</p>;
  return (
    <fieldset className="em-members">
      <legend className="tl-label">Members (you are always in)</legend>
      {state.people.map((p) => (
        <label key={p.id} className="tl-check">
          <input type="checkbox" checked={value.includes(p.id)} onChange={() => toggle(p.id)} />
          {p.name}
        </label>
      ))}
    </fieldset>
  );
}

function CurrencyBlock({ state, group, currency, rows, actions }) {
  const plan = settlePlan(Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, r.net])));
  const money = (n) => formatMoney(n, currency);
  return (
    <div className="tl-panel">
      <h3 className="em-heading">Balances in {currency}</h3>
      <div className="em-table-wrap">
        <table className="tl-table em-table">
          <thead>
            <tr><th scope="col">Member</th><th scope="col">Paid</th><th scope="col">Their share</th><th scope="col">Balance</th></tr>
          </thead>
          <tbody>
            {group.members.map((id) => {
              const r = rows[id];
              return (
                <tr key={id}>
                  <th scope="row">{nameOf(state, id)}</th>
                  <td>{money(r.paid)}</td>
                  <td>{money(r.share)}</td>
                  <td className={r.net > 0 ? 'tl-ok' : r.net < 0 ? 'tl-err' : 'tl-muted'}>
                    {r.net > 0 ? `gets back ${money(r.net)}` : r.net < 0 ? `owes ${money(-r.net)}` : 'settled'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h4 className="em-subheading">To settle up</h4>
      {plan.length === 0 ? <p className="tl-muted">Everyone is settled up.</p> : (
        <ul className="em-list">
          {plan.map((t) => (
            <li key={`${t.from}-${t.to}`} className="em-balance">
              <span className="em-balance-text">
                {t.from === ME ? `You pay ${nameOf(state, t.to)}` : t.to === ME ? `${nameOf(state, t.from)} pays you` : `${nameOf(state, t.from)} pays ${nameOf(state, t.to)}`} {money(t.amount)}
              </span>
              <button
                type="button"
                className="tl-btn secondary em-btn-sm"
                aria-label={`Record ${nameOf(state, t.from)} paying ${nameOf(state, t.to)}`}
                onClick={() => actions.add('payment', { groupId: group.id, from: t.from, to: t.to, amount: moneyToInput(t.amount, currency), currency })}
              >
                Record payment
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GroupDetail({ state, id, actions, commit, onBack }) {
  const group = groupOf(state, id);
  const [editing, setEditing] = useState(null); // { name, members }
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  const summary = groupSummary(state, id);
  const entries = sortEntries(state.entries.filter((e) => e.groupId === id));

  const save = (e) => {
    e.preventDefault();
    const res = updateGroup(state, id, editing);
    if (res.error) setError(res.error);
    else {
      commit(res.state);
      setEditing(null);
      setError('');
    }
  };
  const remove = () => {
    const res = removeGroup(state, id);
    if (res.error) setError(res.error);
    else {
      commit(res.state, `Deleted ${group.name}.`);
      onBack();
    }
  };
  const addNew = () => {
    const res = addPerson(state, newName);
    if (res.error) {
      setError(res.error);
      return;
    }
    commit(res.state);
    setEditing({ ...editing, members: [...editing.members, res.id] });
    setNewName('');
    setError('');
  };

  return (
    <>
      <div className="tl-panel">
        <button type="button" className="em-link em-back" onClick={onBack}>← All groups</button>
        {editing ? (
          <form className="em-group-edit" onSubmit={save}>
            <label className="tl-label" htmlFor="em-group-name">Group name</label>
            <input id="em-group-name" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <MemberPicker state={state} value={editing.members} onChange={(members) => setEditing({ ...editing, members })} />
            <div className="em-inline-add">
              <input aria-label="New person's name" placeholder="Add someone new" value={newName} onChange={(e) => setNewName(e.target.value)} />
              <button type="button" className="tl-btn secondary" onClick={addNew} disabled={!newName.trim()}>Add person</button>
            </div>
            <InlineError>{error}</InlineError>
            <div className="tl-row tl-gap">
              <button type="submit" className="tl-btn">Save</button>
              <button type="button" className="tl-btn secondary" onClick={() => { setEditing(null); setError(''); }}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            <h3 className="em-heading">{group.name}</h3>
            <p className="tl-muted">{group.members.map((m) => nameOf(state, m)).join(', ')}</p>
            <InlineError>{error}</InlineError>
            <div className="tl-row tl-gap">
              <button type="button" className="tl-btn" onClick={() => actions.add('expense', { groupId: id })}>Add group expense</button>
              <button type="button" className="tl-btn secondary" onClick={() => actions.add('payment', { groupId: id, from: '' })}>Record payment</button>
              <button type="button" className="tl-btn secondary" onClick={() => { setEditing({ name: group.name, members: group.members }); setError(''); }}>Edit group</button>
              <button type="button" className="tl-btn secondary" onClick={remove}>Delete group</button>
            </div>
          </>
        )}
      </div>
      {Object.entries(summary).map(([cur, rows]) => <CurrencyBlock key={cur} state={state} group={group} currency={cur} rows={rows} actions={actions} />)}
      <div className="tl-panel">
        <h3 className="em-heading">Entries</h3>
        {entries.length ? <EntryList entries={entries} state={state} actions={actions} /> : <p className="tl-muted">No expenses in this group yet.</p>}
      </div>
    </>
  );
}

export function Groups({ state, actions, commit, selected, onSelect }) {
  const [name, setName] = useState('');
  const [members, setMembers] = useState([]);
  const [error, setError] = useState('');
  if (selected && groupOf(state, selected)) {
    return <GroupDetail state={state} id={selected} actions={actions} commit={commit} onBack={() => onSelect(null)} />;
  }

  const create = (e) => {
    e.preventDefault();
    const res = addGroup(state, name, members);
    if (res.error) {
      setError(res.error);
      return;
    }
    commit(res.state);
    setName('');
    setMembers([]);
    setError('');
    onSelect(res.id);
  };

  return (
    <>
      <div className="tl-panel">
        <h3 className="em-heading">New group</h3>
        <p className="tl-muted">For a trip or a shared flat. Everyone in a group has one running balance, and the app works out the fewest payments to settle it.</p>
        <form className="em-group-edit" onSubmit={create}>
          <label className="tl-label" htmlFor="em-new-group">Group name</label>
          <input id="em-new-group" placeholder="Muscat trip" value={name} onChange={(e) => setName(e.target.value)} />
          <MemberPicker state={state} value={members} onChange={setMembers} />
          <InlineError>{error}</InlineError>
          <div className="tl-row tl-gap">
            <button type="submit" className="tl-btn" disabled={!name.trim()}>Create group</button>
          </div>
        </form>
      </div>
      {state.groups.length > 0 && (
        <div className="tl-panel">
          <h3 className="em-heading">Your groups</h3>
          <ul className="em-list">
            {state.groups.map((g) => {
              const net = Object.entries(myGroupNet(state, g.id));
              return (
                <li key={g.id} className="em-balance">
                  <button type="button" className="em-link" onClick={() => onSelect(g.id)}>{g.name}</button>
                  <span>
                    {net.length === 0 && <span className="tl-muted">You are settled</span>}
                    {net.map(([c, n]) => (
                      <div key={c} className={n > 0 ? 'tl-ok' : 'tl-err'}>{n > 0 ? `owes you ${formatMoney(n, c)}` : `you owe ${formatMoney(-n, c)}`}</div>
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}
