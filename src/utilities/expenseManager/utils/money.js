// Money is stored as whole minor units (fils, cents) so totals never pick up floating-point drift.
export const CURRENCIES = ['AED', 'USD', 'EUR', 'GBP', 'INR', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'PKR', 'PHP', 'EGP', 'CAD', 'AUD', 'NZD', 'CHF', 'SGD', 'JPY', 'CNY', 'ZAR', 'TRY'];

const MAX_MINOR = 1e12;
const digitCache = {};

// Decimal places a currency uses: 2 for AED, 3 for KWD, 0 for JPY.
export function minorDigits(currency) {
  if (digitCache[currency] === undefined) {
    digitCache[currency] = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
  }
  return digitCache[currency];
}

// Parses what people type ("1,250.50") without going through a float. Returns { value } or { error }.
export function parseMoney(text, currency) {
  const raw = String(text ?? '').trim();
  if (!raw) return { error: 'Enter an amount.' };
  const clean = /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(raw) ? raw.replace(/,/g, '') : raw;
  const m = /^(\d*)(?:\.(\d*))?$/.exec(clean);
  if (!m || (!m[1] && !m[2])) return { error: 'Enter the amount as a number, like 1250.50.' };
  const digits = minorDigits(currency);
  const fraction = m[2] || '';
  if (fraction.length > digits) {
    return { error: digits === 0 ? `${currency} amounts have no decimals.` : `${currency} amounts have at most ${digits} decimals.` };
  }
  const value = Number(`${m[1] || '0'}${fraction.padEnd(digits, '0')}`);
  if (value > MAX_MINOR) return { error: 'That amount is too large.' };
  return { value };
}

// "1250.50": plain decimal text for form fields and CSV.
export function moneyToInput(minor, currency) {
  const digits = minorDigits(currency);
  const sign = minor < 0 ? '-' : '';
  const text = String(Math.abs(minor)).padStart(digits + 1, '0');
  if (digits === 0) return sign + text;
  return `${sign}${text.slice(0, -digits)}.${text.slice(-digits)}`;
}

export function formatMoney(minor, currency) {
  const digits = minorDigits(currency);
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'code' }).format(minor / 10 ** digits);
}

// Divides an amount by weights so the parts always add back up exactly (largest remainder method).
export function allocate(amount, ids, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  const parts = ids.map((id, i) => {
    const exact = (amount * weights[i]) / total;
    return { id, value: Math.floor(exact), rest: exact - Math.floor(exact), order: i };
  });
  let left = amount - parts.reduce((sum, p) => sum + p.value, 0);
  const byRest = parts.filter((p) => weights[p.order] > 0).sort((a, b) => b.rest - a.rest || a.order - b.order);
  for (let i = 0; left > 0; i = (i + 1) % byRest.length, left -= 1) byRest[i].value += 1;
  const shares = {};
  parts.forEach((p) => {
    if (p.value > 0) shares[p.id] = p.value;
  });
  return shares;
}

function parseWeight(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return 0;
  return /^\d*\.?\d+$|^\d+\.$/.test(raw) ? Number(raw) : NaN;
}

// Works out who owes what for an expense. Returns { shares } or { error }.
export function splitAmount(amount, currency, mode, participants, values = {}) {
  if (!participants.length) return { error: 'Pick at least one person to split with.' };
  if (mode === 'equal') return { shares: allocate(amount, participants, participants.map(() => 1)) };

  if (mode === 'exact') {
    const shares = {};
    let sum = 0;
    for (const id of participants) {
      const blank = !String(values[id] ?? '').trim();
      const parsed = blank ? { value: 0 } : parseMoney(values[id], currency);
      if (parsed.error) return { error: parsed.error };
      if (parsed.value > 0) shares[id] = parsed.value;
      sum += parsed.value;
    }
    if (sum !== amount) {
      const gap = amount - sum;
      return { error: gap > 0 ? `${formatMoney(gap, currency)} is still unassigned.` : `The amounts are ${formatMoney(-gap, currency)} over the total.` };
    }
    return { shares };
  }

  const weights = participants.map((id) => parseWeight(values[id]));
  if (weights.some(Number.isNaN)) return { error: mode === 'percent' ? 'Percentages must be numbers.' : 'Shares must be numbers.' };
  const total = weights.reduce((a, b) => a + b, 0);
  if (mode === 'percent' && Math.abs(total - 100) > 1e-6) {
    return { error: `The percentages add up to ${Number(total.toFixed(4))}%, not 100%.` };
  }
  if (total <= 0) return { error: 'Give at least one person a share.' };
  return { shares: allocate(amount, participants, weights) };
}
