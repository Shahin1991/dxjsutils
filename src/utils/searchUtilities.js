import { IS_ELECTRON, UTILITIES } from '../config/utilities';

// Edit distance with adjacent swaps counted as one edit (so "calcualtor" is 1 away from "calculator").
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

// Typo tolerance: a word of 4+ letters matches a name or keyword word that is one edit away
// (two edits for 8+ letters). Only used when the exact search finds nothing.
function closeTo(word, text) {
  if (word.length < 4) return false;
  const limit = word.length >= 8 ? 2 : 1;
  return text.split(/[^a-z0-9]+/).some((t) => t.length >= 3 && Math.abs(t.length - word.length) <= limit && editDistance(word, t) <= limit);
}

// Returns utilities whose name/description/category/keywords match every word in the query.
// Name matches come first, then description and keyword matches, then tools that only share the category.
export function searchUtilities(query, { isElectron = IS_ELECTRON, list = UTILITIES } = {}) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const available = list.filter((u) => isElectron || !u.electronOnly);
  if (words.length === 0) return available;
  const exact = available
    .map((u) => {
      const name = u.name.toLowerCase();
      const own = `${name} ${u.description} ${(u.keywords || []).join(' ')}`.toLowerCase();
      const all = `${own} ${u.category}`.toLowerCase();
      const score = [name, own, all].findIndex((text) => words.every((w) => text.includes(w)));
      return score >= 0 ? { u, score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    .map((x) => x.u);
  if (exact.length > 0) return exact;
  return available.filter((u) => {
    const text = `${u.name} ${(u.keywords || []).join(' ')}`.toLowerCase();
    return words.every((w) => text.includes(w) || closeTo(w, text));
  });
}
