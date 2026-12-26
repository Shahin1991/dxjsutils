import React, { useEffect, useRef, useState } from 'react';

const THEMES = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
const CONTRASTS = [['system', 'System'], ['normal', 'Normal'], ['high', 'High']];

function Choice({ legend, name, options, setting }) {
  return (
    <fieldset className="display-choice">
      <legend>{legend}</legend>
      <div className="display-options">
        {options.map(([value, label]) => (
          <label key={value} className={setting.choice === value ? 'on' : ''}>
            <input type="radio" name={name} value={value} checked={setting.choice === value} onChange={() => setting.set(value)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function DisplayMenu({ theme, contrast }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    rootRef.current?.querySelector('input:checked')?.focus();
    const onPointer = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="display-menu"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }}
      onBlur={(e) => {
        // Tabbing out closes it; a click on empty space inside (no new focus target) does not.
        if (e.relatedTarget && !rootRef.current?.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="header-btn"
        aria-expanded={open}
        aria-controls="display-panel"
        aria-label="Display settings"
        title="Theme and contrast"
        onClick={() => setOpen((o) => !o)}
      >
        <svg className="display-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <circle cx="8" cy="8" r="6.5" />
          <path d="M8 1.5a6.5 6.5 0 0 1 0 13z" />
        </svg>
        <span className="header-btn-text">Display</span>
      </button>
      {open && (
        <div id="display-panel" className="display-panel" role="group" aria-label="Display settings">
          <Choice legend="Theme" name="display-theme" options={THEMES} setting={theme} />
          <Choice legend="Contrast" name="display-contrast" options={CONTRASTS} setting={contrast} />
          <p>System follows this device’s own settings.</p>
        </div>
      )}
    </div>
  );
}

export default DisplayMenu;
