import React, { useMemo } from 'react';
import { useToolState } from '../../utils/toolState';
import { compileFunction, derivativeText, sample, toPath, findRoots, ticks, zoom, pan, fitY, fmtNum } from './utils/graph';

const W = 640;
const H = 420;
const DEFAULT_VIEW = { xmin: -10, xmax: 10, ymin: -10, ymax: 10 };
// Colour plus a different dash pattern, so curves are not told apart by colour alone.
const STYLES = [
  { color: 'var(--graph-1)', dash: '' },
  { color: 'var(--graph-2)', dash: '8 4' },
  { color: 'var(--graph-3)', dash: '2 4' },
];
const EXAMPLES = ['x^2 - 4', 'sin(x)', '1/x', 'sqrt(x)', 'abs(x)', 'exp(x)', 'log(x)', 'x^3 - 3x'];

export function FunctionGrapher() {
  // Everything stays in memory only; nothing is saved or sent.
  const [inputs, setInputs] = useToolState('inputs', () => ['x^2 - 4', '', '']);
  const [view, setView] = useToolState('view', DEFAULT_VIEW);
  const [showDerivative, setShowDerivative] = useToolState('derivative', false);
  const [showRoots, setShowRoots] = useToolState('roots', true);

  const series = useMemo(
    () =>
      inputs.map((text, i) => {
        const c = compileFunction(text);
        if (!c.fn) return { ...c, i };
        const pts = sample(c.fn, view.xmin, view.xmax);
        const out = { ...c, i, pts, roots: findRoots(c.fn, view.xmin, view.xmax) };
        if (i === 0 && showDerivative) {
          const d = derivativeText(c.node);
          if (d.text) {
            const dc = compileFunction(d.text);
            out.derivative = { text: d.text, pts: dc.fn ? sample(dc.fn, view.xmin, view.xmax) : [] };
          } else out.derivativeError = d.error;
        }
        return out;
      }),
    [inputs, view, showDerivative]
  );

  const set = (i, v) => setInputs((list) => list.map((t, j) => (j === i ? v : t)));
  const sx = (x) => ((x - view.xmin) / (view.xmax - view.xmin)) * W;
  const sy = (y) => H - ((y - view.ymin) / (view.ymax - view.ymin)) * H;
  const xt = ticks(view.xmin, view.xmax);
  const yt = ticks(view.ymin, view.ymax);
  const active = series.filter((s) => s.fn);
  const axisX = view.ymin <= 0 && view.ymax >= 0 ? sy(0) : null;
  const axisY = view.xmin <= 0 && view.xmax >= 0 ? sx(0) : null;

  const autoFit = () => {
    const fit = fitY(active.map((s) => s.pts));
    if (fit) setView((v) => ({ ...v, ...fit }));
  };

  const tableXs = Array.from({ length: 11 }, (_, k) => view.xmin + ((view.xmax - view.xmin) * k) / 10);

  return (
    <div className="tl-container">
      <h2 className="tl-title">📈 Function Grapher</h2>
      <p className="tl-desc">Type a rule using x, such as <code>x^2 - 4</code> or <code>sin(x)</code>, and see its graph. Plot up to three at once, compare slopes, and read exact values from the table below.</p>

      <div className="tl-panel">
        {inputs.map((text, i) => {
          const s = series[i];
          return (
            <div key={i} className="fg-line">
              <label className="tl-label" htmlFor={`fg-f-${i}`}>
                <svg width="28" height="8" aria-hidden="true"><line x1="0" y1="4" x2="28" y2="4" stroke={STYLES[i].color} strokeWidth="3" strokeDasharray={STYLES[i].dash} /></svg>{' '}
                Function {i + 1}: y =
              </label>
              <input id={`fg-f-${i}`} value={text} spellCheck={false} autoComplete="off" placeholder={i === 0 ? 'x^2 - 4' : 'optional'} aria-invalid={Boolean(s.error)} aria-describedby={s.error ? `fg-err-${i}` : undefined} onChange={(e) => set(i, e.target.value)} />
              {s.error && <p id={`fg-err-${i}`} className="tl-err" role="alert">⚠ {s.error}</p>}
            </div>
          );
        })}
        <div className="tl-row tl-gap fg-examples">
          <span className="tl-muted">Try:</span>
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="tl-btn secondary" onClick={() => setInputs((l) => [ex, l[1], l[2]])}>{ex}</button>
          ))}
        </div>
        <div className="tl-row tl-gap">
          <label className="up-check"><input type="checkbox" checked={showDerivative} onChange={(e) => setShowDerivative(e.target.checked)} /> Show the slope (derivative) of function 1</label>
          <label className="up-check"><input type="checkbox" checked={showRoots} onChange={(e) => setShowRoots(e.target.checked)} /> Mark where it crosses y = 0</label>
        </div>
      </div>

      <div className="tl-panel">
        <svg className="fg-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={active.length ? `Graph of ${active.map((s) => `y = ${s.text}`).join(' and ')}. A table of values follows the graph.` : 'Empty graph. Type a function above.'}>
          <rect width={W} height={H} className="fg-bg" />
          {xt.map((v) => <line key={`gx${v}`} x1={sx(v)} x2={sx(v)} y1="0" y2={H} className="fg-grid" />)}
          {yt.map((v) => <line key={`gy${v}`} x1="0" x2={W} y1={sy(v)} y2={sy(v)} className="fg-grid" />)}
          {axisX !== null && <line x1="0" x2={W} y1={axisX} y2={axisX} className="fg-axis" />}
          {axisY !== null && <line x1={axisY} x2={axisY} y1="0" y2={H} className="fg-axis" />}
          {xt.map((v) => v !== 0 && <text key={`tx${v}`} x={sx(v)} y={Math.min(H - 4, Math.max(12, (axisX ?? H) + 14))} textAnchor="middle" className="fg-tick">{fmtNum(v)}</text>)}
          {yt.map((v) => v !== 0 && <text key={`ty${v}`} x={Math.min(W - 4, Math.max(4, (axisY ?? 0) + 4))} y={sy(v) - 3} className="fg-tick">{fmtNum(v)}</text>)}
          {series.map((s) => s.derivative && s.derivative.pts.length > 0 && (
            <path key={`d${s.i}`} d={toPath(s.derivative.pts, view, W, H)} className="fg-curve" stroke={STYLES[0].color} strokeOpacity="0.55" strokeDasharray="1 5" />
          ))}
          {series.map((s) => s.pts && <path key={s.i} d={toPath(s.pts, view, W, H)} className="fg-curve" stroke={STYLES[s.i].color} strokeDasharray={STYLES[s.i].dash} />)}
          {showRoots && series.map((s) => (s.roots || []).map((r, k) => <circle key={`${s.i}-${k}`} cx={sx(r)} cy={sy(0)} r="5" className="fg-root" stroke={STYLES[s.i].color} />))}
        </svg>

        <div className="tl-row tl-gap fg-controls" role="group" aria-label="Move and zoom the graph">
          <button type="button" className="tl-btn secondary" onClick={() => setView((v) => zoom(v, 0.5))}>Zoom in</button>
          <button type="button" className="tl-btn secondary" onClick={() => setView((v) => zoom(v, 2))}>Zoom out</button>
          <button type="button" className="tl-btn secondary" aria-label="Move left" onClick={() => setView((v) => pan(v, -0.25, 0))}>←</button>
          <button type="button" className="tl-btn secondary" aria-label="Move right" onClick={() => setView((v) => pan(v, 0.25, 0))}>→</button>
          <button type="button" className="tl-btn secondary" aria-label="Move up" onClick={() => setView((v) => pan(v, 0, 0.25))}>↑</button>
          <button type="button" className="tl-btn secondary" aria-label="Move down" onClick={() => setView((v) => pan(v, 0, -0.25))}>↓</button>
          <button type="button" className="tl-btn secondary" disabled={!active.length} onClick={autoFit}>Fit height to curves</button>
          <button type="button" className="tl-btn secondary" onClick={() => setView(DEFAULT_VIEW)}>Reset view</button>
        </div>
        <p className="tl-muted" aria-live="polite">Showing x from {fmtNum(view.xmin)} to {fmtNum(view.xmax)} and y from {fmtNum(view.ymin)} to {fmtNum(view.ymax)}.</p>
      </div>

      {active.map((s) => (
        <div key={s.i} className="tl-panel" aria-live="polite">
          <strong style={{ color: STYLES[s.i].color }}>y = {s.text}</strong>
          <p className="tl-muted">
            {s.roots.length ? `Crosses y = 0 at x ≈ ${s.roots.map(fmtNum).join(', ')}.` : 'Does not cross y = 0 in this view.'}
            {s.derivative && ` Slope (derivative): ${s.derivative.text}.`}
            {s.derivativeError && ` ${s.derivativeError}`}
          </p>
        </div>
      ))}

      {active.length > 0 && (
        <div className="tl-panel">
          <h3 className="fg-h">Table of values</h3>
          <div className="fg-table-wrap">
            <table className="tl-table">
              <caption className="tl-muted">y at 11 evenly spaced x-values across the current view. “—” means undefined there.</caption>
              <thead>
                <tr><th scope="col">x</th>{active.map((s) => <th key={s.i} scope="col">y = {s.text}</th>)}</tr>
              </thead>
              <tbody>
                {tableXs.map((x) => (
                  <tr key={x}><th scope="row">{fmtNum(x)}</th>{active.map((s) => <td key={s.i}>{fmtNum(s.fn(x))}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="tl-muted">Use * or just write 2x for multiply, ^ for powers. Functions: sin cos tan asin acos atan sqrt cbrt abs exp log (natural) log10 log2 floor ceil round. Constants: pi, e. Angles are in radians.</p>
    </div>
  );
}
