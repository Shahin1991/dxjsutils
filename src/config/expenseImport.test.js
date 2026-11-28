import {
  csvRows, findHeaderRow, statementTable, guessMapping, guessSpendingSign, guessDateOrder, readStatement, parseAmount, toMinor,
  merchantKey, guessCategory, learnedCategories, markDuplicates, importRows, matchProfile, mappingToNames, mappingFromNames, detectStatementDelimiter,
} from '../utilities/expenseManager/utils/bankImport';
import {
  emptyState, saveEntry, validateState, setBudgets, budgetProgress, budgetsFor, spendingChartCsv, entriesToCsv, entriesToSheetRows, ME,
} from '../utilities/expenseManager/utils/ledger';

// A bank account export: details above the table, day-first dates, one signed amount, a running balance.
const BANK = `Account statement
Account number,0123456789
Statement period,01/11/2026 - 30/11/2026

Transaction Date,Value Date,Description,Amount,Balance
03/11/2026,03/11/2026,POS PURCHASE CARREFOUR MOE 4521,-245.50,10254.50
05/11/2026,05/11/2026,SALARY NOVEMBER,15000.00,25254.50
13/11/2026,14/11/2026,"TALABAT, DUBAI",-62.00,25192.50
13/11/2026,14/11/2026,"TALABAT, DUBAI",-62.00,25130.50
20/11/2026,20/11/2026,DEWA BILL 2211,"-1,020.75",24109.75
,,Closing balance,,24109.75`;

// A card statement: semicolons, month-first dates, purchases as plus amounts, refunds as minus.
const CARD = `Posting Date;Merchant Name;Billing Amount;Currency
11/03/2026;NETFLIX.COM;45.00;AED
11/15/2026;AMAZON.AE;(120.00);AED
11/28/2026;HILTON LONDON;310.20;GBP
11/29/2026;STARBUCKS;19.00;AED`;

// Separate money-out and money-in columns, dates as text months.
const SPLIT = `Date,Details,Money out,Money in
5 Nov 2026,Uber trip,32.00,
6 Nov 2026,Refund,,40.00
7 Nov 2026,Gift shop,85.00,`;

const table = (text) => {
  const aoa = csvRows(text);
  return statementTable(aoa, findHeaderRow(aoa));
};

test('the headings row is found below the account details', () => {
  const aoa = csvRows(BANK);
  expect(findHeaderRow(aoa)).toBe(3); // blank lines are dropped by the CSV reader
  const t = statementTable(aoa, 3);
  expect(t.headers).toEqual(['Transaction Date', 'Value Date', 'Description', 'Amount', 'Balance']);
  expect(t.first).toBe(5);
  expect(findHeaderRow([['03/11/2026', 'Coffee', '-12']])).toBe(-1);
  expect(statementTable([['03/11/2026', 'Coffee', '-12']], -1).headers).toEqual(['Column 1', 'Column 2', 'Column 3']);
});

test('the delimiter is the one used most, even when the first line has none', () => {
  expect(detectStatementDelimiter('Statement\nA;B;C\n1;2;3')).toBe(';');
  expect(detectStatementDelimiter(BANK)).toBe(',');
});

test('columns are guessed from headings, and the balance column is not the amount', () => {
  const t = table(BANK);
  expect(guessMapping(t)).toEqual({ date: 0, description: 2, amount: 3, debit: -1, credit: -1, currency: -1 });
  expect(guessMapping(table(CARD))).toEqual({ date: 0, description: 1, amount: 2, debit: -1, credit: -1, currency: 3 });
  expect(guessMapping(table(SPLIT))).toEqual({ date: 0, description: 1, amount: -1, debit: 2, credit: 3, currency: -1 });
});

test('without headings, columns are guessed from their values', () => {
  const aoa = [['03/11/2026', 'Coffee shop', '-12.00', '988.00'], ['04/11/2026', 'Fuel station', '-80.00', '908.00']];
  const t = statementTable(aoa, findHeaderRow(aoa));
  const map = guessMapping(t);
  expect(map.date).toBe(0);
  expect(map.description).toBe(1);
  expect(map.amount).toBe(3); // the last number column: without headings a balance can't be told apart
});

