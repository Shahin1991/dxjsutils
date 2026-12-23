import { amortizationSchedule, formatValue, parseNumber } from './calculators';

const money = (n) => formatValue(n, 'money');

// Only the loan calculator has a walkthrough.
export function loanSteps(v) {
  const amount = parseNumber(v.principal, 'Loan amount');
  const rate = parseNumber(v.rate, 'Interest rate');
  const term = parseNumber(v.term, 'Term');
  const months = v.unit === 'months' ? term : term * 12;
  if (amount <= 0 || rate < 0 || months <= 0 || !Number.isInteger(months)) return null;
  const r = rate / 100 / 12;
  const { payment, rows } = amortizationSchedule(amount, rate, months);
  const [first] = rows;
  const growth = (1 + r) ** months;
  return [
    { title: 'Turn everything into months', text: 'You pay monthly, so the yearly rate is divided by 12 and the term is counted in months.', rows: [['Monthly rate', `${rate}% ÷ 12 = ${(r * 100).toFixed(4)}%`], ['Payments', String(months)]] },
    r === 0
      ? { title: 'Share it out', text: 'There is no interest, so the loan is simply divided by the number of payments.', value: `${money(amount)} ÷ ${months} = ${money(payment)}`, tone: 'ok' }
      : { title: 'Put your numbers in the formula', text: 'This formula finds the one equal payment that brings the loan to exactly zero at the end.', value: `payment = loan × rate ÷ (1 − 1 ÷ (1 + rate)^months)\n(1 + ${r.toFixed(6)})^${months} = ${growth.toFixed(4)}\n${money(amount)} × ${r.toFixed(6)} ÷ (1 − 1 ÷ ${growth.toFixed(4)}) = ${money(payment)}`, tone: 'ok' },
    { title: 'The first payment', text: 'Interest is charged on what you still owe. Whatever remains of the payment reduces the loan.', rows: [['Interest', money(first.interest)], ['Off the loan', money(first.principal)], ['Still owed', money(first.balance)]] },
    { title: 'Month after month', text: 'You owe a little less each month, so less goes to interest and more comes off the loan.', rows: [...new Set([1, Math.ceil(months / 2), months])].map((m) => [`Month ${m}`, `interest ${money(rows[m - 1].interest)}`, `off the loan ${money(rows[m - 1].principal)}`]) },
    { title: 'What it costs in total', text: 'All the payments together, minus what you borrowed, is the interest.', value: `${months} × ${money(payment)} = ${money(payment * months)}\nInterest: ${money(payment * months - amount)}` },
  ];
}
