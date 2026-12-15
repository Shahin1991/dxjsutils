import React, { useEffect, useMemo, useRef, useState } from 'react';
import { searchUtilities } from '../utils/searchUtilities';
import { preloadUtility } from '../utils/preload';
import { useFocusTrap } from '../utils/useFocusTrap';

export function CommandPalette({ onSelect, onClose, favorites = [], recents = [], usage = {}, actions = [] }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const dialogRef = useRef(null);
  useFocusTrap(dialogRef);

  // Every row is {key, icon, name, cat, run}. Tools open; actions do something. Type ">" to see only actions.
  const results = useMemo(() => {
    const toRow = (u) => ({ key: u.id, icon: u.icon, name: u.name, cat: `${favorites.includes(u.id) ? '★ ' : ''}${u.category}`, run: () => onSelect(u.id) });
    const actionRow = (a) => ({ key: `action-${a.id}`, icon: a.icon, name: a.label, cat: 'Action', run: () => { a.run(); onClose(); } });
    const q = query.trim();
    if (q.startsWith('>')) {
      const words = q.slice(1).toLowerCase().split(/\s+/).filter(Boolean);
      return actions.filter((a) => words.every((w) => a.label.toLowerCase().includes(w))).map(actionRow);
    }
    const all = searchUtilities(query);
    if (q) {
      const ql = q.toLowerCase();
      const matchingActions = actions.filter((a) => a.label.toLowerCase().includes(ql)).map(actionRow);
      return [...all.slice(0, 12).map(toRow), ...matchingActions];
    }
    // No query yet: lead with what the user opens most, then favorites and recents.
    const pinned = [...favorites, ...recents];
    const rank = (u) => (pinned.includes(u.id) ? pinned.indexOf(u.id) : pinned.length);
    const uses = (u) => usage[u.id] || 0;
    return [...all].sort((a, b) => uses(b) - uses(a) || rank(a) - rank(b)).slice(0, 12).map(toRow);
  }, [query, favorites, recents, usage, actions, onSelect, onClose]);

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    listRef.current?.children[index]?.scrollIntoView({ block: 'nearest' });
  }, [index]);
  // Start fetching the highlighted tool so it opens instantly on Enter.
  const highlightedId = results[index]?.key;
  useEffect(() => {
    if (highlightedId) preloadUtility(highlightedId);
  }, [highlightedId]);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndex((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[index]) {
      results[index].run();
    }
  };

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div ref={dialogRef} className="palette" role="dialog" aria-modal="true" aria-label="Command palette" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="palette-input"
          placeholder="Jump to a tool, or type > for actions…"
          aria-label="Search tools"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls="palette-list"
          aria-activedescendant={results[index] ? `palette-${results[index].key}` : undefined}
        />
        <div className="sr-only" role="status">
          {results.length === 0 ? 'No results' : `${results.length} ${results.length === 1 ? 'result' : 'results'}`}
        </div>
        <ul className="palette-list" role="listbox" id="palette-list" ref={listRef}>
          {results.length === 0 && <li className="palette-empty">Nothing matches “{query}”.</li>}
          {results.map((r, i) => (
            <li
              key={r.key}
              id={`palette-${r.key}`}
              role="option"
              aria-selected={i === index}
              className={`palette-item ${i === index ? 'active' : ''}`}
              onMouseEnter={() => setIndex(i)}
              onClick={r.run}
            >
              <span className="nav-icon">{r.icon}</span>
              <span className="palette-name">{r.name}</span>
              <span className="palette-cat">{r.cat}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default CommandPalette;
