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
