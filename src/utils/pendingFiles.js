// Files dropped outside a tool's own drop zone. They wait here until a FileDrop that accepts them
// is on screen: either one already showing, or one in the tool that is about to open.
const TTL_MS = 10000;
let pending = null;
const zones = new Set();

export function offerFiles(toolId, files) {
  pending = { toolId, files, at: Date.now() };
}

// For FileDrop, once mounted. `take` returns true if it accepted the files.
export function claimFiles(toolId, take) {
  if (!pending || pending.toolId !== toolId || Date.now() - pending.at > TTL_MS) return;
  const { files } = pending;
  if (take(files)) pending = null;
}

export function registerZone(take) {
  zones.add(take);
  return () => zones.delete(take);
}

// Hand files to the first drop zone on screen that accepts them.
export const dropOnZone = (files) => [...zones].some((take) => take(files));
