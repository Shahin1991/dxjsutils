import React, { useEffect, useRef, useState } from 'react';
import { UNARY, CONSTANTS, fmt } from './utils/scientific';

// fresh: display holds a computed value (constant / function result) that the next digit replaces,
// but that already counts as the operand for a pending operator.
const INIT = { display: '0', acc: null, op: null, reset: false, fresh: false };
const OPS = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^' };

function compute(a, op, b) {
  let r;
  if (op === '+') r = a + b;
  else if (op === '-') r = a - b;
  else if (op === '*') r = a * b;
  else if (op === '^') r = Math.pow(a, b);
  else r = b === 0 ? NaN : a / b;
  return Number.isFinite(r) ? String(parseFloat(r.toPrecision(12))) : 'Error';
}

function reduce(prev, key, deg = true) {
  let s = prev.display === 'Error' ? INIT : prev;
  if (/^\d$/.test(key)) {
    if (s.reset || s.fresh) return { ...s, display: key, reset: false, fresh: false };
    return { ...s, display: s.display === '0' ? key : s.display + key };
  }
  if (CONSTANTS[key] !== undefined) return { ...s, display: fmt(CONSTANTS[key]), reset: false, fresh: true };
  if (UNARY[key]) {
    const res = fmt(UNARY[key](parseFloat(s.display), deg));
    return { ...s, display: res, reset: false, fresh: res !== 'Error' };
  }
  switch (key) {
    case '.':
      if (s.reset || s.fresh) return { ...s, display: '0.', reset: false, fresh: false };
      return s.display.includes('.') ? s : { ...s, display: s.display + '.' };
    case 'C':
      return INIT;
    case 'B':
      if (s.reset || s.fresh) return s;
      return { ...s, display: s.display.length > 1 && s.display !== '-0' ? s.display.slice(0, -1) : '0' };
    case '±':
      return s.display === '0' ? s : { ...s, display: s.display.startsWith('-') ? s.display.slice(1) : '-' + s.display };
    case '%':
      return { ...s, display: fmt(parseFloat(s.display) / 100) };
    case '=': {
      if (!s.op || s.acc === null) return s;
      const res = compute(s.acc, s.op, parseFloat(s.display));
      return { display: res, acc: null, op: null, reset: true, fresh: false };
    }
    default: {
      if (!OPS[key]) return s;
      if (s.op && !s.reset) {
        const res = compute(s.acc, s.op, parseFloat(s.display));
        return { display: res, acc: res === 'Error' ? null : parseFloat(res), op: res === 'Error' ? null : key, reset: true, fresh: false };
      }
      return { ...s, acc: parseFloat(s.display), op: key, reset: true, fresh: false };
    }
  }
}

const KEYS = [
  ['C', '±', '%', '/'],
  ['7', '8', '9', '*'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['0', '.', 'B', '='],
];

const SCI_KEYS = [
  'sin', 'cos', 'tan', 'pi',
  'asin', 'acos', 'atan', 'e',
  'ln', 'log', 'exp', 'pow10',
  'sq', 'sqrt', 'cbrt', '^',
  'inv', 'fact', 'abs', 'deg',
];
const SCI_LABEL = {
  sin: 'sin', cos: 'cos', tan: 'tan', asin: 'sin⁻¹', acos: 'cos⁻¹', atan: 'tan⁻¹',
  pi: 'π', e: 'e', ln: 'ln', log: 'log', exp: 'eˣ', pow10: '10ˣ',
  sq: 'x²', sqrt: '√x', cbrt: '∛x', '^': 'xʸ', inv: '1/x', fact: 'x!', abs: '|x|',
};

export function Calculator() {
  const [s, setS] = useState(INIT);
  const [sci, setSci] = useState(false);
  const [deg, setDeg] = useState(true);
  const degRef = useRef(deg);
  degRef.current = deg;
  const press = (k) => setS((p) => reduce(p, k, degRef.current));

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target.tagName;
      if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || e.target.isContentEditable) return;
      // Leave Enter/Space on focused buttons (sidebar, header) and keys inside open dialogs alone.
      if (t === 'BUTTON' && !e.target.closest('.calc-keys') && (e.key === 'Enter' || e.key === ' ')) return;
      if (document.querySelector('[role="dialog"]')) return;
      let k = null;
      if (/^[0-9.+\-*/%^]$/.test(e.key)) k = e.key;
      else if (e.key === '^') k = '^';
      else if (e.key === 'x' || e.key === 'X') k = '*';
      else if (e.key === 'Enter' || e.key === '=') k = '=';
      else if (e.key === 'Escape' || e.key.toLowerCase() === 'c') k = 'C';
      else if (e.key === 'Backspace') k = 'B';
      if (k) {
        e.preventDefault();
        setS((p) => reduce(p, k, degRef.current));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const label = (k) => (OPS[k] ? OPS[k] : k === 'B' ? '⌫' : k);

  return (
    <div className="calc-container">
      <h2 className="calc-title">🧮 Calculator</h2>
      <div className="calc-modes" role="group" aria-label="Calculator mode">
        {[['Standard', false], ['Scientific', true]].map(([name, v]) => (
          <button key={name} type="button" className={`calc-mode ${sci === v ? 'on' : ''}`} aria-pressed={sci === v} onClick={() => setSci(v)}>
            {name}
          </button>
        ))}
      </div>
      <div className={`calc-body ${sci ? 'sci' : ''}`}>
        <div className="calc-screen">
          <div className="calc-expr">{s.op && s.acc !== null ? `${s.acc} ${OPS[s.op]}` : ' '}</div>
          <div className="calc-display">{s.display}</div>
        </div>
        {sci && (
          <div className="calc-keys calc-sci-keys">
            {SCI_KEYS.map((k) =>
              k === 'deg' ? (
                <button key={k} type="button" className="calc-key fn" aria-label={deg ? 'Angle mode: degrees. Switch to radians' : 'Angle mode: radians. Switch to degrees'} onClick={() => setDeg((d) => !d)}>
                  {deg ? 'DEG' : 'RAD'}
                </button>
              ) : (
                <button key={k} type="button" className={`calc-key fn ${s.op === k ? 'active' : ''}`} onClick={() => press(k)}>
                  {SCI_LABEL[k]}
                </button>
              )
            )}
          </div>
        )}
        <div className="calc-keys">
          {KEYS.flat().map((k) => (
            <button
              key={k}
              type="button"
              className={`calc-key ${OPS[k] || k === '=' ? 'op' : ''} ${s.op === k ? 'active' : ''}`}
              onClick={() => press(k)}
            >
              {label(k)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
