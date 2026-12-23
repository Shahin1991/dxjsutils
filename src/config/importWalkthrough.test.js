import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { StatementImport } from '../utilities/expenseManager/StatementImport';
import {
  csvRows, findHeaderRow, guessCategory, guessDateOrder, guessMapping, guessSpendingSign, importRows, markDuplicates, readRow, readStatement, statementTable,
} from '../utilities/expenseManager/utils/bankImport';
import { followable, statementSteps } from '../utilities/expenseManager/utils/importWalkthrough';
import { emptyState } from '../utilities/expenseManager/utils/ledger';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const BANK = `Account statement
Account number,0123456789

Transaction Date,Description,Amount,Balance
03/11/2026,POS PURCHASE CARREFOUR MOE 4521,-245.50,10254.50
05/11/2026,SALARY NOVEMBER,15000.00,25254.50
06/11/2026,CARD CHECK,0.00,25254.50
13/11/2026,ZZYX TRADING,-62.00,25192.50
,Closing balance,,25192.50`;

const read = (text, { entries = [], learned = {}, ...over } = {}) => {
  const aoa = csvRows(text);
  const headerRow = findHeaderRow(aoa);
  const table = statementTable(aoa, headerRow);
  const map = guessMapping(table);
  const opts = { dateOrder: guessDateOrder(table, map), spending: guessSpendingSign(table, map), currency: 'AED', ...over };
  const parsed = readStatement(table, map, opts);
  const rows = markDuplicates(parsed.rows, entries).map((r) => ({ ...r, category: guessCategory(r.description, learned) }));
  return { table, headerRow, map, opts, parsed, rows, learned };
};
const text = (steps) => steps.map((s) => [s.title, s.text, s.value, ...(s.rows || []).flat()].join(' ')).join('\n');
const find = (steps, title) => steps.find((s) => s.title === title);

test('an expense is followed to the same date, amount and category the import uses', () => {
  const s = read(BANK);
  const [row] = s.rows;
  const steps = statementSteps({ ...s, line: row.line });
  expect(find(steps, 'Find the table').text).toContain('row 3, not counting blank lines. The 2 rows above are ignored');
  expect(find(steps, 'Read the date').rows[1][1]).toBe('3 November 2026');
  expect(find(steps, 'Did money go out or come in?').rows).toEqual([['In the file', '-245.50'], ['Read as', '-245.5'], ['Means', 'Money you spent']]);
  expect(find(steps, 'Store it without rounding errors').value).toMatch(/245\.50 → 24550$/);
  expect(find(steps, 'Pick a category').rows[2][1]).toBe(row.category);
  expect(find(steps, 'Pick a category').text).toContain('“carrefour”');
  expect(find(steps, 'Is it already in your records?').text).toContain('This one is new. It is ticked');
});

test('other rows stop where they stop, with the reason', () => {
  const s = read(BANK);
  const at = (line) => text(statementSteps({ ...s, line }));
  expect(at(5)).toContain('Money coming in, so it is left out');
  expect(at(6)).toContain('Nothing moved, so it is left out');
  expect(at(8)).toContain('This row is skipped');
  expect(at(8)).toContain('no date');
  [5, 6, 8].forEach((n) => expect(at(n)).not.toContain('Pick a category'));
  expect(at(7)).toContain('goes under Other');
});

test('every row lands in exactly one group', () => {
  const { table, map, opts, parsed } = read(BANK);
  const kinds = table.rows.map((_, i) => readRow(table, map, opts, i).kind);
  expect(kinds).toEqual(['spent', 'incoming', 'zero', 'spent', 'problem']);
  expect([parsed.rows.length, parsed.incoming, parsed.zero, parsed.problems.length]).toEqual([2, 1, 1, 1]);
  const steps = statementSteps({ ...read(BANK), line: 4 });
  expect(steps[steps.length - 1].rows.map((r) => parseInt(r[1], 10))).toEqual([2, 1, 1, 1, 5]);
});

test('month-first dates, duplicates, your own categories and your changes are explained', () => {
  const first = read(BANK);
  const { entries } = importRows(emptyState(), [first.rows[0]]).state;
  const s = read(BANK, { entries, learned: { 'carrefour moe': 'Shopping' }, dateOrder: 'mdy' });
  const line = s.rows[0].line;
  expect(find(statementSteps({ ...s, line }), 'Read the date').rows[1][1]).toBe('11 March 2026');
  const again = read(BANK, { entries, learned: { 'carrefour moe': 'Shopping' } });
  const steps = statementSteps({ ...again, line });
  expect(find(steps, 'Is it already in your records?').text).toContain('already there. It is not ticked');
  expect(find(steps, 'Pick a category').text).toContain('your own category');
  const changed = statementSteps({ ...again, line, choice: { include: true, category: 'Gifts' } });
  expect(find(changed, 'Is it already in your records?').text).toContain('It is ticked');
  expect(find(changed, 'Pick a category').rows[2][1]).toBe('Gifts');
});

test('separate money columns, spreadsheet dates, no headings and currencies without decimals', () => {
  const split = read('Date,Details,Money out,Money in\n5 Nov 2026,Uber trip,32.00,\n6 Nov 2026,Refund,,40.00');
  expect(text(statementSteps({ ...split, line: 2 }))).toContain('out 32.00, in (empty)');
  const table = statementTable([['Date', 'Description', 'Amount'], [new Date(2026, 10, 4), 'Lulu', -99]], 0);
  const map = guessMapping(table);
  const opts = { dateOrder: 'dmy', spending: 'negative', currency: 'JPY' };
  const parsed = readStatement(table, map, opts);
  const steps = text(statementSteps({ table, headerRow: 0, map, opts, parsed, rows: parsed.rows, learned: {}, line: 2 }));
  expect(steps).toContain('real date');
  expect(steps).toContain('4 November 2026');
  expect(steps).toContain('no smaller unit');
  const bare = read('03/11/2026,Coffee shop,-12.00\n04/11/2026,Fuel station,-80.00');
  expect(statementSteps({ ...bare, line: 1 })[0].text).toContain('No row of headings');
  const missing = { ...bare, map: { ...bare.map, date: -1 } };
  const stopped = statementSteps({ ...missing, parsed: readStatement(missing.table, missing.map, missing.opts), line: 1 });
  expect(stopped[stopped.length - 1].value).toMatch(/date/);
});

test('the import screen: open the steps, follow another row, and see the zero row reported', async () => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  act(() => createRoot(el).render(<StatementImport state={{ ...emptyState(), currency: 'AED' }} onImport={() => {}} onCancel={() => {}} />));
  const file = new File([BANK], 'nov.csv');
  file.text = async () => BANK; // jsdom has none
  const drop = new Event('drop', { bubbles: true });
  drop.dataTransfer = { files: [file] };
  await act(async () => { el.querySelector('.file-drop').dispatchEvent(drop); });
  expect(el.textContent).toContain('1 row has a zero amount and was left out');
  act(() => el.querySelector('.walk-open').click());
  const panel = el.querySelector('.walk-panel');
  act(() => [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Show all').click());
  expect(panel.textContent).toContain('3 November 2026');
  const select = panel.querySelector('select');
  expect(select.options).toHaveLength(followable(read(BANK).table).length);
  act(() => {
    select.value = '5';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(panel.textContent).toContain('Money coming in, so it is left out');
  expect(panel.textContent).not.toMatch(/undefined|NaN/);
});
