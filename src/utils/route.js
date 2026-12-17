// URL <-> view. The website has a real path per tool ("/json-viewer"), prerendered by
// scripts/build-seo-pages.js so search engines can index each one. The desktop app (file://) and the
// dev server use the hash ("#/json-viewer"). Hash links keep working on the website too.
export const pathRouting = () =>
  /^https?:$/.test(window.location.protocol) && Boolean(document.querySelector('meta[name="dx-path-routing"]'));

const HOME = { view: 'home', id: null };

function fromSlug(slug, isTool) {
  if (slug === 'help' || slug === 'how-it-works') return { view: slug, id: null };
  return isTool(slug) ? { view: 'utility', id: slug } : null;
}

export function parseLocation(isTool, loc = window.location, paths = pathRouting()) {
  const fromHash = fromSlug(loc.hash.replace(/^#\/?/, ''), isTool);
  if (fromHash) return fromHash;
  if (paths) {
    const fromPath = fromSlug(loc.pathname.replace(/^\/|\/$/g, ''), isTool);
    if (fromPath) return fromPath;
  }
  return HOME;
}

export function urlFor(route, loc = window.location, paths = pathRouting()) {
  if (paths) {
    if (route.view === 'utility') return `/${route.id}`;
    if (route.view === 'how-it-works') return '/how-it-works';
    return route.view === 'help' ? '/#/help' : '/';
  }
  if (route.view === 'utility') return `#/${route.id}`;
  if (route.view === 'how-it-works') return '#/how-it-works';
  return route.view === 'help' ? '#/help' : loc.pathname + loc.search;
}
