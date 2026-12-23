// Bank and card statements (CSV or spreadsheet rows) to Expense Manager expenses. Pure functions,
// tested in Jest. Only money going out becomes an expense: incoming payments (salary, refunds,
// transfers in) are counted and left out, because the Expense Manager tracks spending.
import { parseCsv } from '../../csvViewer/utils/csv';
import { dateOrder, toDate, toNumber } from '../../chartMaker/utils/data';
import { CATEGORIES, ME, newId, validateState } from './ledger';
import { CURRENCIES, minorDigits } from './money';

export const MAX_ROWS = 5000;
const MAX_MINOR = 1e12;

/* ---------- Reading the file ---------- */

// Banks put account details above the table, so the delimiter is the one used most across the first lines.
export function detectStatementDelimiter(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20);
  const scores = [',', ';', '\t', '|'].map((d) => [d, lines.reduce((n, l) => n + l.split(d).length - 1, 0)]);
  scores.sort((a, b) => b[1] - a[1]);
  return scores[0][1] > 0 ? scores[0][0] : ',';
}

export function csvRows(text) {
  const t = String(text).replace(/^﻿/, '');
  return parseCsv(t, detectStatementDelimiter(t));
}

const filled = (v) => v != null && String(v).trim() !== '';
const isValue = (v) => v instanceof Date || typeof v === 'number' || toDate(v) != null || toNumber(v) != null;

// Index of the headings row: the first row of two or more labels whose next row holds a date and an
// amount. Statement details above the table ("Statement period, 01/11/2026 - 30/11/2026") are passed
// over because the row after them is not a transaction. -1 when the file has no headings.
export function findHeaderRow(aoa) {
  const limit = Math.min(aoa.length, 30);
  const isTransaction = (r) => (r || []).some((v) => v instanceof Date || (typeof v === 'string' && toDate(v) != null))
    && (r || []).some((v) => typeof v === 'number' || parseAmount(v) != null);
  for (let i = 0; i < limit; i += 1) {
    const cells = (aoa[i] || []).filter(filled);
    if (cells.length < 2 || cells.some(isValue)) continue;
    const next = aoa.slice(i + 1).find((r) => (r || []).some(filled));
    if (next && isTransaction(next)) return i;
  }
  return -1;
}

// { headers, rows, first } from the raw rows and the headings row (-1 for none). `first` is the
// 1-based line of the first data row in the file, so problems can name a line people can find.
export function statementTable(aoa, headerRow) {
  const body = aoa.slice(headerRow + 1);
  const width = Math.max(0, ...aoa.slice(Math.max(headerRow, 0), headerRow + 50).map((r) => (r || []).length));
  const seen = {};
  const headers = Array.from({ length: width }, (_, i) => {
    const raw = headerRow >= 0 ? aoa[headerRow]?.[i] : null;
    let h = filled(raw) ? String(raw).trim() : `Column ${i + 1}`;
    if (seen[h]) h = `${h} (${(seen[h] += 1)})`;
    else seen[h] = 1;
    return h;
  });
  return { headers, rows: body.map((r) => Array.from({ length: width }, (_, i) => (r || [])[i] ?? null)), first: headerRow + 2 };
}

/* ---------- Columns ---------- */

export const FIELDS = ['date', 'description', 'amount', 'debit', 'credit', 'currency'];

// Heading words per field, strongest first.
const HEADINGS = {
  date: [/^(transaction|trans\.?|txn|purchase|posting|posted|book(ing)?)\s*date$/i, /^date$/i, /date/i],
  description: [/^(description|details|transaction details|narrative|narration|particulars|merchant( name)?|payee)$/i, /description|details|narrat|particular|merchant|payee/i, /memo|remarks|reference/i],
  debit: [/^(debit|debits|withdrawals?|money out|paid out|out|dr)(\s*amount)?(\s*\(.*\))?$/i, /debit|withdraw/i],
  credit: [/^(credit|credits|deposits?|money in|paid in|in|cr)(\s*amount)?(\s*\(.*\))?$/i, /^credit(?!\s*card)|deposit/i],
  amount: [/^(transaction |billing |local |posted )?amount(\s*\(.*\))?$/i, /amount|^value$/i],
  currency: [/^(currency|ccy|curr\.?|transaction currency|billing currency)$/i],
};

const share = (vals, test) => (vals.length ? vals.filter(test).length / vals.length : 0);
const columnValues = (table, i) => table.rows.map((r) => r[i]).filter(filled).slice(0, 200);
const isDateCol = (vals) => share(vals, (v) => v instanceof Date || toDate(v, dateOrder(vals)) != null) >= 0.8;
const isMoneyCol = (vals, need = 0.8) => !vals.length || share(vals, (v) => parseAmount(v) != null) >= need;