test('amounts as banks write them', () => {
  expect(parseAmount('1,234.50')).toBe(1234.5);
  expect(parseAmount('(45.00)')).toBe(-45);
  expect(parseAmount('45.00 DR')).toBe(-45);
  expect(parseAmount('45.00 CR')).toBe(45);
  expect(parseAmount('-AED 12.5')).toBe(-12.5);
  expect(parseAmount('KWD 3.250')).toBe(3.25);
  expect(parseAmount('−12.00')).toBe(-12);
  expect(parseAmount(-7)).toBe(-7);
  expect(parseAmount('')).toBeNull();
  expect(parseAmount('n/a')).toBeNull();
  expect(toMinor(-1020.75, 'AED')).toBe(102075);
  expect(toMinor(3.25, 'KWD')).toBe(3250);
  expect(toMinor(0.1 + 0.2, 'AED')).toBe(30);
});

test('a bank statement: spending kept, salary left out, the footer reported', () => {
  const t = table(BANK);
  const map = guessMapping(t);
  expect(guessSpendingSign(t, map)).toBe('negative');
  expect(guessDateOrder(t, map)).toBe('dmy');
  const res = readStatement(t, map, { dateOrder: 'dmy', spending: 'negative', currency: 'AED' });
  expect(res.rows).toEqual([
    { line: 5, date: '2026-11-03', description: 'POS PURCHASE CARREFOUR MOE 4521', amount: 24550, currency: 'AED' },
    { line: 7, date: '2026-11-13', description: 'TALABAT, DUBAI', amount: 6200, currency: 'AED' },
    { line: 8, date: '2026-11-13', description: 'TALABAT, DUBAI', amount: 6200, currency: 'AED' },
    { line: 9, date: '2026-11-20', description: 'DEWA BILL 2211', amount: 102075, currency: 'AED' },
  ]);
  expect(res.incoming).toBe(1);
  expect(res.problems).toEqual([{ line: 10, why: 'no date', text: 'Closing balance · 24109.75' }]);
});

test('a card statement: month-first dates, plus amounts are spending, a currency per row', () => {
  const t = table(CARD);
  const map = guessMapping(t);
  expect(guessSpendingSign(t, map)).toBe('positive');
  expect(guessDateOrder(t, map)).toBe('mdy');
  const res = readStatement(t, map, { dateOrder: 'mdy', spending: 'positive', currency: 'AED' });
  expect(res.rows.map((r) => [r.date, r.amount, r.currency])).toEqual([['2026-11-03', 4500, 'AED'], ['2026-11-28', 31020, 'GBP'], ['2026-11-29', 1900, 'AED']]);
  expect(res.incoming).toBe(1); // the Amazon refund
});

test('separate money-out and money-in columns', () => {
  const t = table(SPLIT);
  const res = readStatement(t, guessMapping(t), { currency: 'AED' });
  expect(res.rows.map((r) => [r.date, r.description, r.amount])).toEqual([['2026-11-05', 'Uber trip', 3200], ['2026-11-07', 'Gift shop', 8500]]);
  expect(res.incoming).toBe(1);
});

test('spreadsheet cells: real dates and numbers', () => {
  const t = statementTable([['Date', 'Description', 'Amount'], [new Date(2026, 10, 4, 0, 0), 'Lulu', -99.5], [new Date(2026, 10, 5), 'Unknown', 'abc']], 0);
  const res = readStatement(t, guessMapping(t), { currency: 'AED' });
  expect(res.rows).toEqual([{ line: 2, date: '2026-11-04', description: 'Lulu', amount: 9950, currency: 'AED' }]);
  expect(res.problems[0]).toMatchObject({ line: 3, why: '“abc” is not an amount' });
});

