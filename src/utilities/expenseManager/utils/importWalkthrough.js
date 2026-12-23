import { explainCategory, readRow } from './bankImport';
import { formatMoney, minorDigits } from './money';

const longDate = (d) => (d instanceof Date ? d : new Date(`${d}T00:00:00`)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const cell = (v) => (v instanceof Date ? longDate(v) : v == null || String(v).trim() === '' ? '(empty)' : String(v).trim());
const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
const ROLES = { date: 'Date', description: 'Description', amount: 'Amount', debit: 'Money out', credit: 'Money in', currency: 'Currency' };

// Follows one row of a statement through the import, then accounts for every row in the file.
//   parsed: from readStatement; rows: its expenses with { duplicate, category }
//   line: the row to follow; choice: { include, category } if the user changed that row
export function statementSteps({ table, headerRow, map, opts, parsed, rows, learned, line, matched, choice = {} }) {
  const raw = table.rows[line - table.first];
  const steps = [
    {
      title: 'Find the table',
      text: headerRow < 0
        ? 'No row of headings was found, so every row is treated as a payment and the columns are numbered.'
        : `Banks often put account details at the top. The headings are the first row of labels that has a payment right below it: row ${headerRow + 1}, not counting blank lines.${headerRow > 0 ? ` The ${headerRow === 1 ? 'row' : `${headerRow} rows`} above ${headerRow === 1 ? 'is' : 'are'} ignored.` : ''}`,
      value: table.headers.join('  |  '),
    },
    {
      title: 'Decide what each column is',
      text: `${matched ? `Your saved settings for ${matched} filled these in.` : 'Headings are compared with the words banks use, and the values below them are checked: a date column must hold dates.'} Anything you changed above is used instead. Here is row ${line}.`,
      rows: Object.keys(ROLES).filter((f) => map[f] >= 0).map((f) => [ROLES[f], table.headers[map[f]], cell(raw?.[map[f]])]),
    },
  ];
  if (parsed.error) return [...steps, { title: 'Something is missing', text: 'The rows cannot be read yet.', value: parsed.error, tone: 'err' }];

  const r = readRow(table, map, opts, line - table.first);
  const rawDate = raw?.[map.date];
  if (r.date) {
    steps.push({
      title: 'Read the date',
      text: rawDate instanceof Date
        ? 'The spreadsheet stores this as a real date, so there is nothing to guess.'
        : `Dates written only in numbers can be read two ways. This statement is read ${opts.dateOrder === 'mdy' ? 'month first' : 'day first'}. If the month below is wrong, change “Dates are written” above.`,
      rows: [['In the file', cell(rawDate)], ['Read as', longDate(r.date)]],
    });
  }
  if (r.value !== undefined) {
    const oneColumn = map.amount >= 0;
    const outcome = { spent: 'Money you spent', incoming: 'Money coming in, so it is left out', zero: 'Nothing moved, so it is left out' }[r.kind] || 'Money you spent';
    steps.push({
      title: 'Did money go out or come in?',
      text: oneColumn
        ? `Brackets, a minus sign or DR all mean a minus amount. In this statement, money you spent shows as ${opts.spending === 'negative' ? 'minus' : 'plus'} amounts. If that is the wrong way round, change it above.`
        : 'This statement has a column for money out and one for money in, so whichever is filled in gives the answer.',
      rows: [['In the file', oneColumn ? cell(raw[map.amount]) : `out ${cell(raw[map.debit])}, in ${map.credit >= 0 ? cell(raw[map.credit]) : '(no column)'}`], ['Read as', String(r.value)], ['Means', outcome]],
    });
  }

  if (r.kind === 'problem') {
    steps.push({ title: 'This row is skipped', text: 'It cannot be read as a payment. Totals and closing balances at the end of a statement often look like this. Skipped rows are listed under Review.', value: r.why, tone: 'err' });
  } else if (r.kind === 'blank') {
    steps.push({ title: 'This row is empty', text: 'There is nothing to import.' });
  } else if (r.kind === 'spent') {
    const { row } = r;
    const digits = minorDigits(row.currency);
    steps.push({
      title: 'Store it without rounding errors',
      text: digits
        ? `Computers make tiny mistakes with decimals. So the amount is kept as a whole number of the smallest unit, of which ${10 ** digits} make 1 ${row.currency}, and totals come out exact.`
        : `${row.currency} has no smaller unit, so the amount is already a whole number.`,
      value: `${formatMoney(row.amount, row.currency)} → ${row.amount}`,
    });
    const c = explainCategory(row.description, learned);
    const changed = choice.category && choice.category !== c.category;
    steps.push({
      title: 'Pick a category',
      text: `${{
        yours: 'You have recorded this shop before, so your own category is used.',
        word: `The description contains “${c.word}”, which is on a built-in list of well-known shops and words.`,
        none: 'The shop is not in your records or on the built-in list, so it goes under Other.',
      }[c.by]}${changed ? ` You changed it to ${choice.category}.` : ' You can change it in the list.'}`,
      rows: [['In the file', row.description], ['Shop name', c.key || '(none found)'], ['Category', changed ? choice.category : c.category]],
    });
    const duplicate = Boolean(rows.find((x) => x.line === line)?.duplicate);
    const included = choice.include ?? !duplicate;
    steps.push({
      title: 'Is it already in your records?',
      text: `It counts as the same payment if the date, currency, amount and statement text all match, even if you renamed it since. ${duplicate ? 'This one is already there.' : 'This one is new.'} It is ${included ? 'ticked, so it will be imported' : 'not ticked, so it will not be imported'}.`,
      value: `${row.date}  |  ${row.currency}  |  ${row.amount}  |  ${row.description}`,
    });
  }

  const total = parsed.rows.length + parsed.incoming + parsed.zero + parsed.problems.length;
  steps.push({
    title: 'Account for every row',
    text: 'Every row that is not blank ends up in exactly one of these groups. Nothing is saved until you press Import, and the file never leaves your device.',
    rows: [
      ['Money you spent', count(parsed.rows.length, 'row')],
      ['Money coming in', count(parsed.incoming, 'row')],
      ['Zero amounts', count(parsed.zero, 'row')],
      ['Skipped', count(parsed.problems.length, 'row')],
      ['In the table', count(total, 'row')],
    ],
  });
  return steps;
}

// The rows that can be followed, as [line, label].
export function followable(table) {
  return table.rows.flatMap((r, i) => {
    const text = r.filter((v) => v != null && String(v).trim() !== '').map(cell).join(' · ');
    return text ? [[table.first + i, `Row ${table.first + i}: ${text.length > 70 ? `${text.slice(0, 69)}…` : text}`]] : [];
  });
}