// Column indexes for each field, -1 when there is none. Headings first, then what the values look like.
// An exact heading ("Amount", "Currency") needs fewer of its values to fit than a loose one.
export function guessMapping(table) {
  const map = Object.fromEntries(FIELDS.map((f) => [f, -1]));
  const taken = new Set();
  const fits = {
    date: (vals) => isDateCol(vals),
    amount: (vals, exact) => vals.length > 0 && isMoneyCol(vals, exact ? 0.5 : 0.8),
    debit: (vals, exact) => isMoneyCol(vals, exact ? 0.5 : 0.8),
    credit: (vals, exact) => isMoneyCol(vals, exact ? 0.5 : 0.8),
    description: (vals) => vals.length > 0 && !isDateCol(vals),
    currency: (vals, exact) => share(vals, (v) => (exact ? /^[a-z]{3}$/i.test(String(v).trim()) : CURRENCIES.includes(String(v).trim().toUpperCase()))) >= 0.8,
  };
  ['date', 'debit', 'credit', 'amount', 'description', 'currency'].forEach((field) => {
    for (const [n, re] of HEADINGS[field].entries()) {
      const i = table.headers.findIndex((h, k) => !taken.has(k) && re.test(h) && fits[field](columnValues(table, k), n === 0));
      if (i >= 0) {
        map[field] = i;
        taken.add(i);
        return;
      }
    }
  });
  // A debit column without a credit column (or the reverse) is really one signed amount column.
  if ((map.debit >= 0) !== (map.credit >= 0) && map.amount < 0) {
    map.amount = Math.max(map.debit, map.credit);
    map.debit = -1;
    map.credit = -1;
  }
  const free = (test) => table.headers.findIndex((_, k) => !taken.has(k) && test(columnValues(table, k)));
  if (map.date < 0) {
    map.date = free(isDateCol);
    if (map.date >= 0) taken.add(map.date);
  }
  if (map.amount < 0 && map.debit < 0) {
    // The last number column that is not a running balance is the usual layout.
    const nums = table.headers.map((h, k) => k).filter((k) => !taken.has(k) && !/balance/i.test(table.headers[k]) && columnValues(table, k).length && isMoneyCol(columnValues(table, k)));
    map.amount = nums.length ? nums[nums.length - 1] : -1;
    if (map.amount >= 0) taken.add(map.amount);
  }
  if (map.description < 0) {
    // The text column with the longest values.
    let best = -1;
    let bestLen = 0;
    table.headers.forEach((_, k) => {
      if (taken.has(k)) return;
      const vals = columnValues(table, k).filter((v) => typeof v === 'string' && toNumber(v) == null && toDate(v) == null);
      const len = vals.reduce((n, v) => n + v.length, 0) / Math.max(vals.length, 1);
      if (vals.length && len > bestLen) {
        best = k;
        bestLen = len;
      }
    });
    map.description = best;
  }
  return map;
}

// Saved column choices refer to headings, so they still work when a bank adds or moves a column.
export function mappingToNames(map, headers) {
  return Object.fromEntries(FIELDS.map((f) => [f, map[f] >= 0 ? headers[map[f]] : null]));
}

export function mappingFromNames(names, headers) {
  return Object.fromEntries(FIELDS.map((f) => [f, names?.[f] ? headers.indexOf(names[f]) : -1]));
}

// The saved bank profile whose headings are all in this file, preferring the one that names the most columns.
export function matchProfile(profiles, headers) {
  let best = null;
  Object.entries(profiles || {}).forEach(([name, p]) => {
    const used = FIELDS.map((f) => p?.columns?.[f]).filter(Boolean);
    if (!used.length || !used.every((h) => headers.includes(h)) || !p.columns.date) return;
    if (!best || used.length > best.used) best = { name, profile: p, used: used.length };
  });
  return best && { name: best.name, profile: best.profile };
}

/* ---------- Values ---------- */

// "1,234.50", "(45.00)", "45.00 DR", "-AED 12.5", "KWD 3.250": the amount as a number, or null.
export function parseAmount(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.trim().replace(/−/g, '-');
  if (!s) return null;
  let sign = 1;
  const drcr = /\s*\b(DR|CR)\.?$/i.exec(s);
  if (drcr) {
    if (drcr[1].toUpperCase() === 'DR') sign = -1;
    s = s.slice(0, drcr.index).trim();
  }
  if (/^-/.test(s)) {
    sign = -sign;
    s = s.slice(1).trim();
  }
  s = s.replace(/^[A-Z]{3}\s*|\s*[A-Z]{3}$/g, '').trim();
  const n = toNumber(s);
  return n == null ? null : sign * n;
}

export function toMinor(n, currency) {
  return Math.round(Math.abs(n) * 10 ** minorDigits(currency));
}

