import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Welcome } from '../components/Welcome';
import { searchUtilities } from '../utils/searchUtilities';
import { CATEGORIES, UTILITIES } from './utilities';

const names = (query, list) => searchUtilities(query, { isElectron: true, list }).map((u) => u.id);

describe('searching the tools', () => {
  const list = [
    { id: 'a', name: 'Alpha', description: 'First tool.', category: 'X', keywords: ['severance pay'] },
    { id: 'b', name: 'Severance Notes', description: 'Second tool.', category: 'X' },
    { id: 'c', name: 'Gamma', description: 'Third tool.', category: 'X' },
  ];

  test('finds a tool by a keyword that is not in its name or description', () => {
    expect(names('severance', list)).toEqual(['b', 'a']); // a name match comes first
    expect(names('severance pay', list)).toEqual(['a']);
  });

  test('a match on the category alone comes last', () => {
    const cats = [
      { id: 'sheet', name: 'Alpha', description: 'Rows.', category: 'Documents & PDF' },
      { id: 'desc', name: 'Beta', description: 'Reads a pdf.', category: 'X' },
      { id: 'name', name: 'PDF Tools', description: 'Merge.', category: 'Documents & PDF' },
    ];
    expect(names('pdf', cats)).toEqual(['name', 'desc', 'sheet']);
  });

  test('tools without keywords still search as before', () => {
    expect(names('third', list)).toEqual(['c']);
    expect(names('', list)).toEqual(['a', 'b', 'c']);
  });
});

describe('everyday words people type', () => {
  test.each([
    ['end of service', 'uae-gratuity'],
    ['phishing', 'scam-check'],
    ['visa', 'due-dates'],
    ['mortgage', 'finance-calculator'],
    ['subscription', 'due-dates'],
    ['black out', 'pdf-redact'],
    ['signature', 'pdf-sign'],
    ['vat', 'percentage-calculator'],
  ])('"%s" finds %s', (query, id) => {
    expect(searchUtilities(query, { isElectron: true, list: UTILITIES }).map((u) => u.id)).toContain(id);
  });
});

describe('the best match comes first', () => {
  test.each([
    ['json', /^json-/],
    ['notes', /^markdown-editor$/],
    ['age', /^date-diff-calculator$/],
    ['how old am i', /^date-diff-calculator$/],
    ['kg to lbs', /^unit-converter$/],
    ['how do I merge a pdf', /^pdf-tools$/],
    ['photos', /^(image-tools|image-metadata)$/],
    ['password', /^password-generator$/],
    ['timer', /^stopwatch$/],
    ['is this text message link safe', /^scam-check$/],
    ['tidy json', /^json-viewer$/],
    ['pdf', /^pdf-/],
  ])('"%s"', (query, id) => {
    expect(names(query, UTILITIES)[0]).toMatch(id);
  });

  test('a word inside another word does not count when there are real matches', () => {
    expect(names('age', UTILITIES)).not.toContain('image-tools');
    expect(names('yload', [{ id: 'p', name: 'Payload', description: '', category: 'X' }])).toEqual(['p']);
  });
});

describe('typo tolerance', () => {
  const list = [
    { id: 'calc', name: 'Calculator', description: 'Maths.', category: 'X' },
    { id: 'conv', name: 'Currency Converter', description: 'Money.', category: 'X' },
  ];
  test('finds a tool despite a small typo', () => {
    expect(names('calcualtor', list)).toEqual(['calc']);
    expect(names('curency', list)).toEqual(['conv']);
  });
  test('exact matches win and short or unrelated words stay unmatched', () => {
    expect(names('calc', list)).toEqual(['calc']);
    expect(names('zzzz', list)).toEqual([]);
    expect(names('cal', list)).toEqual(['calc']);
  });
});

describe('categories', () => {
  test('every tool is in a known category', () => {
    expect(UTILITIES.filter((u) => !CATEGORIES.includes(u.category)).map((u) => u.id)).toEqual([]);
  });
  // A group that outgrows this is a sign it needs splitting.
  test.each(CATEGORIES)('%s has 2 to 12 tools', (c) => {
    const n = UTILITIES.filter((u) => u.category === c).length;
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(12);
  });
});

test('Home lists search results best first, and Enter opens the top one', () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const onSelect = jest.fn();
  const el = document.createElement('div');
  document.body.appendChild(el);
  act(() => createRoot(el).render(React.createElement(Welcome, { onSelect, onHow: jest.fn(), onPasteButton: jest.fn(), onFiles: jest.fn() })));
  const input = el.querySelector('.welcome-search');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'json');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(el.querySelectorAll('.welcome-group')).toHaveLength(1);
  const top = searchUtilities('json')[0];
  expect(el.querySelector('.card-name').textContent).toBe(top.name);
  act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  expect(onSelect).toHaveBeenCalledWith(top.id);
});
