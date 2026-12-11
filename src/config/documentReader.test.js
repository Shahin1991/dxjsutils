import {
  normalizeDigits, findDates, parseNumber, findAmounts, pickTotal, findEmails, findPhones, ibanValid, findIbans,
  findEmiratesIds, findTaxNumbers, findReferences, guessType, guessName, extractFields,
} from '../utilities/documentReader/utils/extract';
import { dueDatesDraft, expenseDraft } from '../utilities/documentReader/utils/handoff';

test('Arabic-Indic digits become ordinary digits', () => {
  expect(normalizeDigits('١٢/٠٣/٢٠٢٦ ۴۵')).toBe('12/03/2026 45');
});

test('dates in common layouts, day-first by default', () => {
  const iso = (s, o) => findDates(s, o).map((d) => d.iso);
  expect(iso('Due 12/03/2026')).toEqual(['2026-03-12']);
  expect(iso('Due 12/03/2026', 'mdy')).toEqual(['2026-12-03']);
  expect(iso('25/03/26')).toEqual(['2026-03-25']);
  expect(iso('03/25/2026')).toEqual(['2026-03-25']); // only month-first is possible
  expect(iso('2026-03-12')).toEqual(['2026-03-12']);
  expect(iso('12 Mar 2026')).toEqual(['2026-03-12']);
  expect(iso('3rd March, 2026')).toEqual(['2026-03-03']);
  expect(iso('March 12, 2026')).toEqual(['2026-03-12']);
  expect(iso('١٢/٠٣/٢٠٢٦')).toEqual(['2026-03-12']);
  expect(iso('issued 01.02.2025 expires 01.02.2030')).toEqual(['2025-02-01', '2030-02-01']);
});

test('impossible dates and lookalikes are rejected', () => {
  expect(findDates('31/02/2026')).toEqual([]);
  expect(findDates('45/13/2026')).toEqual([]);
  expect(findDates('1/2/3/4')).toEqual([]);
  expect(findDates('ref 1234567')).toEqual([]);
});

test('numbers read both separator styles', () => {
  expect(parseNumber('1,234.50')).toBe(1234.5);
  expect(parseNumber('1.234,50')).toBe(1234.5);
  expect(parseNumber('1,234')).toBe(1234);
  expect(parseNumber('12.50')).toBe(12.5);
  expect(parseNumber('12,5')).toBe(12.5);
  expect(parseNumber('1,234,567.89')).toBe(1234567.89);
  expect(parseNumber('٤٥٫٥٠'.replace('٫', '.'))).toBe(45.5);
  expect(parseNumber('abc')).toBeNaN();
});

test('amounts need a currency or a total label, and the total is chosen', () => {
  const text = ['Coffee  AED 12.50', 'Sandwich 18.00 AED', 'Subtotal AED 30.50', 'VAT 5% AED 1.53', 'Total AED 32.03'].join('\n');
  const amounts = findAmounts(text);
  expect(amounts.map((a) => a.value)).toEqual([12.5, 18, 30.5, 1.53, 32.03]);
  expect(amounts.find((a) => a.value === 1.53).label).toBe('tax');
  expect(amounts.find((a) => a.value === 30.5).label).toBe(''); // subtotal is not the total
  expect(pickTotal(amounts)).toMatchObject({ value: 32.03, currency: 'AED' });
  expect(findAmounts('Amount due 1,250.00')[0]).toMatchObject({ value: 1250, currency: '', label: 'total' });
  expect(findAmounts('Room 4402, 2 guests')).toEqual([]); // numbers alone are not money
  expect(findAmounts('Paid $19.99')[0]).toMatchObject({ value: 19.99, currency: 'USD' });
});

test('emails and phone numbers', () => {
  expect(findEmails('Mail billing@example.co.uk or Billing@Example.co.uk')).toEqual(['billing@example.co.uk', 'Billing@Example.co.uk']);
  expect(findPhones('Call +971 4 123 4567 or 04-123-4567')).toEqual(['+971 4 123 4567', '04-123-4567']);
  expect(findPhones('Date 12/03/2026 Ref 784-1990-1234567-1')).toEqual([]);
  expect(findPhones('Account 12345678901234')).toEqual([]);
});

