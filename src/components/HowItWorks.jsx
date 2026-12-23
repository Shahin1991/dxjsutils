import React, { useMemo, useState } from 'react';
import { AVAILABLE_UTILITIES, CATEGORIES } from '../config/utilities';
import { HOW, HOW_GENERAL as G } from '../config/howItWorks';
import { WALKTHROUGHS } from '../config/walkthroughs';
import '../styles/howItWorks.css';

function HowBody({ id }) {
  const how = HOW[id];
  if (!how) return null;
  return (
    <div className="how-body">
      <ol>
        {how.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <p className="how-data">
        <strong>Where your data goes:</strong> {how.data}
      </p>
    </div>
  );
}

// The explanation shown under a tool, closed until asked for.
export function ToolHow({ utility, onOpenPage }) {
  if (!HOW[utility.id]) return null;
  return (
    <details className="how-tool">
      <summary>How {utility.name} works, and where your data goes</summary>
      <HowBody id={utility.id} />
      <button type="button" className="help-link" onClick={onOpenPage}>
        How can it work without a server? →
      </button>
    </details>
  );
}

export function HowItWorksPage({ onSelect }) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORIES.map((category) => ({
      category,
      items: AVAILABLE_UTILITIES.filter((u) => {
        if (u.category !== category) return false;
        const h = HOW[u.id];
        return !q || `${u.name} ${u.description} ${h ? `${h.steps.join(' ')} ${h.data}` : ''}`.toLowerCase().includes(q);
      }),
    })).filter((g) => g.items.length > 0);
  }, [query]);

  return (
    <div className="how-page">
      <h1>How it works</h1>
      <h2>{G.title}</h2>
      <p>{G.intro}</p>
      <div className="how-compare">
        {G.compare.map((c) => (
          <section key={c.title}>
            <h3>{c.title}</h3>
            <ol>
              {c.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>
      {G.points.map((p) => (
        <section key={p.title}>
          <h3>{p.title}</h3>
          <p>{p.text}</p>
        </section>
      ))}
      <h2>{G.exceptionsTitle}</h2>
      <ul>
        {G.exceptions.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <h2>{G.verifyTitle}</h2>
      <ul>
        {G.verify.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <h2>Every tool, explained</h2>
      <input
        className="welcome-search"
        type="search"
        placeholder="Find a tool, e.g. pdf, password, photo"
        aria-label="Search explanations"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {groups.length === 0 && <p className="welcome-empty">No tools match your search.</p>}
      {groups.map((g) => (
        <section key={g.category}>
          <h3 className="how-category">{g.category}</h3>
          {g.items.map((u) => (
            <details key={u.id} className="how-item">
              <summary>
                <span aria-hidden="true">{u.icon}</span> {u.name}
                <span className="how-item-desc">{u.description}</span>
              </summary>
              <HowBody id={u.id} />
              {WALKTHROUGHS.includes(u.id) && <p>👣 This tool can also show you each step using your own input.</p>}
              <button type="button" className="help-link" onClick={() => onSelect(u.id)}>
                Open {u.name} →
              </button>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
