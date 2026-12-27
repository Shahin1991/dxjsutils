import React, { useMemo, useRef, useState } from 'react';
import { AVAILABLE_UTILITIES, CATEGORIES } from '../config/utilities';
import { searchUtilities } from '../utils/searchUtilities';
import { WHY } from '../config/why';

const ALL = 'All tools';

function SignArrow({ dir }) {
  return (
    <svg className="sign-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={dir === 'left' ? 'M20 12H5M11 5l-7 7 7 7' : 'M4 12h15M13 5l7 7-7 7'} />
    </svg>
  );
}

const STARTERS = ['document-reader', 'due-dates', 'unit-converter'];

export function Welcome({ onSelect, onHow, onPasteButton, onFiles, favorites = [], recents = [] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(ALL);
  const fileRef = useRef(null);

  // Same matching rules as the sidebar filter and command palette.
  const matches = useMemo(() => searchUtilities(query), [query]);
  const searching = query.trim().length > 0;
  // Search results are one list, best match first, so Enter opens the best match. Browsing is by category.
  const grouped = useMemo(() => {
    const shown = matches.filter((u) => category === ALL || u.category === category);
    const groups = searching
      ? [{ category: 'Best matches', items: shown }]
      : CATEGORIES.map((cat) => ({ category: cat, items: shown.filter((u) => u.category === cat) }));
    return groups.filter((g) => g.items.length > 0);
  }, [matches, category, searching]);
  const favs = favorites.map((id) => AVAILABLE_UTILITIES.find((u) => u.id === id)).filter(Boolean);
  const byId = (id) => AVAILABLE_UTILITIES.find((u) => u.id === id);
  const recentTools = recents.map(byId).filter(Boolean);
  const lastTool = recentTools[0];
  const moreRecents = recentTools.slice(1, 7);
  const starters = STARTERS.map(byId).filter(Boolean);
  const firstRun = favs.length === 0 && recentTools.length === 0;
  const first = grouped[0]?.items[0];

  // Like an airfield sign array: the current category is the location sign,
  // the others are direction signs pointing the way they sit along the row.
  const signs = [ALL, ...CATEGORIES.filter((c) => AVAILABLE_UTILITIES.some((u) => u.category === c))];
  const here = signs.indexOf(category);

  // Below the tools: the intro already makes the promise, and links to the explanation.
  const why = !searching && category === ALL && (
    <section className="welcome-why" aria-labelledby="welcome-why-title">
      <h2 id="welcome-why-title">{WHY.title}</h2>
      <p className="welcome-why-lead">{WHY.lead}</p>
      <p>{WHY.body}</p>
      <ul>
        {WHY.points.map((p) => (
          <li key={p.title}>
            <h3>{p.title}</h3>
            <p>{p.text}</p>
          </li>
        ))}
      </ul>
      <button type="button" className="sign sign-direction continue-sign" onClick={onHow}>
        <span>See how it works without a server</span>
        <SignArrow dir="right" />
      </button>
    </section>
  );

  return (
    <div className="welcome">
      <header className="welcome-hero">
        <h1 className="welcome-title">{AVAILABLE_UTILITIES.length} tools, all running on this device</h1>
        <p className="welcome-sub">
          Text, tokens, files and passwords you work with here are processed locally and never uploaded. No sign-up, no
          tracking, no ads. <button type="button" className="welcome-how" onClick={onHow}>See how that works</button>
        </p>
        <input
          className="welcome-search"
          type="search"
          placeholder="Find a tool, e.g. jwt, timestamp, pdf"
          aria-label="Search utilities"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && first && onSelect(first.id)}
          data-smart-paste=""
        />
        <p className="welcome-paste">
          <button type="button" className="tl-btn secondary" onClick={onPasteButton}>📋 Paste</button>
          <button type="button" className="tl-btn secondary" onClick={() => fileRef.current?.click()}>📂 Open a file…</button>
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              const files = [...e.target.files];
              e.target.value = ''; // allow choosing the same file again
              if (files.length) onFiles(files);
            }}
          />
          <span>Not sure which tool? The right one is picked for you, on this device.</span>
        </p>
        <div className="sign-array" role="group" aria-label="Filter by category">
          {signs.map((c, i) => {
            const isHere = i === here;
            const dir = i < here ? 'left' : 'right';
            return (
              <button
                key={c}
                type="button"
                className={`sign ${isHere ? 'sign-location' : 'sign-direction'}`}
                aria-pressed={isHere}
                onClick={(e) => {
                  setCategory(c);
                  // On phones the signs are one swipeable row: keep the chosen one, and its neighbours, in view.
                  e.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'center' });
                }}
              >
                {!isHere && dir === 'left' && <SignArrow dir="left" />}
                <span>{c}</span>
                {!isHere && dir === 'right' && <SignArrow dir="right" />}
              </button>
            );
          })}
        </div>
      </header>

      {lastTool && !searching && (
        <section className="welcome-continue" aria-label="Continue where you left off">
          <button type="button" className="sign sign-direction continue-sign" onClick={() => onSelect(lastTool.id)}>
            <span>Continue: <span aria-hidden="true">{lastTool.icon}</span> {lastTool.name}</span>
            <SignArrow dir="right" />
          </button>
        </section>
      )}

      {moreRecents.length > 0 && !searching && (
        <section className="welcome-favs" aria-label="Recent tools">
          <h2>Recent</h2>
          <div className="welcome-fav-list">
            {moreRecents.map((u) => (
              <button key={u.id} type="button" className="fav-link" onClick={() => onSelect(u.id)}>
                <span aria-hidden="true">{u.icon}</span> {u.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {firstRun && !searching && (
        <section className="welcome-favs" aria-label="Good places to start">
          <h2>Good places to start</h2>
          <div className="welcome-fav-list">
            {starters.map((u) => (
              <button key={u.id} type="button" className="fav-link" onClick={() => onSelect(u.id)} title={u.description}>
                <span aria-hidden="true">{u.icon}</span> {u.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {favs.length > 0 && !searching && (
        <section className="welcome-favs" aria-label="Your favorites">
          <h2>Favorites</h2>
          <div className="welcome-fav-list">
            {favs.map((u) => (
              <button key={u.id} type="button" className="fav-link" onClick={() => onSelect(u.id)}>
                <span aria-hidden="true">{u.icon}</span> {u.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {grouped.length === 0 && (
        <p className="welcome-empty">
          No tools match “{query.trim()}”. Try a shorter word{category !== ALL ? `, or switch to ${ALL}` : ''}.
        </p>
      )}
      {grouped.map((g) => (
        <section key={g.category} className="welcome-group">
          <h2>
            {g.category} <span className="welcome-count">{g.items.length}</span>
          </h2>
          <div className="welcome-grid">
            {g.items.map((u) => (
              <button
                key={u.id}
                type="button"
                className={`utility-card ${searching && u === first ? 'is-first' : ''}`}
                onClick={() => onSelect(u.id)}
              >
                <span className="card-icon" aria-hidden="true">
                  {u.icon}
                </span>
                <span className="card-text">
                  <span className="card-name">{u.name}</span>
                  <span className="card-desc">{u.description}</span>
                </span>
                {searching && u === first && (
                  <kbd className="card-enter" title="Press Enter to open">
                    Enter
                  </kbd>
                )}
              </button>
            ))}
          </div>
        </section>
      ))}
      {why}
    </div>
  );
}

export default Welcome;