const isoDate = (t) => new Date(t).toISOString().slice(0, 10);

// Whether money going out shows as minus amounts. Bank accounts mostly do; card statements show purchases as plus.
export function guessSpendingSign(table, map) {
  if (map.amount < 0) return 'negative';
  let neg = 0;
  let pos = 0;
  table.rows.forEach((r) => {
    const n = parseAmount(r[map.amount]);
    if (n < 0) neg += 1;
    else if (n > 0) pos += 1;
  });
  return neg > pos ? 'negative' : 'positive';
}

export function guessDateOrder(table, map) {
  return map.date >= 0 ? dateOrder(columnValues(table, map.date)) : 'dmy';
}

// One row of the table: { kind: 'spent' | 'incoming' | 'zero' | 'problem' | 'blank' } with, as far as it
// could be read, the ISO date, the signed value as written, and the expense `row` or the reason `why`.
// The import and its walkthrough both use this, so the explanation cannot differ from the result.
export function readRow(table, map, { dateOrder: order = 'dmy', spending = 'negative', currency }, i) {
  const r = table.rows[i];
  if (!r || !r.some(filled)) return { kind: 'blank' };
  const rawDate = r[map.date];
  const t = rawDate instanceof Date ? toDate(rawDate) : toDate(String(rawDate ?? ''), order);
  if (t == null) return { kind: 'problem', why: filled(rawDate) ? `“${String(rawDate).trim()}” is not a date` : 'no date' };
  const date = isoDate(t);

  let value;
  let spent;
  if (map.amount >= 0) {
    value = parseAmount(r[map.amount]);
    if (value == null) return { kind: 'problem', date, why: filled(r[map.amount]) ? `“${String(r[map.amount]).trim()}” is not an amount` : 'no amount' };
    spent = spending === 'negative' ? value < 0 : value > 0;
  } else {
    const debit = filled(r[map.debit]) ? parseAmount(r[map.debit]) : 0;
    const credit = map.credit >= 0 && filled(r[map.credit]) ? parseAmount(r[map.credit]) : 0;
    if (debit == null || credit == null) return { kind: 'problem', date, why: 'the amount is not a number' };
    value = debit || credit;
    spent = Boolean(debit);
  }
  if (!value) return { kind: 'zero', date, value: 0 };
  if (!spent) return { kind: 'incoming', date, value };

  let cur = currency;
  if (map.currency >= 0 && filled(r[map.currency])) {
    cur = String(r[map.currency]).trim().toUpperCase();
    if (!CURRENCIES.includes(cur)) return { kind: 'problem', date, value, why: `${cur} is not a currency the Expense Manager supports` };
  }
  const amount = toMinor(value, cur);
  if (amount > MAX_MINOR) return { kind: 'problem', date, value, why: 'the amount is too large' };
  if (!amount) return { kind: 'zero', date, value };
  const description = (map.description >= 0 ? String(r[map.description] ?? '') : '').replace(/\s+/g, ' ').trim().slice(0, 200) || 'Card or bank payment';
  return { kind: 'spent', date, value, row: { line: table.first + i, date, description, amount, currency: cur } };
}

// Every row as an outgoing payment, an incoming one, a zero amount, or a problem.
// options: { dateOrder: 'dmy' | 'mdy', spending: 'negative' | 'positive', currency }
export function readStatement(table, map, options) {
  const out = { rows: [], incoming: 0, zero: 0, problems: [] };
  if (map.date < 0) return { ...out, error: 'Pick the column that holds the date.' };
  if (map.amount < 0 && map.debit < 0) return { ...out, error: 'Pick the column that holds the amount.' };
  if (table.rows.length > MAX_ROWS) return { ...out, error: `This statement has more than ${MAX_ROWS} rows. Import it in parts.` };
  table.rows.forEach((r, i) => {
    const { kind, row, why } = readRow(table, map, options, i);
    if (kind === 'spent') out.rows.push(row);
    else if (kind === 'incoming') out.incoming += 1;
    else if (kind === 'zero') out.zero += 1;
    else if (kind === 'problem') out.problems.push({ line: table.first + i, why, text: r.filter(filled).join(' · ').slice(0, 120) });
  });
  return out;
}

/* ---------- Categories ---------- */

// The merchant part of a statement line: "POS PURCHASE CARREFOUR MOE 1234 DUBAI" -> "carrefour moe dubai".
const NOISE = /^(pos|purchase|card|debit|credit|transaction|txn|payment|online|apple pay|google pay|samsung pay|contactless|ecom|e-commerce|visa|mastercard|mc)\b[\s:*-]*/;
export function merchantKey(description) {
  let s = String(description).toLowerCase().replace(/[0-9]+/g, ' ').replace(/[^a-z&]+/g, ' ').trim();
  for (let k = 0; k < 6 && NOISE.test(s); k += 1) s = s.replace(NOISE, '').trim();
  return s.split(/\s+/).slice(0, 3).join(' ');
}

