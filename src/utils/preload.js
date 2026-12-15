// Registry of each tool's chunk loader, so a tool can start downloading when the user shows
// intent (hover, focus, palette highlight) and be ready by the time they open it.
const loaders = {};

export function registerLoader(id, loader) {
  loaders[id] = loader;
  return loader;
}

export function preloadUtility(id) {
  const load = loaders[id];
  if (load) load().catch(() => {}); // failures resurface when the tool is actually opened
}