test('missing columns and unsupported currencies are explained', () => {
  const t = table(CARD);
  expect(readStatement(t, { date: -1, description: 1, amount: 2, debit: -1, credit: -1, currency: -1 }, { currency: 'AED' }).error).toMatch(/date/);
  expect(readStatement(t, { date: 0, description: 1, amount: -1, debit: -1, credit: -1, currency: -1 }, { currency: 'AED' }).error).toMatch(/amount/);
  const odd = statementTable([['Date', 'Amount', 'Currency'], ['2026-11-01', '-5', 'XYZ']], 0);
  expect(readStatement(odd, guessMapping(odd), { currency: 'AED' }).problems[0].why).toMatch(/XYZ is not a currency/);
});

test('categories: your own past choices first, then well-known merchants', () => {
  expect(merchantKey('POS PURCHASE CARREFOUR MOE 4521')).toBe('carrefour moe');
  expect(merchantKey('Apple Pay - Card 1234 Tim Hortons JLT')).toBe('tim hortons jlt');
  expect(guessCategory('POS PURCHASE CARREFOUR MOE 4521')).toBe('Groceries');
  expect(guessCategory('UBER EATS DUBAI')).toBe('Food & dining');
  expect(guessCategory('UBER *TRIP')).toBe('Transport');
  expect(guessCategory('DEWA BILL 2211')).toBe('Utilities');
  expect(guessCategory('Current account fee')).toBe('Other'); // "rent" inside "current" is not rent
  expect(guessCategory('Something new')).toBe('Other');
  const learned = learnedCategories([
    { kind: 'expense', date: '2026-01-01', createdAt: 1, description: 'Carrefour MOE', category: 'Shopping' },
    { kind: 'expense', date: '2026-02-01', createdAt: 2, description: 'Some cafe', category: 'Other' },
  ]);
  expect(guessCategory('POS PURCHASE CARREFOUR MOE 4521', learned)).toBe('Shopping');
  expect(guessCategory('Some cafe', learned)).toBe('Food & dining'); // "Other" teaches nothing
});

test('duplicates: each entry already recorded cancels one statement row, even after renaming', () => {
  const t = table(BANK);
  const { rows } = readStatement(t, guessMapping(t), { currency: 'AED' });
  const first = importRows(emptyState(), [{ ...rows[1], category: 'Food & dining' }]);
  expect(first.count).toBe(1);
  const renamed = { ...first.state, entries: first.state.entries.map((e) => ({ ...e, description: 'Dinner with Sam' })) };
  const marked = markDuplicates(rows, renamed.entries);
  expect(marked.map((r) => r.duplicate)).toEqual([false, true, false, false]); // the second identical Talabat order is new
});

test('imported rows become your own expenses and pass validation', () => {
  const rows = [{ date: '2026-11-03', description: 'Lulu', amount: 9950, currency: 'AED', category: 'Groceries' }, { date: '2026-11-04', description: 'X', amount: 100, currency: 'USD', category: 'Nonsense' }];
  const res = importRows(emptyState(), rows, 1000);
  expect(res.count).toBe(2);
  const [a, b] = res.state.entries;
  expect(a).toMatchObject({ kind: 'expense', paidBy: ME, shares: { [ME]: 9950 }, category: 'Groceries', createdAt: 1000, ref: '2026-11-03|AED|9950|lulu' });
  expect(b.category).toBe('Other');
  expect(validateState(res.state)).toBeNull();
  expect(importRows(emptyState(), [{ ...rows[0], amount: 0 }]).error).toMatch(/bad amount/);
});

test('bank settings are saved by heading and found again when the headings match', () => {
  const t = table(CARD);
  const names = mappingToNames(guessMapping(t), t.headers);
  expect(names).toEqual({ date: 'Posting Date', description: 'Merchant Name', amount: 'Billing Amount', debit: null, credit: null, currency: 'Currency' });
  const moved = ['Currency', 'Posting Date', 'Extra', 'Merchant Name', 'Billing Amount'];
  expect(mappingFromNames(names, moved)).toEqual({ date: 1, description: 3, amount: 4, debit: -1, credit: -1, currency: 0 });
  const profiles = { 'My card': { columns: names, dateOrder: 'mdy' }, 'Short': { columns: { date: 'Posting Date', amount: 'Billing Amount' } }, 'Other bank': { columns: { date: 'Txn Date', amount: 'Amt' } } };
  expect(matchProfile(profiles, moved).name).toBe('My card');
  expect(matchProfile(profiles, ['Txn Date', 'Amt']).name).toBe('Other bank');
  expect(matchProfile(profiles, ['Something'])).toBeNull();
  expect(matchProfile(null, ['Something'])).toBeNull();
});

