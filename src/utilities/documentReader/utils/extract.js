// Pulls structured fields out of text that OCR read from a document. Pure functions, no DOM.
// OCR output is noisy, so every finder is strict about what it accepts and returns the text it
// matched, so the screen can show exactly what was read.

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

// Arabic-Indic and Persian digits become 0-9, so dates and amounts on bilingual documents parse.
export function normalizeDigits(text) {
  return String(text).replace(/[٠-٩۰-۹]/g, (c) => {
    const i = ARABIC_DIGITS.indexOf(c);
    return String(i >= 0 ? i : PERSIAN_DIGITS.indexOf(c));
  });
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n) => String(n).padStart(2, '0');

function validDate(y, m, d) {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= last ? `${y}-${pad(m)}-${pad(d)}` : null;
}

const fullYear = (y) => (y < 100 ? 2000 + y : y);

// Dates written as 12/03/2026, 12-03-26, 2026-03-12, 12 Mar 2026 or March 12, 2026.
// order is 'dmy' (UAE and most of the world) or 'mdy' for numeric dates where both could be the month.
export function findDates(text, order = 'dmy') {
  const found = [];
  const seen = new Set();
  const add = (raw, iso, index) => {
    if (iso && !seen.has(`${index}`)) {
      seen.add(`${index}`);
      found.push({ raw: raw.trim(), iso, index });
    }
  };
  const t = normalizeDigits(text);
  let m;

  const ymd = /(?<![\d/.-])(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?![\d/.-])/g;
  while ((m = ymd.exec(t))) add(m[0], validDate(+m[1], +m[2], +m[3]), m.index);

  const numeric = /(?<![\d/.-])(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?![\d/.-])/g;
  while ((m = numeric.exec(t))) {
    const [a, b] = [+m[1], +m[2]];
    const y = fullYear(+m[3]);
    let iso = order === 'mdy' ? validDate(y, a, b) : validDate(y, b, a);
    if (!iso) iso = order === 'mdy' ? validDate(y, b, a) : validDate(y, a, b); // 03/25/2026 can only be month-first
    add(m[0], iso, m.index);
  }

  const monthName = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const dayFirst = new RegExp(`(?<![\\d])(\\d{1,2})(?:st|nd|rd|th)?[\\s.,-]+${monthName}\\.?[\\s.,-]+(\\d{4}|\\d{2})(?![\\d])`, 'gi');
  while ((m = dayFirst.exec(t))) add(m[0], validDate(fullYear(+m[3]), MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]), m.index);

  const monthFirst = new RegExp(`${monthName}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})(?![\\d])`, 'gi');
  while ((m = monthFirst.exec(t))) add(m[0], validDate(+m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]), m.index);

  return found.sort((x, y) => x.index - y.index).map((d) => ({ ...d, label: dateLabel(t, d.index) }));
}

// What a date is for, from the words before it on its line (or the line above when it stands alone
// under a heading): 'due' (pay by), 'expiry' (valid until), 'issue' (invoice or bill date) or ''.
const LABELS = [
  ['due', /due|pay\s*(?:by|before)|payable\s*by|payment\s*date|last\s*date/i],
  ['expiry', /expir|valid\s*(?:until|till|to|thru)|renew|تاريخ الانتهاء/i],
  ['issue', /issue|invoice\s*date|bill\s*date|statement\s*date|date\s*of|dated|purchase|date\b/i],
];
function dateLabel(text, index) {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1;
  let prefix = text.slice(lineStart, index);
  if (!/[a-z]/i.test(prefix) && lineStart > 0) {
    const prevStart = text.lastIndexOf('\n', lineStart - 2) + 1;
    prefix = text.slice(prevStart, lineStart);
  }
  const hit = LABELS.find(([, re]) => re.test(prefix));
  return hit ? hit[0] : '';
}

const CURRENCY_WORDS = {
  AED: 'AED', DHS: 'AED', DH: 'AED', 'د.إ': 'AED',
  USD: 'USD', '$': 'USD', EUR: 'EUR', '€': 'EUR', GBP: 'GBP', '£': 'GBP', INR: 'INR', '₹': 'INR', RS: 'INR',
  SAR: 'SAR', QAR: 'QAR', KWD: 'KWD', BHD: 'BHD', OMR: 'OMR', PKR: 'PKR', EGP: 'EGP',
};

// "1,234.50" and "1.234,50" both mean 1234.50. The last separator is the decimal one when 1-2 digits
// follow it; otherwise separators are thousands marks.
export function parseNumber(text) {
  const s = normalizeDigits(text).replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return NaN;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  const last = Math.max(lastDot, lastComma);
  if (last === -1) return Number(s);
  const decimals = s.length - last - 1;
  if (decimals === 3 && (lastDot === -1 || lastComma === -1) && s.split(s[last]).length === 2 && last > 0) {
    // 1,234 or 1.234: a thousands mark when there is exactly one separator and three digits after it.
    return Number(s.replace(/[.,]/g, ''));
  }
  if (decimals > 3) return Number(s.replace(/[.,]/g, ''));
  return Number(`${s.slice(0, last).replace(/[.,]/g, '')}.${s.slice(last + 1)}`);
}

