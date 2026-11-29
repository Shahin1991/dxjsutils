import React, { useEffect, useRef, useState } from 'react';
import { copyText } from '../utils/clipboard';

// Copy-to-clipboard button with inline "Copied!" feedback.
// An empty label gives a compact icon-only button; name it with `title`.
export function CopyButton({ text, label = 'Copy', title = 'Copy', className = '' }) {
  const [state, setState] = useState('idle'); // idle | copied | failed
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = async () => {
    const ok = await copyText(typeof text === 'function' ? text() : text);
    setState(ok ? 'copied' : 'failed');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 1500);
  };

  const iconOnly = !label;
  const status = state === 'copied' ? 'Copied!' : state === 'failed' ? 'Copy failed' : '';
  const content = iconOnly
    ? { idle: '📋', copied: '✓', failed: '✕' }[state]
    : state === 'copied' ? `✓ ${status}` : status || `📋 ${label}`;

  return (
    <button
      type="button"
      className={`copy-btn ${iconOnly ? 'icon-only' : ''} ${className}`}
      onClick={onClick}
      disabled={!text}
      aria-live="polite"
      aria-label={iconOnly ? status || title : undefined}
      title={iconOnly ? status || title : undefined}
    >
      {content}
    </button>
  );
}

export default CopyButton;
