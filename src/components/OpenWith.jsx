import React, { useEffect, useRef } from 'react';
import { AVAILABLE_UTILITIES } from '../config/utilities';
import { preloadUtility } from '../utils/preload';
import { useFocusTrap } from '../utils/useFocusTrap';

const PREVIEW = 160;

// Shown after something is pasted on Home or dropped on the page: says what it looks like and offers the
// tools that can use it. The best match has focus, so paste then Enter opens it.
export function OpenWith({ found, text, files, onOpen, onClose }) {
  const ref = useRef(null);
  useFocusTrap(ref);
  const tools = found.tools.map((t) => ({ ...t, tool: AVAILABLE_UTILITIES.find((u) => u.id === t.id) })).filter((t) => t.tool);
  const best = tools[0]?.id;
  useEffect(() => {
    if (best) preloadUtility(best);
  }, [best]);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') onClose();
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...ref.current.querySelectorAll('.openwith-item')];
    const at = items.indexOf(document.activeElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };

  const preview = files ? files.map((f) => f.name).join(', ') : text.trim();
  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div ref={ref} className="palette openwith" role="dialog" aria-modal="true" aria-labelledby="openwith-title" onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <h2 id="openwith-title">This looks like {found.what}</h2>
        <p className="openwith-preview">{preview.length > PREVIEW ? `${preview.slice(0, PREVIEW)}…` : preview}</p>
        <ul className="palette-list">
          {tools.map((t) => (
            <li key={t.id}>
              <button type="button" className="palette-item openwith-item" onClick={() => onOpen(t)} onMouseEnter={() => preloadUtility(t.id)} onFocus={() => preloadUtility(t.id)}>
                <span className="nav-icon" aria-hidden="true">{t.tool.icon}</span>
                <span className="palette-name"><strong>{t.tool.name}</strong><span className="openwith-why">{t.why}</span></span>
              </button>
            </li>
          ))}
        </ul>
        <div className="openwith-foot">
          <span>Worked out on this device. Nothing was sent.</span>
          <button type="button" className="tl-btn secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

export default OpenWith;
