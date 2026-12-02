// localStorage helpers that never throw (private windows / blocked storage).
export function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    // ignore storage errors
  }
}

// Browsers may clear a site's saved data when space runs low (Safari after 7 days unused).
// "Persistent" storage is exempt. Both functions answer 'granted', 'not-granted' or 'unsupported', and never throw.
const answer = async (ask) => {
  try {
    return (await ask()) ? 'granted' : 'not-granted';
  } catch (e) {
    return 'unsupported';
  }
};

// Asks the browser to keep this site's data. Some browsers decide silently, Firefox shows a prompt.
export function askToPersist(nav = navigator) {
  return nav.storage?.persist ? answer(() => nav.storage.persist()) : Promise.resolve('unsupported');
}

// Reports the current answer without asking again.
export function persistenceStatus(nav = navigator) {
  return nav.storage?.persisted ? answer(() => nav.storage.persisted()) : Promise.resolve('unsupported');
}
