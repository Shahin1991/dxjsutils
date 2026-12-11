// Turns what the Document Reader found into a draft for another tool. A draft only fills in a
// form: the person checks it and saves it themselves. Pure functions, no DOM.
import { CURRENCIES, minorDigits } from '../../expenseManager/utils/money';

// The amount as form text with the currency's own number of decimals ("11.03", "1250", "1.500").
function amountText(value, currency) {
  return Number.isFinite(value) ? value.toFixed(minorDigits(CURRENCIES.includes(currency) ? currency : 'AED')) : '';
}

const references = (f) => f.references.map((r) => `${r.label}: ${r.value}`).join('\n');

// A bill or renewal for Due Dates. Needs a date. The date chosen is the one labelled due, then
// expiry, then the latest date found (a bill's due date is usually its last date).
// Returns null when there is no date to track.
export function dueDatesDraft(f) {
  if (!f.dates.length) return null;
  const pick = f.dates.find((d) => d.label === 'due') || f.dates.find((d) => d.label === 'expiry')
    || [...f.dates].sort((a, b) => b.iso.localeCompare(a.iso))[0];
  const renewal = pick.label === 'expiry' || (f.type?.type === 'id' && pick.label !== 'due');
  const currency = f.total?.currency;
  return {
    kind: renewal ? 'renewal' : 'bill',
    name: f.name || (renewal ? f.type?.label || '' : ''),
    amount: !renewal && f.total ? amountText(f.total.value, currency) : '',
    currency: CURRENCIES.includes(currency) ? currency : '',
    date: pick.iso,
    notes: references(f),
  };
}

// An expense for Expense Manager. Needs a total. The date is the one labelled as the issue date,
// else the first date found; with no date the form keeps today.
// Returns null when there is no total.
export function expenseDraft(f) {
  if (!f.total) return null;
  const date = f.dates.find((d) => d.label === 'issue') || f.dates.find((d) => d.label !== 'due' && d.label !== 'expiry') || f.dates[0];
  const currency = f.total.currency;
  return {
    description: f.name || f.type?.label || '',
    amount: amountText(f.total.value, currency),
    currency: CURRENCIES.includes(currency) ? currency : '',
    date: date?.iso || '',
    notes: references(f),
  };
}