const TOTAL_WORDS = /(grand\s*total|total\s*due|amount\s*due|balance\s*due|net\s*(?:amount|payable)|amount\s*payable|total\s*amount|total|المجموع|الإجمالي)/i;
const TAX_WORDS = /(vat|tax|ضريبة)/i;

// Money amounts with a currency next to them, or any amount on a line labelled total/amount due.
// Each has a label guessed from its line: 'total', 'tax' or ''.
export function findAmounts(text) {
  const found = [];
  const lines = normalizeDigits(text).split(/\r?\n/);
  const num = '(\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,3})?)';
  const cur = '(AED|DHS?|USD|EUR|GBP|INR|SAR|QAR|KWD|BHD|OMR|PKR|EGP|RS|\\$|€|£|₹)';
  const before = new RegExp(`${cur}\\.?\\s*${num}`, 'gi');
  const after = new RegExp(`${num}\\s*${cur}(?![a-z])`, 'gi');
  lines.forEach((line, lineNo) => {
    const label = TOTAL_WORDS.test(line) && !/sub\s*total/i.test(line) ? 'total' : TAX_WORDS.test(line) ? 'tax' : '';
    const hits = [];
    let m;
    while ((m = before.exec(line))) hits.push({ raw: m[0], value: parseNumber(m[2]), currency: CURRENCY_WORDS[m[1].toUpperCase()], at: m.index });
    while ((m = after.exec(line))) hits.push({ raw: m[0], value: parseNumber(m[1]), currency: CURRENCY_WORDS[m[2].toUpperCase()], at: m.index });
    if (!hits.length && label === 'total') {
      const bare = line.match(/(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})(?!\d)\s*$/);
      if (bare) hits.push({ raw: bare[0], value: parseNumber(bare[1]), currency: '', at: bare.index });
    }
    for (const h of hits) if (Number.isFinite(h.value) && h.value > 0) found.push({ raw: h.raw.trim(), value: h.value, currency: h.currency, label, line: lineNo });
  });
  // The same amount can match as both "AED 50" and "50 AED" shapes on one line; keep one.
  return found.filter((a, i) => found.findIndex((b) => b.line === a.line && b.value === a.value) === i);
}

// The most likely amount to pay: the largest on a "total" line, else the largest overall.
export function pickTotal(amounts) {
  const totals = amounts.filter((a) => a.label === 'total');
  const pool = totals.length ? totals : amounts.filter((a) => a.label !== 'tax');
  return pool.reduce((best, a) => (!best || a.value > best.value ? a : best), null);
}

export const findEmails = (text) => [...new Set(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [])];

export const findUrls = (text) => [...new Set((text.match(/\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi) || []).map((u) => u.replace(/[.,;]+$/, '')))];

// Phone numbers: an international number with + or 00, or a local number of 8-12 digits that is
// not a date, amount or ID. Sorted out loosely, then filtered by digit count.
export function findPhones(text) {
  const t = normalizeDigits(text);
  const out = [];
  const re = /(?<![\w/-])(\+|00)?\s?\(?\d{1,4}\)?(?:[\s.-]?\d{1,4}){2,5}(?![\w/-])/g;
  let m;
  while ((m = re.exec(t))) {
    const raw = m[0].trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) continue;
    if (/^784-?\d{4}/.test(raw)) continue; // Emirates ID
    if (!m[1] && /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(raw)) continue;
    if (!m[1] && /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(raw)) continue;
    if (!m[1] && !/[\s.()-]/.test(raw) && digits.length > 11) continue; // a long bare number is an account or ID, not a phone
    out.push(raw);
  }
  return [...new Set(out)];
}

// ISO 13616 check: move the first four characters to the end, turn letters into numbers, mod 97 = 1.
export function ibanValid(iban) {
  const s = iban.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of v) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

// IBANs as printed (groups of four, with spaces). Only ones that pass the check digits are kept,
// which throws out most OCR misreads. A UAE IBAN is 23 characters.
export function findIbans(text) {
  const t = text.toUpperCase();
  const out = [];
  const re = /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{3,4}){3,8}\b/g;
  let m;
  while ((m = re.exec(t))) {
    const compact = m[0].replace(/[\s-]/g, '');
    // The match can run into the next word; try shorter prefixes until one checks out.
    for (let len = Math.min(compact.length, 34); len >= 15; len -= 1) {
      if (ibanValid(compact.slice(0, len))) {
        out.push(compact.slice(0, len));
        break;
      }
    }
  }
  return [...new Set(out)];
}

