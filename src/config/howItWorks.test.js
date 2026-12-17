import { UTILITIES } from './utilities';
import { HOW, HOW_GENERAL } from './howItWorks';

test('every utility explains how it works and where its data goes', () => {
  UTILITIES.forEach((u) => {
    expect([u.id, HOW[u.id]?.steps.length > 0, Boolean(HOW[u.id]?.data)]).toEqual([u.id, true, true]);
  });
});

test('there are no explanations for unknown utilities', () => {
  const ids = new Set(UTILITIES.map((u) => u.id));
  Object.keys(HOW).forEach((id) => expect(ids.has(id)).toBe(true));
});

test('every desktop-only tool that uses the network is named in the exceptions', () => {
  const text = HOW_GENERAL.exceptions.join(' ');
  UTILITIES.filter((u) => u.electronOnly).forEach((u) => expect(text).toContain(u.name));
});
