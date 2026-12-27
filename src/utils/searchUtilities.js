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

const wordsOf = (text) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// Words that carry no meaning in "kg to lbs" or "how do I merge a pdf".
const FILLER = new Set(['a', 'am', 'an', 'and', 'do', 'for', 'from', 'how', 'i', 'in', 'into', 'is', 'my', 'of', 'on', 'the', 'this', 'to', 'with']);

function queryWords(query) {
  const words = wordsOf(query);
  const meaningful = words.filter((w) => !FILLER.has(w));
  return meaningful.length > 0 ? meaningful : words;
}

const singularOf = (word) => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word);
const samePhrase = (a, b) => a.map(singularOf).join(' ') === b.map(singularOf).join(' ');

// Where a word counts most: the name, then keywords, then the description, then the category.
const fieldsOf = (u) => [u.name, (u.keywords || []).join(' '), u.description, u.category].map(wordsOf);

// Lower is better, null is no match. A whole word beats the start of one within the same field.
// Matching only from the start of words keeps "age" from finding "page" and "image".
function scoreWord(word, fields) {
  const singular = singularOf(word);
  for (let i = 0; i < fields.length; i += 1) {
    if (fields[i].some((t) => t === word || t === singular)) return i * 2;
    if (fields[i].some((t) => t.startsWith(singular))) return i * 2 + 1;
  }
  return null;
}

// Returns the utilities that match every meaningful word in the query, best match first.
export function searchUtilities(query, { isElectron = IS_ELECTRON, list = UTILITIES } = {}) {
  const raw = query.trim().toLowerCase();
  const available = list.filter((u) => isElectron || !u.electronOnly);
  if (!raw) return available;
  const words = queryWords(raw);

  if (words.length > 0) {
    const ranked = available
      .map((u) => {
        const fields = fieldsOf(u);
        const scores = words.map((w) => scoreWord(w, fields));
        if (scores.includes(null)) return null;
        // "photo" should put a tool with exactly that keyword ahead of one with "photo to text".
        const exact = (u.keywords || []).some((k) => samePhrase(queryWords(k), words));
        return { u, score: scores.reduce((a, b) => a + b, 0) - (exact ? 1 : 0) };
      })
      .filter(Boolean)
      .sort((a, b) => a.score - b.score)
      .map((x) => x.u);
    if (ranked.length > 0) return ranked;
  }

  // Nothing starts with these words: try them anywhere in the text, then allow small typos.
  const parts = words.length > 0 ? words : raw.split(/\s+/);
  const inside = available.filter((u) => {
    const text = `${u.name} ${u.description} ${(u.keywords || []).join(' ')}`.toLowerCase();
    return parts.every((w) => text.includes(w));
  });
  if (inside.length > 0) return inside;
  return available.filter((u) => {
    const text = `${u.name} ${(u.keywords || []).join(' ')}`.toLowerCase();
    return parts.every((w) => text.includes(w) || closeTo(w, text));
  });
}
