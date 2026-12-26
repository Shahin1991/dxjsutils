import React from 'react';
import { formatMoney } from '../expenseManager/utils/money';
import { ItemRow } from './ItemRow';
import { KINDS, costSummary, upcomingGroups } from './utils/items';
import { nextDue, repeatText, status } from './utils/schedule';

const GROUPS = [
  ['overdue', 'Overdue'],
  ['dueSoon', 'Due soon'],
  ['next30', 'Next 30 days'],
  ['later', 'Later'],
];

function Empty({ actions }) {
  return (
    <div className="tl-panel">
      <h3 className="em-heading">Nothing to track yet</h3>
      <p className="tl-muted">
        Add the things that come round again or run out: rent, phone and electricity bills, streaming subscriptions, free trials you mean to cancel,
        insurance, car registration, passport or Emirates ID renewals. You will see what needs doing first, and you can send everything to your calendar.
      </p>
      <button type="button" className="tl-btn" onClick={() => actions.add('bill')}>Add your first item</button>
    </div>
  );
}

function CalendarNudge({ state, stale, actions }) {
  if (!state.items.some((i) => !i.archived)) return null;
  if (state.lastExport && !stale) return null;
  return (
    <p className="dd-banner" role="status">
      {!state.lastExport && 'Tool Hangar can only remind you while it is open. Send your items to your calendar to be reminded when it is closed.'}
      {stale === 'changed' && 'You changed items since you last sent them to your calendar, so your calendar is out of date.'}
      {stale === 'runningOut' && 'Some reminders in your calendar end within 30 days. Export again to add the next two years.'}{' '}
      <button type="button" className="tl-btn secondary em-btn-sm" onClick={actions.exportCalendar}>{state.lastExport ? 'Export again' : 'Export to calendar'}</button>
    </p>
  );
}

export function Upcoming({ state, now, actions, stale }) {
  if (!state.items.length) return <Empty actions={actions} />;
  const groups = upcomingGroups(state, now);
  const any = GROUPS.some(([key]) => groups[key].length);
  return (
    <>
      <CalendarNudge state={state} stale={stale} actions={actions} />
      {!any && <div className="tl-panel"><p className="tl-muted">Nothing coming up. Finished and archived items are under All items.</p></div>}
      {GROUPS.filter(([key]) => groups[key].length).map(([key, label]) => (
        <section key={key} className="tl-panel" aria-labelledby={`dd-group-${key}`}>
          <h3 className="em-heading" id={`dd-group-${key}`}>
            {label} <span className="dd-count">{groups[key].length}</span>
          </h3>
          <ul className="em-list">
            {groups[key].map(({ item }) => <ItemRow key={item.id} item={item} now={now} settings={state.settings} actions={actions} />)}
          </ul>
        </section>
      ))}
    </>
  );
}

const ORDER = { overdue: 0, dueSoon: 1, upcoming: 2, finished: 3, archived: 4 };

export function AllItems({ state, now, actions }) {
  if (!state.items.length) return <Empty actions={actions} />;
  const sorted = [...state.items].sort((a, b) => {
    const sa = status(a, now);
    const sb = status(b, now);
    if (ORDER[sa] !== ORDER[sb]) return ORDER[sa] - ORDER[sb];
    const da = nextDue(a) || '';
    const db = nextDue(b) || '';
    return da < db ? -1 : da > db ? 1 : a.name.localeCompare(b.name);
  });
  return (
    <div className="tl-panel">
      <h3 className="em-heading">All items <span className="dd-count">{state.items.length}</span></h3>
      <ul className="em-list">
        {sorted.map((item) => <ItemRow key={item.id} item={item} now={now} settings={state.settings} actions={actions} manage />)}
      </ul>
    </div>
  );
}

export function Costs({ state, now, actions }) {
  const { rows, totals } = costSummary(state, now);
  const currencies = Object.keys(totals);
  if (!rows.length) {
    return (
      <div className="tl-panel">
        <h3 className="em-heading">No recurring costs yet</h3>
        <p className="tl-muted">Give a repeating bill or subscription an amount and its yearly cost shows up here.</p>
        <button type="button" className="tl-btn secondary" onClick={() => actions.add('subscription')}>Add a subscription</button>
      </div>
    );
  }
  const noAmount = state.items.filter((i) => !i.archived && !i.amount && i.schedule.unit !== 'once').length;
  return (
    <>
      <div className="tl-grid tl-gap em-tiles">
        {currencies.map((c) => (
          <div key={c} className="tl-stat">
            <b>Recurring costs per year{currencies.length > 1 ? `, ${c}` : ''}</b>
            <span className="em-tile-value">{formatMoney(totals[c], c)}</span>
            <div className="tl-muted em-small">about {formatMoney(Math.round(totals[c] / 12), c)} a month</div>
          </div>
        ))}
      </div>
      <div className="tl-panel">
        <h3 className="em-heading">Largest first</h3>
        <div className="em-table-wrap">
          <table className="tl-table em-table">
            <thead>
              <tr><th scope="col">Item</th><th scope="col">Kind</th><th scope="col">How often</th><th scope="col">Amount</th><th scope="col">Per year</th></tr>
            </thead>
            <tbody>
              {rows.map(({ item, yearly }) => (
                <tr key={item.id}>
                  <th scope="row">{item.name}</th>
                  <td>{KINDS[item.kind].label}</td>
                  <td>{repeatText(item.schedule)}</td>
                  <td>{formatMoney(item.amount, item.currency)}</td>
                  <td>{formatMoney(yearly, item.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="tl-muted em-small">
          Totals are kept per currency and never converted.{noAmount ? ` ${noAmount} repeating item${noAmount === 1 ? ' has' : 's have'} no amount, so ${noAmount === 1 ? "it isn't" : "they aren't"} counted.` : ''}
        </p>
      </div>
    </>
  );
}
