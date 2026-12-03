import { isDate, shiftDays, daysFrom } from '../../dueDates/utils/schedule';

export const VERSION = 1;
export const MAX_DECKS = 200;
export const MAX_CARDS = 20000;
export const MAX_TEXT = 2000;
export const MIN_EASE = 1.3;
export const START_EASE = 2.5;

const newId = (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const ID = /^(fc|fd)-[a-z0-9-]{4,40}$/;

export const emptyState = () => ({ version: VERSION, decks: [] });

// The reasons a stored value is not usable; null when it is fine.
export function validateState(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'Not a flashcards record.';
  if (s.version !== VERSION) return 'Unknown version.';
  if (!Array.isArray(s.decks) || s.decks.length > MAX_DECKS) return 'Decks are missing or too many.';
  let total = 0;
  for (const d of s.decks) {
    if (!d || typeof d.name !== 'string' || !ID.test(d.id || '') || !Array.isArray(d.cards)) return 'A deck is damaged.';
    total += d.cards.length;
    if (total > MAX_CARDS) return 'Too many cards.';
    for (const c of d.cards) {
      if (!c || !ID.test(c.id || '') || typeof c.front !== 'string' || typeof c.back !== 'string') return 'A card is damaged.';
      if (c.front.length > MAX_TEXT || c.back.length > MAX_TEXT) return 'A card is too long.';
      if (!isDate(c.due) || !(c.ease >= MIN_EASE && c.ease <= 10) || !Number.isInteger(c.interval) || c.interval < 0 || !Number.isInteger(c.reps) || c.reps < 0 || !Number.isInteger(c.lapses) || c.lapses < 0) {
        return 'A card has a bad schedule.';
      }
    }
  }
  return null;
}

export const newDeck = (name) => ({ id: newId('fd'), name: name.trim() || 'Untitled deck', cards: [] });

export function newCard(front, back, today) {
  return { id: newId('fc'), front: front.trim(), back: back.trim(), ease: START_EASE, interval: 0, reps: 0, lapses: 0, due: today };
}

// Bulk text: one card per line, "front | back" (or a tab between them). Returns cards and skipped lines.
export function parseBulk(text, today) {
  const cards = [];
  const skipped = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const at = line.includes('\t') ? line.indexOf('\t') : line.indexOf('|');
    const front = at < 0 ? '' : line.slice(0, at).trim();
    const back = at < 0 ? '' : line.slice(at + 1).trim();
    if (!front || !back || front.length > MAX_TEXT || back.length > MAX_TEXT) skipped.push(line);
    else cards.push(newCard(front, back, today));
  }
  return { cards, skipped };
}

// SM-2 (Wozniak, SuperMemo): quality 0-5. The four buttons map to 1, 3, 4 and 5.
export const GRADES = [
  { id: 'again', label: 'Again', q: 1 },
  { id: 'hard', label: 'Hard', q: 3 },
  { id: 'good', label: 'Good', q: 4 },
  { id: 'easy', label: 'Easy', q: 5 },
];

export function grade(card, q, today) {
  if (q < 3) {
    // A failed answer restarts the repetitions and leaves the ease alone; it comes back today.
    return { ...card, reps: 0, interval: 1, lapses: card.lapses + 1, due: today };
  }
  const interval = card.reps === 0 ? 1 : card.reps === 1 ? 6 : Math.round(card.interval * card.ease);
  const ease = Math.max(MIN_EASE, card.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  return { ...card, reps: card.reps + 1, interval, ease: parseFloat(ease.toFixed(4)), due: shiftDays(today, interval) };
}

export const previewDays = (card, q, today) => (q < 3 ? 0 : daysFrom(today, grade(card, q, today).due));

export const dueCards = (deck, today) => deck.cards.filter((c) => c.due <= today);

export function deckStats(deck, today) {
  const due = dueCards(deck, today).length;
  const fresh = deck.cards.filter((c) => c.reps === 0 && c.lapses === 0).length;
  const learned = deck.cards.filter((c) => c.interval >= 21).length;
  return { total: deck.cards.length, due, fresh, learned };
}

export const dayWords = (n) => (n <= 0 ? 'later today' : n === 1 ? '1 day' : n < 60 ? `${n} days` : `${Math.round(n / 30)} months`);

const mapDeck = (state, id, fn) => ({ ...state, decks: state.decks.map((d) => (d.id === id ? fn(d) : d)) });
export const addDeck = (state, deck) => ({ ...state, decks: [...state.decks, deck] });
export const removeDeck = (state, id) => ({ ...state, decks: state.decks.filter((d) => d.id !== id) });
export const renameDeck = (state, id, name) => mapDeck(state, id, (d) => ({ ...d, name: name.trim() || d.name }));
export const addCards = (state, id, cards) => mapDeck(state, id, (d) => ({ ...d, cards: [...d.cards, ...cards].slice(0, MAX_CARDS) }));
export const updateCard = (state, id, card) => mapDeck(state, id, (d) => ({ ...d, cards: d.cards.map((c) => (c.id === card.id ? card : c)) }));
export const removeCard = (state, id, cardId) => mapDeck(state, id, (d) => ({ ...d, cards: d.cards.filter((c) => c.id !== cardId) }));
export const resetProgress = (state, id, today) => mapDeck(state, id, (d) => ({ ...d, cards: d.cards.map((c) => newCard(c.front, c.back, today)).map((n, i) => ({ ...n, id: d.cards[i].id })) }));
