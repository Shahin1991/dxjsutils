import {
  create,
  parseDependencies,
  derivativeDependencies,
  addDependencies,
  subtractDependencies,
  multiplyDependencies,
  divideDependencies,
  unaryMinusDependencies,
  powDependencies,
  modDependencies,
  sqrtDependencies,
  cbrtDependencies,
  absDependencies,
  expDependencies,
  logDependencies,
  log10Dependencies,
  log2Dependencies,
  sinDependencies,
  cosDependencies,
  tanDependencies,
  asinDependencies,
  acosDependencies,
  atanDependencies,
  sinhDependencies,
  coshDependencies,
  tanhDependencies,
  floorDependencies,
  ceilDependencies,
  roundDependencies,
  signDependencies,
  minDependencies,
  maxDependencies,
  piDependencies,
  eDependencies,
} from 'mathjs';

// A custom mathjs build: only the functions a student needs. This keeps the bundle small, leaves
// out the LGPL sparse-matrix code in the full build, and means expressions cannot reach import(),
// createUnit() or other powerful functions. mathjs parses the text itself; nothing is eval()'d.
const math = create({
  parseDependencies, derivativeDependencies, addDependencies, subtractDependencies, multiplyDependencies,
  divideDependencies, unaryMinusDependencies, powDependencies, modDependencies, sqrtDependencies,
  cbrtDependencies, absDependencies, expDependencies, logDependencies, log10Dependencies, log2Dependencies,
  sinDependencies, cosDependencies, tanDependencies, asinDependencies, acosDependencies, atanDependencies,
  sinhDependencies, coshDependencies, tanhDependencies, floorDependencies, ceilDependencies,
  roundDependencies, signDependencies, minDependencies, maxDependencies, piDependencies, eDependencies,
});

export const MAX_LENGTH = 200;

// "y = x^2", "f(x) = x^2" and "x^2" all mean the same thing. Also let students write 2x, x(x+1).
function clean(text) {
  return text.trim().replace(/^\s*(y|f\s*\(\s*x\s*\))\s*=(?!=)/i, '').trim();
}

// Compile text into a function of x. Returns { fn, node, text } or { error }.
export function compileFunction(input) {
  const text = clean(String(input || ''));
  if (!text) return { empty: true };
  if (text.length > MAX_LENGTH) return { error: `Too long: keep it under ${MAX_LENGTH} characters.` };
  try {
    const node = math.parse(text);
    const code = node.compile();
    const probe = code.evaluate({ x: 1 });
    if (typeof probe !== 'number') {
      return { error: 'This does not give a single number for x. Write it using x, for example x^2 - 3.' };
    }
    const fn = (x) => {
      try {
        const v = code.evaluate({ x });
        return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
      } catch {
        return NaN;
      }
    };
    return { fn, node, text };
  } catch (e) {
    const msg = String(e.message || e).replace(/\s*\(char \d+\)/, '');
    if (/Undefined symbol (\w+)/.test(msg)) {
      return { error: `Unknown name "${msg.match(/Undefined symbol (\w+)/)[1]}". Use only x, numbers, pi, e and functions like sin(x).` };
    }
    if (/Undefined function (\w+)/.test(msg)) {
      return { error: `Unknown function "${msg.match(/Undefined function (\w+)/)[1]}". Try sin, cos, tan, sqrt, abs, log, ln-style log(x), exp.` };
    }
    return { error: `Could not read this: ${msg}` };
  }
}

// The derivative as readable text, or an error message.
export function derivativeText(node) {
  try {
    return { text: math.derivative(node, 'x').toString({ parenthesis: 'keep' }) };
  } catch {
    return { error: 'Cannot differentiate this expression.' };
  }
}

// Sample fn across [xmin, xmax]. Points where the function is undefined or runs off to
// infinity are NaN so the line breaks there instead of joining across an asymptote.
export function sample(fn, xmin, xmax, count = 400) {
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const x = xmin + ((xmax - xmin) * i) / count;
    const y = fn(x);
    pts.push({ x, y: Number.isFinite(y) && Math.abs(y) < 1e9 ? y : NaN });
  }
  return pts;
}

