import { emptyState, validateState, newDeck, newCard, parseBulk, grade, previewDays, dueCards, deckStats, addDeck, addCards, removeCard, resetProgress, dayWords } from '../utilities/flashcards/utils/cards';
import { loadState, saveState, STORAGE_KEY, RECOVERY_KEY } from '../utilities/flashcards/utils/store';
import { entryProblem } from '../utilities/backupRestore/utils/backup';

const T = '2026-12-04';

test('SM-2: intervals go 1, 6, then multiply by the ease factor', () => {
  let c = newCard('q', 'a', T);
  c = grade(c, 4, T);
  expect([c.interval, c.due, c.reps]).toEqual([1, '2026-12-05', 1]);
  c = grade(c, 4, '2026-12-05');
  expect([c.interval, c.due]).toEqual([6, '2026-12-11']);
  c = grade(c, 4, '2026-12-11');
  expect(c.interval).toBe(15); // round(6 * 2.5)
  expect(c.ease).toBe(2.5); // quality 4 leaves the ease unchanged
});

test('SM-2: easy raises the ease, hard lowers it, and it never drops below 1.3', () => {
  const c = newCard('q', 'a', T);
  expect(grade(c, 5, T).ease).toBe(2.6);
  expect(grade(c, 3, T).ease).toBe(2.36);
  let low = c;
  for (let i = 0; i < 30; i++) low = grade(low, 3, T);
  expect(low.ease).toBe(1.3);
});

test('SM-2: a failed answer restarts the repetitions, keeps the ease and stays due today', () => {
  let c = grade(grade(newCard('q', 'a', T), 5, T), 5, T);
  const failed = grade(c, 1, T);
  expect(failed).toMatchObject({ reps: 0, interval: 1, due: T, lapses: 1, ease: c.ease });
  expect(grade(failed, 4, T).interval).toBe(1);
});

test('button previews match what grading does', () => {
  const c = newCard('q', 'a', T);
  expect([1, 3, 4, 5].map((q) => previewDays(c, q, T))).toEqual([0, 1, 1, 1]);
  expect(dayWords(0)).toBe('later today');
  expect(dayWords(1)).toBe('1 day');
  expect(dayWords(6)).toBe('6 days');
  expect(dayWords(90)).toBe('3 months');
});

test('bulk text: pipe or tab separated, blanks ignored, bad lines reported', () => {
  const { cards, skipped } = parseBulk('capital of France | Paris\n\n7 × 8\t56\nno separator\n| missing front\nmissing back |\nx | a | b', T);
  expect(cards.map((c) => [c.front, c.back])).toEqual([['capital of France', 'Paris'], ['7 × 8', '56'], ['x', 'a | b']]);
  expect(skipped).toEqual(['no separator', '| missing front', 'missing back |']);
});

test('decks: due cards, stats, edit helpers, reset keeps ids', () => {
  const d = newDeck('  Maths ');
  expect(d.name).toBe('Maths');
  let s = addDeck(emptyState(), d);
  const { cards } = parseBulk('a | 1\nb | 2\nc | 3', T);
  s = addCards(s, d.id, cards);
  s.decks[0].cards[0] = grade(s.decks[0].cards[0], 4, T);
  expect(dueCards(s.decks[0], T)).toHaveLength(2);
  expect(deckStats(s.decks[0], T)).toMatchObject({ total: 3, due: 2, fresh: 2 });
  expect(dueCards(s.decks[0], '2026-12-05')).toHaveLength(3);
  const ids = s.decks[0].cards.map((c) => c.id);
  const reset = resetProgress(s, d.id, T);
  expect(reset.decks[0].cards.map((c) => c.id)).toEqual(ids);
  expect(reset.decks[0].cards.every((c) => c.reps === 0 && c.due === T)).toBe(true);
  expect(removeCard(s, d.id, ids[0]).decks[0].cards).toHaveLength(2);
  expect(validateState(s)).toBeNull();
});

test('validation rejects damaged data', () => {
  const d = newDeck('x');
  const ok = addCards(addDeck(emptyState(), d), d.id, [newCard('q', 'a', T)]);
  expect(validateState(ok)).toBeNull();
  expect(validateState(null)).toBeTruthy();
  expect(validateState({ ...ok, version: 9 })).toBeTruthy();
  expect(validateState({ ...ok, decks: 'no' })).toBeTruthy();
  const bad = JSON.parse(JSON.stringify(ok));
  bad.decks[0].cards[0].due = 'tomorrow';
  expect(validateState(bad)).toMatch(/schedule/);
  bad.decks[0].cards[0].due = T;
  bad.decks[0].cards[0].ease = 0.2;
  expect(validateState(bad)).toMatch(/schedule/);
  bad.decks[0].cards[0].ease = 2.5;
  bad.decks[0].cards[0].front = 'x'.repeat(2001);
  expect(validateState(bad)).toMatch(/too long/);
});

function fakeLocalStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) },
  });
  return m;
}

test('store: round-trips, and sets unreadable data aside instead of overwriting it', () => {
  fakeLocalStorage();
  const d = newDeck('Spanish');
  const s = addCards(addDeck(emptyState(), d), d.id, [newCard('hola', 'hello', T)]);
  expect(saveState(s)).toBe(true);
  expect(loadState().state).toEqual(s);

  const m = fakeLocalStorage({ [STORAGE_KEY]: '{not json' });
  const r = loadState();
  expect(r.state).toEqual(emptyState());
  expect(r.recoverable).toBe(true);
  expect(m.get(RECOVERY_KEY)).toBe('{not json');
  expect(m.get(STORAGE_KEY)).toBe('{not json'); // untouched until the next save
});

test('backup restores flashcards only when valid', () => {
  expect(entryProblem('flashcards', JSON.stringify(emptyState()))).toBeNull();
  expect(entryProblem('flashcards', '{"version":1,"decks":"x"}')).toBeTruthy();
  expect(entryProblem('flashcards', 'nope')).toBeTruthy();
});