// Common UAE and international merchants. Checked in order, so "uber eats" is food before "uber" is transport.
const KEYWORDS = [
  ['Groceries', /carrefour|lulu|spinneys|waitrose|union co ?op|choithram|grocery|supermarket|hypermarket|kibsons|instashop|al maya|viva|nesto|tesco|sainsbury/],
  ['Food & dining', /talabat|deliveroo|zomato|noon food|careem food|uber ?eats|restaurant|cafe|café|coffee|starbucks|costa|tim hortons|mcdonald|kfc|burger|pizza|bakery|shawarma|eatery|grill|kitchen/],
  ['Transport', /\buber\b|careem|\brta\b|salik|\bnol\b|taxi|enoc|adnoc|eppco|emarat|petrol|fuel|parking|metro|darb/],
  ['Travel', /emirates|flydubai|etihad|air arabia|airline|airways|hotel|booking com|airbnb|expedia|agoda|marriott|hilton|hyatt/],
  ['Utilities', /electricity|dewa|sewa|addc|fewa|etisalat|\be&|\bdu\b|telecom|internet|empower|tabreed|virgin mobile/],
  ['Housing', /\brent\b|ejari|service charge|real estate|properties|maintenance|plumb|electrician/],
  ['Shopping', /amazon|\bnoon\b|ikea|namshi|shein|centrepoint|h&m|zara|sharaf dg|jumbo|apple com|apple store|ace hardware|home centre|max fashion|decathlon/],
  ['Entertainment', /netflix|spotify|\bosn\b|shahid|anghami|cinema|\bvox\b|reel|steam|playstation|xbox|disney|youtube|apple com bill|itunes/],
  ['Health', /pharmacy|aster|boots|clinic|hospital|medical|dental|mediclinic|\bnmc\b|optic|gym|fitness/],
  ['Education', /school|university|college|udemy|coursera|tuition|nursery|academy|bookshop|magrudy|kinokuniya/],
  ['Gifts', /gift|flowers|florist/],
];

// merchantKey -> category, from your own expenses (the latest wins). "Other" teaches nothing.
export function learnedCategories(entries) {
  const out = {};
  [...entries]
    .filter((e) => e.kind === 'expense' && e.category !== 'Other')
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .forEach((e) => {
      const key = merchantKey(e.description);
      if (key) out[key] = e.category;
    });
  return out;
}

// { category, key, by, word? }: by 'yours' (an earlier choice), 'word' (the list above) or 'none'.
export function explainCategory(description, learned = {}) {
  const key = merchantKey(description);
  if (key && learned[key]) return { category: learned[key], key, by: 'yours' };
  const text = String(description).toLowerCase().replace(/[^a-z&]+/g, ' ');
  for (const [category, re] of KEYWORDS) {
    const m = re.exec(text);
    if (m) return { category, key, by: 'word', word: m[0] };
  }
  return { category: 'Other', key, by: 'none' };
}

export const guessCategory = (description, learned) => explainCategory(description, learned).category;

/* ---------- Duplicates and saving ---------- */

export const importKey = (r) => `${r.date}|${r.currency}|${r.amount}|${r.description.toLowerCase().replace(/\s+/g, ' ').trim()}`;

// Rows already in your records (by date, currency, amount and statement text) are marked duplicate.
// Two identical rows in one statement are two real payments, so each existing entry cancels one row.
export function markDuplicates(rows, entries) {
  const have = {};
  entries.forEach((e) => {
    if (e.kind !== 'expense') return;
    const key = e.ref || importKey(e);
    have[key] = (have[key] || 0) + 1;
  });
  return rows.map((r) => {
    const key = importKey(r);
    if (have[key]) {
      have[key] -= 1;
      return { ...r, duplicate: true };
    }
    return { ...r, duplicate: false };
  });
}

// Adds the rows as your own expenses. Returns { state, count } or { error }.
export function importRows(state, rows, now = Date.now()) {
  const entries = rows.map((r, i) => ({
    id: newId('x'),
    createdAt: now + i,
    kind: 'expense',
    amount: r.amount,
    currency: r.currency,
    date: r.date,
    description: r.description,
    notes: '',
    category: CATEGORIES.includes(r.category) ? r.category : 'Other',
    paidBy: ME,
    shares: { [ME]: r.amount },
    split: { mode: 'equal', participants: [ME], values: {} },
    // The statement line as read, so re-importing the same statement finds it even after you rename it.
    ref: importKey(r),
  }));
  const next = { ...state, entries: [...state.entries, ...entries] };
  const problem = validateState(next);
  return problem ? { error: problem } : { state: next, count: entries.length };
}
