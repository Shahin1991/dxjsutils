import React, { useEffect, useMemo, useState } from 'react';
import { HELP } from '../config/help';
import { readJSON, writeJSON } from '../utils/storage';

const WORD_MS = 90; // delay between words
const HOLD_MS = 2600; // pause once a line is fully typed

const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// Lines to type out: the summary, then each step.
export function buildLines(help) {
  return [help.summary, ...help.howTo.map((s, i) => `Step ${i + 1}: ${s}`)];
}

// Types the tool's instructions word by word once through every line, then rests on the summary.
export function InstructionBanner({ utilityId }) {
  const help = HELP[utilityId];
  const lines = useMemo(() => (help ? buildLines(help) : []), [help]);
  const [hidden, setHidden] = useState(() => readJSON('hideInstructions', false));
  // The typing plays the first time you open a tool. After that the summary is simply there.
  const [seen] = useState(() => readJSON('instructionsSeen', []).includes(utilityId));
  const [line, setLine] = useState(0);
  const [words, setWords] = useState(seen ? Infinity : 0);
  const [finished, setFinished] = useState(seen);
  const reduced = useMemo(prefersReducedMotion, []);

  const tokens = useMemo(() => (lines[line] || '').split(' '), [lines, line]);

  useEffect(() => {
    if (hidden || reduced || finished || lines.length === 0) return undefined;
    const done = words >= tokens.length;
    const t = setTimeout(() => {
      if (!done) setWords((w) => w + 1);
      else if (line === lines.length - 1) {
        setLine(0);
        setWords(Infinity);
        setFinished(true);
      } else {
        setLine((l) => l + 1);
        setWords(0);
      }
    }, done ? HOLD_MS : WORD_MS);
    return () => clearTimeout(t);
  }, [hidden, reduced, finished, lines, line, tokens, words]);

  useEffect(() => {
    if (!help || hidden) return;
    const all = readJSON('instructionsSeen', []);
    if (!all.includes(utilityId)) writeJSON('instructionsSeen', [...all, utilityId]);
  }, [help, hidden, utilityId]);

  if (!help) return null;

  const toggle = (value) => {
    setHidden(value);
    writeJSON('hideInstructions', value);
  };

  if (hidden) {
    return (
      <button type="button" className="instr-show" onClick={() => toggle(false)}>
        💡 Show instructions
      </button>
    );
  }

  return (
    <section className={`instr ${finished || reduced ? 'done' : ''}`} aria-label="How to use this tool">
      <span className="instr-icon" aria-hidden="true">✨</span>
      <div className="instr-body">
        {reduced ? (
          <>
            <p className="instr-line">{help.summary}</p>
            <ol className="instr-steps">
              {help.howTo.map((s) => <li key={s}>{s}</li>)}
            </ol>
          </>
        ) : (
          <>
            {/* Screen readers get the full text at once instead of a stream of fragments. */}
            <span className="sr-only">{lines.join(' ')}</span>
            <p className="instr-line" aria-hidden="true">
              {tokens.slice(0, words).join(' ')}
              {!finished && <span className="instr-caret" />}
            </p>
            <div className="instr-dots" aria-hidden="true">
              {lines.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  tabIndex={-1}
                  className={`instr-dot ${i === line ? 'on' : ''}`}
                  onClick={() => { setLine(i); setWords(Infinity); setFinished(true); }}
                  title={i === 0 ? 'Overview' : `Step ${i}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
      <button type="button" className="instr-hide" onClick={() => toggle(true)} aria-label="Hide instructions" title="Hide instructions">
        ✕
      </button>
    </section>
  );
}

export default InstructionBanner;