/* ---------- Budgets, exports, charts ---------- */

const expense = (id, date, category, amount, currency = 'AED') => ({
  id, createdAt: 1, kind: 'expense', amount, currency, date, description: id, notes: '', category, paidBy: ME, shares: { [ME]: amount }, split: { mode: 'equal', participants: [ME], values: {} },
});

test('budgets: set per currency, cleared when empty, checked on load', () => {
  let s = setBudgets(emptyState(), 'AED', { Groceries: 150000, Transport: 0, Bogus: 5 });
  expect(s.budgets).toEqual({ AED: { Groceries: 150000 } });
  expect(budgetsFor(s, 'AED')).toEqual({ Groceries: 150000 });
  expect(budgetsFor(s, 'USD')).toEqual({});
  expect(validateState(s)).toBeNull();
  s = setBudgets(s, 'AED', {});
  expect(s.budgets).toBeUndefined();
  expect(validateState({ ...emptyState(), budgets: { AED: { Groceries: -1 } } })).toMatch(/budgets/);
  expect(validateState({ ...emptyState(), budgets: { XYZ: {} } })).toMatch(/budgets/);
  expect(validateState({ ...emptyState(), budgets: [] })).toMatch(/budgets/);
});

test('budget progress counts your share in the month, in category order', () => {
  let s = setBudgets(emptyState(), 'AED', { Transport: 10000, Groceries: 50000 });
  s = saveEntry(s, expense('x-1', '2026-11-03', 'Groceries', 60000));
  s = saveEntry(s, expense('x-2', '2026-10-30', 'Groceries', 1000));
  s = saveEntry(s, expense('x-3', '2026-11-04', 'Transport', 2500));
  s = saveEntry(s, expense('x-4', '2026-11-04', 'Transport', 9000, 'USD'));
  expect(budgetProgress(s, 'AED', '2026-11')).toEqual([
    { category: 'Groceries', spent: 60000, budget: 50000, left: -10000 },
    { category: 'Transport', spent: 2500, budget: 10000, left: 7500 },
  ]);
});

test('spending chart data: one column per category, the smallest added together', () => {
  let s = emptyState();
  ['Groceries', 'Transport', 'Health', 'Gifts'].forEach((c, i) => {
    s = saveEntry(s, expense(`x-${i}`, '2026-11-02', c, (4 - i) * 1000));
  });
  s = saveEntry(s, expense('x-9', '2026-10-02', 'Groceries', 550));
  expect(spendingChartCsv(s.entries, 'AED', ['2026-10', '2026-11'])).toBe('Month,Groceries,Transport,Health,Gifts\n2026-10,5.50,0.00,0.00,0.00\n2026-11,40.00,30.00,20.00,10.00');
  expect(spendingChartCsv(s.entries, 'AED', ['2026-11'], 3)).toBe('Month,Groceries,Transport,Everything else\n2026-11,40.00,30.00,30.00');
});

test('the spreadsheet export has real numbers and leaves formula-like text alone', () => {
  const s = saveEntry(emptyState(), { ...expense('x-1', '2026-11-03', 'Groceries', 12345), description: '=SUM(A1)' });
  const rows = entriesToSheetRows(s);
  expect(rows[0][6]).toBe('Amount');
  expect(rows[1].slice(0, 3)).toEqual(['2026-11-03', 'Expense', '=SUM(A1)']);
  expect(rows[1][6]).toBe(123.45);
  expect(rows[1][8]).toBe(123.45);
  expect(entriesToCsv(s).split('\n')[1]).toMatch(/^2026-11-03,Expense,'=SUM\(A1\),Groceries,,AED,123.45,/);
});
