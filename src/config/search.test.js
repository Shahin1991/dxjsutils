import { searchUtilities } from '../utils/searchUtilities';
import { UTILITIES } from './utilities';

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