test('IBANs are kept only when the check digits pass', () => {
  expect(ibanValid('GB82 WEST 1234 5698 7654 32')).toBe(true);
  expect(ibanValid('AE07 0331 2345 6789 0123 456')).toBe(true);
  expect(ibanValid('AE07 0331 2345 6789 0123 457')).toBe(false);
  expect(findIbans('IBAN: AE07 0331 2345 6789 0123 456 Swift: NBADAEAA')).toEqual(['AE070331234567890123456']);
  expect(findIbans('IBAN: AE08 0331 2345 6789 0123 456')).toEqual([]); // misread digit
});

test('Emirates ID and tax registration numbers', () => {
  expect(findEmiratesIds('ID 784-1990-1234567-1')).toEqual(['784-1990-1234567-1']);
  expect(findEmiratesIds('784199012345671')).toEqual(['784-1990-1234567-1']);
  expect(findEmiratesIds('784-1700-1234567-1')).toEqual([]);
  expect(findTaxNumbers('TRN: 100123456700003')).toEqual(['100123456700003']);
  expect(findTaxNumbers('Tax Registration No 1001 2345 6700 003')).toEqual(['100123456700003']);
  expect(findTaxNumbers('TRN 200123456700003')).toEqual([]);
});

test('labelled reference numbers are found, and sentences are not', () => {
  const text = 'Invoice No: INV-2026-0042\nAccount Number - 12345678\nPlease note: pay soon\nPremises No: 4402';
  expect(findReferences(text)).toEqual([
    { label: 'Invoice No', value: 'INV-2026-0042' },
    { label: 'Account Number', value: '12345678' },
    { label: 'Premises No', value: '4402' },
  ]);
});

test('the document type is guessed from its wording', () => {
  expect(guessType('TAX INVOICE\nBill to: Acme\nTRN 100123456700003\nQty Unit price')).toMatchObject({ type: 'invoice' });
  expect(guessType('Emirates ID\nNationality: UAE\nDate of birth 01/01/1990')).toMatchObject({ type: 'id' });
  expect(guessType('Statement of account\nOpening balance\nClosing balance\nIBAN')).toMatchObject({ type: 'bank' });
  expect(guessType('Just a note about lunch')).toBeNull();
});

test('extractFields gathers everything from a receipt', () => {
  const text = 'FRESH MART\nTRN: 100123456700003\n12/03/2026 14:05\nMilk AED 6.50\nVAT AED 0.33\nTotal AED 6.83\nThank you\nCall 04 123 4567';
  const f = extractFields(text);
  expect(f.dates.map((d) => d.iso)).toEqual(['2026-03-12']);
  expect(f.total).toMatchObject({ value: 6.83, currency: 'AED' });
  expect(f.taxNumbers).toEqual(['100123456700003']);
  expect(f.phones).toEqual(['04 123 4567']);
  expect(extractFields('')).toMatchObject({ dates: [], amounts: [], total: null, type: null });
});

test('dates are labelled by the words before them', () => {
  const label = (s) => findDates(s)[0].label;
  expect(label('Due Date: 12/03/2026')).toBe('due');
  expect(label('Please pay by 12/03/2026')).toBe('due');
  expect(label('Expiry date 12/03/2030')).toBe('expiry');
  expect(label('Valid until 12 Mar 2030')).toBe('expiry');
  expect(label('Invoice date: 12/03/2026')).toBe('issue');
  expect(label('12/03/2026 14:05')).toBe('');
  expect(label('Due date\n12/03/2026')).toBe('due'); // label on the line above
  expect(findDates('Issued 01/02/2026   Due 01/03/2026').map((d) => d.label)).toEqual(['issue', 'due']);
});

