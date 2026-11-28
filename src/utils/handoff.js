import { useEffect } from 'react';

// Send something from one tool to another, e.g. the text of a scanned boarding pass to the
// Boarding Pass Decoder. The payload is held in memory only until the target tool opens and
// takes it, so nothing is written to disk.
const pending = new Map();

export function handoff(toolId, payload) {
  pending.set(toolId, payload);
  window.location.hash = `#/${toolId}`;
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
