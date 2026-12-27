import React from 'react';
import { KINDS, amountText, describeWhen } from './utils/items';
import { formatDate, repeatText, status } from './utils/schedule';

const TONE = { overdue: 'tl-err', dueSoon: 'tl-warn' };
const HOW = { paid: 'paid', skipped: 'skipped', renewed: 'renewed', cancelled: 'cancelled', kept: 'trial kept' };

// The buttons that move an item on. Each kind uses its own words.
function DoneButtons({ item, actions }) {
  const b = (label, onClick, aria) => (
    <button key={label} type="button" className="tl-btn secondary em-btn-sm" aria-label={`${aria} ${item.name}`} onClick={onClick}>{label}</button>
  );
  if (item.kind === 'trial') return [b('Cancelled', () => actions.resolveTrial(item, false), 'I cancelled'), b('Kept it', () => actions.resolveTrial(item, true), 'I kept')];
  if (item.kind === 'renewal') return [b('Renewed', () => actions.done(item, 'renewed'), 'Renewed')];
  return [b('Paid', () => actions.done(item, 'paid'), 'Mark paid:'), b('Skip', () => actions.done(item, 'skipped'), 'Skip this time:')];
}

export function ItemRow({ item, now, settings, actions, manage }) {
  const s = status(item, now);
  const active = s !== 'archived' && s !== 'finished';
  const last = item.history[item.history.length - 1];
  return (
    <li className="em-entry">
      <div className="em-entry-main">
        <div className="em-entry-title">{item.name}</div>
        <div className={`em-small ${TONE[s] || 'tl-muted'}`}>{describeWhen(item, now, settings)}</div>
        <div className="tl-muted em-small">
          {item.source ? 'From My Records' : `${KINDS[item.kind].label} · ${item.category} · ${repeatText(item.schedule)}`}
          {manage && last ? ` · last ${HOW[last.how] || last.how} ${formatDate(last.on)}` : ''}
        </div>
        {item.notes && <div className="tl-muted em-small">{item.notes}</div>}
      </div>
      <div className="em-entry-side">
        <div className="em-amount">{amountText(item)}</div>
      </div>
      {item.source ? (
        <div className="em-entry-actions">
          <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Open record: ${item.name}`} onClick={() => actions.openRecord(item)}>Open record</button>
        </div>
      ) : (
      <div className="em-entry-actions">
        {active && !manage && <DoneButtons item={item} actions={actions} />}
        <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Edit ${item.name}`} onClick={() => actions.edit(item)}>Edit</button>
        {manage && (
          <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`${item.archived ? 'Restore' : 'Archive'} ${item.name}`} onClick={() => actions.archive(item, !item.archived)}>
            {item.archived ? 'Restore' : 'Archive'}
          </button>
        )}
        {manage && <button type="button" className="tl-btn secondary em-btn-sm" aria-label={`Delete ${item.name}`} onClick={() => actions.remove(item)}>Delete</button>}
      </div>
      )}
    </li>
  );
}