// SVG path "d" for sampled points in a viewport; breaks at gaps and at asymptote jumps.
export function toPath(pts, view, width, height) {
  const { xmin, xmax, ymin, ymax } = view;
  const sx = (x) => ((x - xmin) / (xmax - xmin)) * width;
  const sy = (y) => height - ((y - ymin) / (ymax - ymin)) * height;
  const span = ymax - ymin;
  let d = '';
  let pen = false;
  let prev = null;
  for (const p of pts) {
    if (Number.isNaN(p.y)) {
      pen = false;
      prev = null;
      continue;
    }
    const jump = prev && Math.sign(prev.y) !== Math.sign(p.y) && Math.abs(p.y - prev.y) > span * 2;
    if (!pen || jump) {
      d += `M${sx(p.x).toFixed(1)} ${Math.max(-1e5, Math.min(1e5, sy(p.y))).toFixed(1)}`;
      pen = true;
    } else {
      d += `L${sx(p.x).toFixed(1)} ${Math.max(-1e5, Math.min(1e5, sy(p.y))).toFixed(1)}`;
    }
    prev = p;
  }
  return d;
}

// x-values where fn crosses zero in the window, found by sign change then bisection.
export function findRoots(fn, xmin, xmax, count = 800) {
  const roots = [];
  let px = xmin;
  let py = fn(px);
  for (let i = 1; i <= count; i++) {
    const x = xmin + ((xmax - xmin) * i) / count;
    const y = fn(x);
    if (py === 0) roots.push(px);
    else if (!Number.isNaN(py) && !Number.isNaN(y) && py * y < 0) {
      let a = px;
      let b = x;
      let fa = py;
      for (let k = 0; k < 60; k++) {
        const m = (a + b) / 2;
        const fm = fn(m);
        if (fa * fm <= 0) b = m;
        else {
          a = m;
          fa = fm;
        }
      }
      const r = (a + b) / 2;
      // A sign change across an asymptote (tan, 1/x) is not a root.
      if (Math.abs(fn(r)) < 1e-6) roots.push(r);
    }
    px = x;
    py = y;
  }
  if (py === 0) roots.push(px);
  return roots.map((r) => parseFloat(r.toPrecision(8))).filter((r, i, a) => i === 0 || Math.abs(r - a[i - 1]) > 1e-9);
}

// Grid spacing that gives roughly 5-10 lines: 1, 2 or 5 times a power of ten.
export function niceStep(range) {
  const raw = range / 8;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / pow;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * pow;
}

export function ticks(min, max) {
  const step = niceStep(max - min);
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(parseFloat(v.toPrecision(12)));
  return out;
}

export function zoom(view, factor) {
  const cx = (view.xmin + view.xmax) / 2;
  const cy = (view.ymin + view.ymax) / 2;
  const hx = ((view.xmax - view.xmin) / 2) * factor;
  const hy = ((view.ymax - view.ymin) / 2) * factor;
  return { xmin: cx - hx, xmax: cx + hx, ymin: cy - hy, ymax: cy + hy };
}

export function pan(view, dx, dy) {
  const w = view.xmax - view.xmin;
  const h = view.ymax - view.ymin;
  return { xmin: view.xmin + dx * w, xmax: view.xmax + dx * w, ymin: view.ymin + dy * h, ymax: view.ymax + dy * h };
}

// A y-range that fits the sampled curves, ignoring extreme outliers near asymptotes.
export function fitY(seriesPts) {
  const ys = seriesPts.flatMap((pts) => pts.map((p) => p.y).filter((y) => !Number.isNaN(y))).sort((a, b) => a - b);
  if (ys.length < 2) return null;
  const lo = ys[Math.floor(ys.length * 0.02)];
  const hi = ys[Math.ceil(ys.length * 0.98) - 1];
  const pad = (hi - lo || 2) * 0.1;
  return { ymin: lo - pad, ymax: hi + pad };
}

export const fmtNum = (n) => (Number.isFinite(n) ? String(parseFloat(n.toPrecision(6))) : '—');
