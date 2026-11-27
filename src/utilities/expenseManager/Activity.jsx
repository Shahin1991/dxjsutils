import React, { useMemo } from 'react';
import { CATEGORIES, filterEntries, sortEntries } from './utils/ledger';
import { useToolState } from '../../utils/toolState';
import { EntryList } from './shared';

const KINDS = [['', 'All types'], ['expense', 'Expenses'], ['loan', 'Loans'], ['payment', 'Payments']];

export function Activity({ state, actions }) {
  const [filters, setFilters] = useToolState('filters', {});
  const set = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const shown = useMemo(() => filterEntries(sortEntries(state.entries), filters), [state.entries, filters]);
  const active = Object.values(filters).some(Boolean);

  return (
    <div className="tl-panel">
      <div className="em-filters">
        <input aria-label="Search descriptions and notes" placeholder="Search" value={filters.q || ''} onChange={(e) => set('q', e.target.value)} />
        <select aria-label="Type" value={filters.kind || ''} onChange={(e) => set('kind', e.target.value)}>
          {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Person" value={filters.person || ''} onChange={(e) => set('person', e.target.value)}>
          <option value="">Everyone</option>
          {state.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label="Group" value={filters.group || ''} onChange={(e) => set('group', e.target.value)}>
          <option value="">All groups</option>
          {state.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <select aria-label="Category" value={filters.category || ''} onChange={(e) => set('category', e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input type="month" aria-label="Month" value={filters.month || ''} onChange={(e) => set('month', e.target.value)} />
        {active && <button type="button" className="tl-btn secondary" onClick={() => setFilters({})}>Clear filters</button>}
      </div>
      <p className="tl-muted em-small" aria-live="polite">{shown.length} of {state.entries.length} entries</p>
      {shown.length > 0 ? <EntryList entries={shown} state={state} actions={actions} /> : (
        <p className="tl-muted">{state.entries.length ? 'Nothing matches these filters.' : 'No entries yet.'}</p>
      )}
    </div>
  );
}