test('the shop or biller name is the first line that reads as a name', () => {
  expect(guessName('FRESH MART LLC\nTRN: 100123456700003')).toBe('FRESH MART LLC');
  expect(guessName('TAX INVOICE\n\nDubai Electricity & Water Authority\nAccount: 123')).toBe('Dubai Electricity & Water Authority');
  expect(guessName('12/03/2026\n+971 4 123 4567\n****')).toBe('');
  expect(guessName('')).toBe('');
});

test('a bill draft for Due Dates uses the due date, the total and the references', () => {
  const f = extractFields('DEWA\nBill date: 01/03/2026\nDue date: 20/03/2026\nAccount Number: 12345678\nAmount due AED 412.75');
  expect(dueDatesDraft(f)).toEqual({ kind: 'bill', name: 'DEWA', amount: '412.75', currency: 'AED', date: '2026-03-20', notes: 'Account Number: 12345678' });
});

test('an expiry date makes a renewal with no amount; no date gives no draft', () => {
  const f = extractFields('Emirates ID\nNationality UAE\nDate of birth 01/01/1990\nExpiry date 05/06/2030\n784-1990-1234567-1');
  expect(dueDatesDraft(f)).toMatchObject({ kind: 'renewal', name: 'Emirates ID', amount: '', date: '2030-06-05' });
  expect(dueDatesDraft(extractFields('Total AED 5.00'))).toBeNull();
});

test('an expense draft needs a total and uses the issue date', () => {
  const f = extractFields('FRESH MART LLC\nDate: 12/03/2026\nMilk AED 6.50\nTotal AED 6.50');
  expect(expenseDraft(f)).toEqual({ description: 'FRESH MART LLC', amount: '6.50', currency: 'AED', date: '2026-03-12', notes: '' });
  expect(expenseDraft(extractFields('12/03/2026 nothing here'))).toBeNull();
  expect(expenseDraft(extractFields('Total 1,250.5 KWD')).amount).toBe('1250.500'); // KWD has 3 decimals
  expect(expenseDraft(extractFields('Total 20.00 XYZ'))).toBeNull(); // no currency and no total label: not money
  expect(expenseDraft(extractFields('Total 20.00')).currency).toBe(''); // unknown currency: the form keeps its own
});

test('drafts become filled-in forms for Expense Manager and Due Dates', async () => {
  const { formFromDraft: expenseForm } = await import('../utilities/expenseManager/utils/draft');
  const { formFromDraft: dueForm } = await import('../utilities/dueDates/utils/draft');
  const { emptyState: emptyLedger } = await import('../utilities/expenseManager/utils/ledger');
  const { emptyState } = await import('../utilities/dueDates/utils/items');

  const e = expenseForm({ description: 'Carrefour', amount: '6.50', currency: 'USD', date: '2026-03-12', notes: 'Invoice No: 7' }, emptyLedger());
  expect(e).toMatchObject({ kind: 'expense', description: 'Carrefour', amount: '6.50', currency: 'USD', date: '2026-03-12', category: 'Groceries', notes: 'Invoice No: 7' });
  // Unknown currency, bad date and empty fields fall back to the form's own defaults.
  const e2 = expenseForm({ description: '', amount: '1', currency: 'XYZ', date: 'soon' }, emptyLedger());
  expect(e2.currency).toBe(emptyLedger().currency);
  expect(e2.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(e2.category).toBe('Other');

  const d = dueForm({ kind: 'bill', name: 'DEWA', amount: '412.75', currency: 'AED', date: '2026-03-20', notes: 'Account Number: 1' }, emptyState());
  expect(d).toMatchObject({ kind: 'bill', name: 'DEWA', amount: '412.75', currency: 'AED', start: '2026-03-20', unit: 'month', notes: 'Account Number: 1' });
  expect(dueForm({ kind: 'bogus', name: 'x' }, emptyState()).kind).toBe('bill');
  expect(dueForm({ kind: 'renewal', name: 'Emirates ID', date: '2030-06-05' }, emptyState())).toMatchObject({ kind: 'renewal', unit: 'year', leadDays: '30', start: '2030-06-05' });
});
