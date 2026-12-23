import React, { useMemo, useState } from 'react';
import '../styles/walkthrough.css';

// Follows the user's own input through a tool, one step at a time. `build` returns
//   [{ title, text, value?, rows?: [[label, value, note?]], tone?: 'ok' | 'err' }]
// or null when the input is empty or invalid. It runs only while the panel is open.
// Children go above the steps, for a control that picks what to follow.
export function Walkthrough({ build, label = 'Show me how, step by step', note = 'using what you typed', empty = 'Enter something valid above and the steps will appear here.', children }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [all, setAll] = useState(false);
  const steps = useMemo(() => {
    if (!open) return null;
    try {
      return build();
    } catch (e) {
      return null; // half-typed input
    }
  }, [open, build]);

  if (!open) {
    return (
      <div className="walk">
        <button type="button" className="tl-btn secondary walk-open" aria-expanded="false" onClick={() => setOpen(true)}>👣 {label}</button>
      </div>
    );
  }

  const count = steps?.length || 0;
  const i = Math.min(at, Math.max(0, count - 1)); // changing the input can shorten the list
  const step = (s, n) => (
    <div key={n} className="walk-step">
      <h3><span className="walk-no">{n + 1}</span>{s.title}</h3>
      <p>{s.text}</p>
      {s.value !== undefined && <pre className={`walk-value ${s.tone || ''}`}>{s.value}</pre>}
      {s.rows && (
        <div className="walk-rows" tabIndex={0} role="group" aria-label={s.title}>
          <table>
            <tbody>
              {s.rows.map(([k, v, note], r) => (
                <tr key={r}><th scope="row">{k}</th><td><code>{v}</code></td>{note !== undefined && <td>{note}</td>}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <section className="walk walk-panel" aria-label={label}>
      <div className="walk-head">
        <strong>{count > 0 && !all ? `Step ${i + 1} of ${count}` : 'Step by step'}</strong>
        <span>{note}</span>
        {count > 1 && <button type="button" className="tl-btn secondary" onClick={() => setAll(!all)}>{all ? 'One at a time' : 'Show all'}</button>}
        <button type="button" className="tl-btn secondary" aria-expanded="true" onClick={() => setOpen(false)}>Close</button>
      </div>
      {children}
      {count === 0 && <p>{empty}</p>}
      {count > 0 && (all ? steps.map(step) : <div aria-live="polite">{step(steps[i], i)}</div>)}
      {count > 0 && !all && (
        <div className="walk-nav">
          <button type="button" className="tl-btn secondary" disabled={i === 0} onClick={() => setAt(i - 1)}>← Back</button>
          <button type="button" className="tl-btn" disabled={i === count - 1} onClick={() => setAt(i + 1)}>Next step →</button>
        </div>
      )}
    </section>
  );
}

export default Walkthrough;
