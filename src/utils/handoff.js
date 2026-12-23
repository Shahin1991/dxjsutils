import { useEffect } from 'react';
import { pathRouting } from './route';

// Send something from one tool to another, e.g. the text of a scanned boarding pass to the
// Boarding Pass Decoder. The payload is held in memory only until the target tool opens and
// takes it, so nothing is written to disk.
const pending = new Map();

// Where each handoff came from, so the receiving tool can say so and offer a way back.
// Entries expire quickly, so a later direct visit to the same tool shows no banner.
const origins = new Map();
const ORIGIN_TTL_MS = 5000;

// Leave a payload for a tool without navigating to it.
export function offer(toolId, payload) {
  pending.set(toolId, payload);
}

export function handoff(toolId, payload) {
  offer(toolId, payload);
  const from = window.location.hash.replace(/^#\//, '') || (pathRouting() ? window.location.pathname.replace(/^\//, '') : '');
  if (from && from !== toolId) origins.set(toolId, { from, at: Date.now() });
  window.location.hash = `#/${toolId}`;
}

export function handoffOrigin(toolId) {
  const o = origins.get(toolId);
  return o && Date.now() - o.at < ORIGIN_TTL_MS ? o.from : null;
}

export function peekHandoff(toolId) {
  return pending.get(toolId);
}

export function clearHandoff(toolId) {
  pending.delete(toolId);
}

// For the receiving tool: read the payload during the first render (useState initialiser), and
// clear it once mounted. Peeking rather than taking keeps it safe when React calls initialisers twice.
export function useClearHandoff(toolId) {
  useEffect(() => clearHandoff(toolId), [toolId]);
}