// Emirates ID: 784-YYYY-NNNNNNN-C, printed with dashes or not. Matches the pattern only.
export function findEmiratesIds(text) {
  const t = normalizeDigits(text);
  const out = [];
  const re = /(?<!\d)784[-\s]?(\d{4})[-\s]?(\d{7})[-\s]?(\d)(?!\d)/g;
  let m;
  while ((m = re.exec(t))) {
    const year = Number(m[1]);
    if (year >= 1900 && year <= 2100) out.push(`784-${m[1]}-${m[2]}-${m[3]}`);
  }
  return [...new Set(out)];
}

// A UAE tax registration number (TRN) is 15 digits starting 100, shown near "TRN" or "Tax Registration".
export function findTaxNumbers(text) {
  const t = normalizeDigits(text);
  const out = [];
  const re = /(?:TRN|tax\s*(?:registration)?\s*(?:no|number|#)?|VAT\s*(?:reg(?:istration)?)?\s*(?:no|number|#)?)[ \t.:#-]*(\d[\d \t-]{13,20}\d)/gi;
  let m;
  while ((m = re.exec(t))) {
    const digits = m[1].replace(/\D/g, '');
    if (digits.length === 15 && digits.startsWith('100')) out.push(digits);
  }
  return [...new Set(out)];
}

const REFERENCE_LABELS = /^(invoice|inv|receipt|bill|order|reference|ref|account|acct|contract|policy|customer|premises|meter|booking|confirmation|transaction|txn|document|ticket|application|file|case|licen[cs]e|permit|passport|visa|card|id|member)\b/i;

// "Label: value" lines. Labels are limited to ones that name an identifier, so ordinary sentences
// that contain a colon are left out.
export function findReferences(text) {
  const out = [];
  const seen = new Set();
  for (const line of normalizeDigits(text).split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z][A-Za-z .#/&'-]{1,32}?)\s*(?:[:#]|-\s)\s*([A-Z0-9][A-Z0-9/ -]{2,30})\s*$/i);
    if (!m) continue;
    const label = m[1].trim();
    const value = m[2].trim();
    if (!REFERENCE_LABELS.test(label) || /date|amount|total|due/i.test(label) || !/\d/.test(value)) continue;
    const key = `${label.toLowerCase()}|${value}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ label, value });
    }
  }
  return out;
}

// What kind of document this looks like, by counting telltale words. Returns { type, label } or null.
const TYPES = [
  { type: 'id', label: 'ID card', words: /emirates id|identity card|date of birth|nationality|\bdob\b|passport|resident|بطاقة|الهوية/gi },
  { type: 'bank', label: 'Bank statement', words: /statement of account|opening balance|closing balance|iban|debit|credit|available balance|account number/gi },
  { type: 'bill', label: 'Utility or service bill', words: /due date|bill date|amount due|account number|consumption|kwh|connection|premises|meter|dewa|etisalat|du\b|salik|billing period/gi },
  { type: 'invoice', label: 'Invoice', words: /invoice|tax invoice|bill to|purchase order|payment terms|net \d+|trn|qty|unit price/gi },
  { type: 'receipt', label: 'Receipt', words: /receipt|thank you|cashier|change|paid|visa|mastercard|subtotal|vat|total/gi },
];

export function guessType(text) {
  let best = null;
  for (const t of TYPES) {
    const score = (text.match(t.words) || []).length;
    if (score >= 2 && (!best || score > best.score)) best = { type: t.type, label: t.label, score };
  }
  return best && { type: best.type, label: best.label };
}

// The name of the shop, company or biller: the first line near the top that reads as a name
// (mostly letters, not a date, amount, label or contact detail).
export function guessName(text) {
  const lines = normalizeDigits(String(text || '')).split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 8);
  for (const line of lines) {
    const letters = (line.match(/\p{L}/gu) || []).length;
    if (line.length < 3 || line.length > 50 || letters < 3 || letters / line.length < 0.6) continue;
    if (/[:@]|https?:|www\./i.test(line)) continue;
    if (/^(tax\s*)?(invoice|receipt|bill|statement|cash|sales|page|date|total|vat|trn|tel|phone|customer|thank)/i.test(line)) continue;
    return line.replace(/[^\p{L}\p{N}&.,'() -]/gu, '').trim();
  }
  return '';
}

// Everything in one call. Empty groups are kept so the screen can say what was not found.
export function extractFields(text, { dateOrder = 'dmy' } = {}) {
  const clean = String(text || '');
  const amounts = findAmounts(clean);
  return {
    type: guessType(clean),
    name: guessName(clean),
    dates: findDates(clean, dateOrder),
    amounts,
    total: pickTotal(amounts),
    ibans: findIbans(clean),
    emiratesIds: findEmiratesIds(clean),
    taxNumbers: findTaxNumbers(clean),
    references: findReferences(clean),
    emails: findEmails(clean),
    phones: findPhones(clean),
    urls: findUrls(clean),
  };
}
