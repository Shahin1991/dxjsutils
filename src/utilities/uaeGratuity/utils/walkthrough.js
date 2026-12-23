import { CAP_MONTHS, FIRST_TIER_DAYS, FIRST_TIER_YEARS, LATER_DAYS, calculateGratuity, formatAed } from './gratuity';

const num = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function gratuitySteps(inputs) {
  const r = calculateGratuity(inputs);
  if (r.error) return null;
  const first = r.years.filter((y) => y.n <= FIRST_TIER_YEARS);
  const later = r.years.filter((y) => y.n > FIRST_TIER_YEARS);
  const yearRow = (y) => [`Year ${y.n}`, y.full ? `${y.rate} days` : `${y.rate} days × ${num(y.share * 100)}% = ${num(y.payDays)} days`, `× ${formatAed(Math.round(r.dayPay * 100))} = ${formatAed(y.amount)}`];
  const service = { title: 'Count the days of service', text: 'Count from the first day to the last, including both. Days of unpaid absence do not count.', value: `${num(r.servedDays)} days − ${num(r.unpaid)} unpaid = ${num(r.countedDays)} days\n${r.fullYears} full year${r.fullYears === 1 ? '' : 's'} and ${r.extraDays} day${r.extraDays === 1 ? '' : 's'}` };
  if (!r.eligible) return [service, { title: 'Is it at least one year?', text: 'The law asks for one full year of service first. This is less, so no gratuity is due.', value: formatAed(0), tone: 'err' }];
  return [
    service,
    { title: 'Work out one day’s pay', text: `Only the basic salary is used. You chose: ${r.dayBasis}.`, value: `${num(r.basic)} → ${formatAed(Math.round(r.dayPay * 100))} a day` },
    { title: 'The first five years', text: `Each of the first ${FIRST_TIER_YEARS} years earns ${FIRST_TIER_DAYS} days’ pay. Part of a year earns that part.`, rows: first.map(yearRow) },
    ...(later.length ? [{ title: 'The years after that', text: `From year ${FIRST_TIER_YEARS + 1}, each year earns ${LATER_DAYS} days’ pay.`, rows: later.map(yearRow) }] : []),
    { title: 'Add the years together', text: `Altogether that is ${num(r.payDays)} days’ pay.`, value: formatAed(r.uncapped) },
    {
      title: 'Check the limit',
      text: r.capped ? 'The total cannot be more than two years’ total pay. Yours is, so it comes down to the limit.' : 'The total cannot be more than two years’ total pay. Yours is below that, so nothing changes.',
      value: `Limit: ${num(r.total)} × ${CAP_MONTHS} months = ${formatAed(r.cap)}\nGratuity: ${formatAed(r.amount)}`,
      tone: 'ok',
    },
  ];
}
