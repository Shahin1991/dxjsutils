import { CALCULATORS, amortizationSchedule, formatValue, parseDatedFlows, parseList, parseNumber, runCalculator, valueAt, yearsFromFirst } from './calculators';

const tidy = (n, digits) => (Math.abs(n) < 0.5 / 10 ** digits ? 0 : n); // no "-0.00"
const money = (n) => formatValue(tidy(n, 2), 'money');
const pct = (n) => formatValue(tidy(n, 2), 'pct');
const factor = (n) => n.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 6 });
const toneOf = (n) => (n >= 0 ? 'ok' : 'err');
const span = (years) => `${formatValue(years, 'num')} ${years === 1 ? 'year' : 'years'}`;
const milestones = (months) => [...new Set([1, Math.ceil(months / 2), months])];

// The first few whole years and the last one.
function yearRows(years, valueAfter) {
  const whole = Math.floor(years);
  const shown = [...new Set([1, 2, 3, whole])].filter((y) => y >= 1 && y <= whole);
  return shown.map((y) => [`After ${y} ${y === 1 ? 'year' : 'years'}`, money(valueAfter(y))]);
}

export function loanSteps(v) {
  const amount = parseNumber(v.principal, 'Loan amount');
  const rate = parseNumber(v.rate, 'Interest rate');
  const term = parseNumber(v.term, 'Term');
  const months = v.unit === 'months' ? term : term * 12;
  if (amount <= 0 || rate < 0 || months <= 0 || !Number.isInteger(months)) return null;
  const r = rate / 100 / 12;
  const { payment, rows } = amortizationSchedule(amount, rate, months);
  const [first] = rows;
  return [
    { title: 'Turn everything into months', text: 'You pay monthly, so the yearly rate is divided by 12 and the term is counted in months.', rows: [['Monthly rate', `${rate}% ÷ 12 = ${(r * 100).toFixed(4)}%`], ['Payments', String(months)]] },
    paymentStep(amount, r, months, payment),
    { title: 'The first payment', text: 'Interest is charged on what you still owe. Whatever remains of the payment reduces the loan.', rows: [['Interest', money(first.interest)], ['Off the loan', money(first.principal)], ['Still owed', money(first.balance)]] },
    { title: 'Month after month', text: 'You owe a little less each month, so less goes to interest and more comes off the loan.', rows: milestones(months).map((m) => [`Month ${m}`, `interest ${money(rows[m - 1].interest)}`, `off the loan ${money(rows[m - 1].principal)}`]) },
    { title: 'What it costs in total', text: 'All the payments together, minus what you borrowed, is the interest.', value: `${months} × ${money(payment)} = ${money(payment * months)}\nInterest: ${money(payment * months - amount)}` },
  ];
}

function paymentStep(amount, r, months, payment) {
  if (r === 0) return { title: 'Share it out', text: 'There is no interest, so the loan is simply divided by the number of payments.', value: `${money(amount)} ÷ ${months} = ${money(payment)}`, tone: 'ok' };
  const growth = ((1 + r) ** months).toFixed(4);
  return { title: 'Put your numbers in the formula', text: 'This formula finds the one equal payment that brings the loan to exactly zero at the end.', value: `payment = loan × rate ÷ (1 − 1 ÷ (1 + rate)^months)\n(1 + ${r.toFixed(6)})^${months} = ${growth}\n${money(amount)} × ${r.toFixed(6)} ÷ (1 − 1 ÷ ${growth}) = ${money(payment)}`, tone: 'ok' };
}

function flatRateSteps(v, n, result) {
  const { amount, rate, term } = n;
  const months = v.unit === 'months' ? term : term * 12;
  const years = months / 12;
  const [{ value: payment }, { value: interest }, { value: answer }] = result.rows;
  const { rows } = result.table;
  // What was owed at the start of each month, averaged. Yearly rate × this × years is exactly the interest.
  const average = rows.reduce((s, row, i) => s + (i === 0 ? amount : rows[i - 1][4]), 0) / months;
  const owed = { title: 'What you really owe along the way', text: 'Every payment hands back part of the loan, so you have the use of less and less of the money.', rows: [...milestones(months).map((m) => [`Start of month ${m}`, money(m === 1 ? amount : rows[m - 2][4])]), ['Average owed', money(average)]] };
  const time = span(years);
  if (v.direction === 'flat') {
    return [
      { title: 'Interest, the flat way', text: 'A flat rate charges interest on the whole loan for the whole term, even though you pay it back bit by bit.', value: `${money(amount)} × ${rate}% × ${time} = ${money(interest)}` },
      { title: 'The monthly payment', text: 'The loan and the interest are added together and divided equally.', value: `(${money(amount)} + ${money(interest)}) ÷ ${months} = ${money(payment)}` },
      owed,
      { title: 'The rate you are really paying', text: 'Compare the interest with the average you owed, not with the full loan. This is the rate to compare with other lenders.', value: `${money(interest)} ÷ ${money(average)} ÷ ${time} = ${pct(answer)}`, tone: 'ok' },
      { title: 'How the tool finds it', text: 'No formula gives this rate directly. The tool tries rates, higher or lower each time, until the payment on the falling balance is the same as yours.', rows: [[`At ${pct(rate)}`, `${money(amortizationSchedule(amount, rate, months).payment)} a month`], [`At ${pct(answer)}`, `${money(amortizationSchedule(amount, answer, months).payment)} a month`, 'same as yours']] },
    ];
  }
  const r = rate / 1200;
  return [
    { title: 'The monthly rate', text: 'A reducing-balance rate charges interest each month on what you still owe.', value: `${rate}% ÷ 12 = ${(r * 100).toFixed(4)}% a month` },
    { ...paymentStep(amount, r, months, payment), tone: undefined },
    owed,
    { title: 'The total interest', text: 'All the payments together, minus what you borrowed.', value: `${months} × ${money(payment)} − ${money(amount)} = ${money(interest)}` },
    { title: 'The same cost as a flat rate', text: 'A flat rate compares that interest with the full loan. It looks smaller, but you pay exactly the same.', value: `${money(interest)} ÷ ${money(amount)} ÷ ${time} = ${pct(answer)}`, tone: 'ok' },
  ];
}

function compoundSteps(v, n, result) {
  const { principal, rate, n: times, years } = n;
  const each = rate / 100 / times;
  if (years <= 0 || each <= -1) return null;
  const count = times * years;
  const growth = (1 + each) ** count;
  const [{ value: end }, { value: earned }] = result.rows;
  const simple = principal * (rate / 100) * years;
  const steps = [
    { title: 'The rate each time', text: 'The yearly rate is shared between the times interest is added in a year.', value: `${rate}% ÷ ${times} = ${(each * 100).toFixed(4)}%` },
    { title: 'How many times', text: 'Interest is added this many times altogether.', value: `${times} a year × ${span(years)} = ${formatValue(count, 'num')} times` },
    { title: 'Growth on top of growth', text: 'Each time, the balance is multiplied by 1 plus that rate. Doing it over and over is a power.', value: `(1 + ${each.toFixed(6)})^${formatValue(count, 'num')} = ${factor(growth)}\n${money(principal)} × ${factor(growth)} = ${money(end)}`, tone: 'ok' },
  ];
  if (years >= 1) steps.push({ title: 'Year by year', text: rate < 0 ? 'The balance falls by a little less each year, because there is less left to shrink.' : 'The balance grows by more each year, because interest is earned on earlier interest too.', rows: yearRows(years, (y) => principal * (1 + each) ** (times * y)) });
  steps.push({ title: 'What compounding added', text: 'Without compounding, you would earn interest on the starting amount only.', rows: [['Interest earned', money(earned)], ['Without compounding', money(simple)], ['Difference', money(earned - simple)]] });
  return steps;
}

function futureSteps(v, { amount, rate, years }, result) {
  if (years <= 0 || rate <= -100) return null;
  const g = 1 + rate / 100;
  return [
    { title: 'One year of growth', text: 'Growing by a percentage is the same as multiplying by 1 plus the rate.', value: `1 + ${rate}% = ${factor(g)}\n${money(amount)} × ${factor(g)} = ${money(amount * g)}` },
    { title: 'Repeat for every year', text: 'Each year starts from where the last one ended, so you multiply once per year.', value: `${factor(g)}^${years} = ${factor(g ** years)}`, rows: years >= 1 ? yearRows(years, (y) => amount * g ** y) : undefined },
    { title: 'The future value', text: 'Multiply the amount today by all the growth together.', value: `${money(amount)} × ${factor(g ** years)} = ${money(result.rows[0].value)}`, tone: 'ok' },
  ];
}

function presentSteps(v, { amount, rate, years }, result) {
  if (years <= 0 || rate <= -100) return null;
  const g = 1 + rate / 100;
  const answer = result.rows[0].value;
  return [
    { title: 'What a year is worth', text: 'Money you have now could grow at this rate, so money that comes later is worth less today.', value: `1 today becomes ${factor(g)} in a year` },
    { title: 'All the years together', text: 'Multiply once for each year you have to wait.', value: `${factor(g)}^${years} = ${factor(g ** years)}` },
    { title: 'Bring it back to today', text: 'Growing multiplies, so going back in time divides.', value: `${money(amount)} ÷ ${factor(g ** years)} = ${money(answer)}`, tone: 'ok' },
    { title: 'Check it forwards', text: 'Put that much aside today at the same rate and you reach the future amount.', value: `${money(answer)} × ${factor(g ** years)} ≈ ${money(amount)}` },
  ];
}

function npvSteps(v, { rate, initial }, result) {
  if (rate <= -100) return null;
  const flows = parseList(v.flows, 'Cash flows');
  const g = 1 + rate / 100;
  const today = flows.map((f, i) => f / g ** (i + 1));
  const sum = today.reduce((a, b) => a + b, 0);
  const [{ value: npv }, , { value: index }] = result.rows;
  const verdict = npv > 0 ? 'Above zero: it earns more than your discount rate.' : npv < 0 ? 'Below zero: you would do better earning your discount rate elsewhere.' : 'Exactly zero: it earns just your discount rate.';
  const steps = [
    { title: 'Shrink each payment to today’s money', text: `Money that comes later is worth less now. Divide by ${factor(g)} once for every period you wait.`, rows: flows.map((f, i) => [`Period ${i + 1}`, `${money(f)} ÷ ${factor(g ** (i + 1))}`, `= ${money(today[i])}`]) },
    { title: 'Add them up', text: 'This is what all the future payments are worth today.', value: money(sum) },
    { title: 'Include what you put in', text: `The first amount is paid now, so it is not shrunk. ${verdict}`, value: `${money(initial)} + ${money(sum)} = ${money(npv)}`, tone: toneOf(npv) },
  ];
  if (initial !== 0) steps.push({ title: 'Profitability index', text: 'What you get back in today’s money for each 1 you put in.', value: `${money(sum)} ÷ ${money(Math.abs(initial))} = ${formatValue(index, 'x')}` });
  return steps;
}

// IRR and XIRR ask the same question; only the waiting times differ.
function returnSteps(amounts, times, labels, result, start) {
  const answer = result.rows[0].value;
  const r = answer / 100;
  const tries = [...new Set([0, (1 + r) * 0.95 - 1, r, (1 + r) * 1.05 - 1])].sort((a, b) => a - b);
  return [
    start,
    { title: 'Try some rates', text: 'Shrink every amount back to the first day and add them up. The return is the rate where the total is exactly zero, and the tool narrows it down by trying.', rows: tries.map((t) => [`At ${pct(t * 100)}`, `total ${money(valueAt(t, amounts, times))}`, ...(t === r ? ['← zero'] : [''])]) },
    { title: 'Check it', text: 'At that rate, this is what each amount is worth on the first day.', rows: amounts.map((a, i) => [labels[i], `${money(a)} ÷ ${factor((1 + r) ** times[i])}`, `= ${money(a / (1 + r) ** times[i])}`]) },
    { title: 'The return', text: `Those amounts cancel out, so the money earned this rate each ${start.per}.${result.rows.length > 1 ? ' Another rate also gives zero here, because the flows change direction more than once. Compare NPVs instead.' : ''}`, value: pct(answer), tone: toneOf(answer) },
  ];
}

function irrSteps(v, { initial }, result) {
  const amounts = [initial, ...parseList(v.flows, 'Cash flows')];
  const labels = amounts.map((_, i) => (i === 0 ? 'Start' : `Period ${i}`));
  return returnSteps(amounts, amounts.map((_, i) => i), labels, result, { per: 'period', title: 'Money in and money out', text: 'Without counting time, this is simply what is left over. IRR asks what rate per period that amounts to.', rows: [...amounts.map((a, i) => [labels[i], money(a)]), ['Left over', money(amounts.reduce((a, b) => a + b, 0))]] });
}

function xirrSteps(v, n, result) {
  const { amounts, dates } = parseDatedFlows(v.flows);
  const times = yearsFromFirst(dates);
  const labels = String(v.flows).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.slice(0, 10));
  return returnSteps(amounts, times, labels, result, { per: 'year', title: 'How long each amount waits', text: 'Count the days from the earliest date, then divide by 365 to get years, as Excel does.', rows: amounts.map((a, i) => [labels[i], money(a), `${Math.round(times[i] * 365)} days = ${times[i].toFixed(3)} years`]) });
}

function roiSteps(v, n, result) {
  const cost = Math.abs(n.cost);
  const [{ value: roi }, { value: profit }] = result.rows;
  return [
    { title: 'Profit or loss', text: 'What you received, minus what you put in.', value: `${money(n.earnings)} − ${money(cost)} = ${money(profit)}` },
    { title: 'Compare it with what you put in', text: 'Divide by the amount invested, then multiply by 100 for a percentage.', value: `${money(profit)} ÷ ${money(cost)} × 100 = ${pct(roi)}`, tone: toneOf(roi) },
    { title: 'What it leaves out', text: 'ROI ignores time: the same figure over one year or ten looks equal. Use CAGR or IRR when time matters.', value: `Every 100 you put in came back as ${money(100 + roi)}` },
  ];
}

function paybackSteps(v, { initial }, result) {
  const flows = parseList(v.flows, 'Cash flows');
  const years = result.rows[0].value;
  const answer = formatValue(years, 'years');
  const cost = -initial;
  if (flows.length === 1) {
    return [
      { title: 'What has to come back', text: 'You are paid back when the money coming in adds up to this.', value: money(cost) },
      { title: 'What comes in each year', text: 'You entered one number, so the same amount arrives every year.', value: money(flows[0]) },
      { title: 'Divide', text: 'How many of those yearly amounts fit into the cost.', value: `${money(cost)} ÷ ${money(flows[0])} = ${answer}`, tone: 'ok' },
    ];
  }
  const full = Math.ceil(years) - 1; // years that end with something still to come back
  let left = cost;
  const rows = [];
  for (let i = 0; i <= full; i += 1) {
    const before = left;
    left -= flows[i];
    rows.push([`Year ${i + 1}`, `${money(before)} − ${money(flows[i])}`, i === full ? 'paid back' : `${money(left)} still to come`]);
    if (i === full) left = before;
  }
  return [
    { title: 'What has to come back', text: 'You are paid back when the money coming in adds up to this.', value: money(cost) },
    { title: 'Take off each year’s money', text: 'Keep subtracting until nothing is left.', rows },
    { title: 'Part of the last year', text: `Only some of year ${full + 1}’s money is needed. This assumes it arrives evenly through the year.`, value: `${money(left)} ÷ ${money(flows[full])} = ${formatValue(left / flows[full], 'money')} of a year` },
    { title: 'The payback period', text: 'Add the full years and the part year. Money after this point, and the time value of money, are not counted.', value: `${full} + ${formatValue(left / flows[full], 'money')} = ${answer}`, tone: 'ok' },
  ];
}

function cagrSteps(v, { start, end, years }, result) {
  const g = (end / start) ** (1 / years);
  const answer = result.rows[0].value;
  const steps = [
    { title: 'Growth over the whole time', text: 'Divide the end by the beginning.', value: `${money(end)} ÷ ${money(start)} = ${factor(end / start)}` },
    { title: 'Share it between the years', text: 'Growth multiplies, so you cannot just divide by the years. You need the number that gives the total when multiplied by itself once per year.', value: `${factor(end / start)}^(1 ÷ ${years}) = ${factor(g)}` },
    { title: 'Turn it into a percentage', text: 'Take away 1 and multiply by 100.', value: `(${factor(g)} − 1) × 100 = ${pct(answer)}`, tone: toneOf(answer) },
  ];
  if (years >= 1) steps.push({ title: 'Check it', text: 'Growing at exactly this rate each year takes you from the beginning value to the end. Real years go up and down; this is the steady equivalent.', rows: yearRows(years, (y) => start * g ** y) });
  return steps;
}

function doublingSteps(v, { rate }, result) {
  const years = result.rows[0].value;
  const exact = Math.log(2) / Math.log(1 + rate / 100);
  return [
    { title: 'Divide 72 by the rate', text: 'A shortcut you can do in your head. Use the rate as a plain number, without the % sign.', value: `72 ÷ ${rate} = ${formatValue(years, 'years')}`, tone: 'ok' },
    { title: 'Why 72', text: 'The exact number is close to 69, a little more at everyday rates. 72 is near enough and divides easily by 2, 3, 4, 6, 8, 9 and 12.', value: `Exact time at ${rate}%: ${formatValue(exact, 'years')}` },
    { title: 'Check it', text: 'What 100 grows to in the time the shortcut gives. It should be about 200; the shortcut works best between about 4% and 15%.', value: `100 × ${factor(1 + rate / 100)}^${formatValue(years, 'money')} = ${money(100 * (1 + rate / 100) ** years)}` },
  ];
}

function inflationSteps(v, { ret, infl }, result) {
  if (infl <= -100) return null;
  const answer = result.rows[0].value;
  return [
    { title: 'Your money after a year', text: 'Imagine you invest 100.', value: `100 + ${ret}% = ${money(100 + ret)}` },
    { title: 'Prices after a year', text: 'Things that cost 100 today cost this much a year later.', value: `100 + ${infl}% = ${money(100 + infl)}` },
    { title: 'What your money really buys', text: 'Divide the two to see how much more, or less, you can buy than before.', value: `${money(100 + ret)} ÷ ${money(100 + infl)} = ${factor((100 + ret) / (100 + infl))}\nReal return: ${pct(answer)}`, tone: toneOf(answer) },
    { title: 'Why not just subtract?', text: 'Subtracting is a quick estimate, but your gain is also worth less after prices rise.', value: `${ret} − ${infl} = ${pct(ret - infl)}, compared with ${pct(answer)}` },
  ];
}

function waccSteps(v, { equity, debt, ke, kd, tax }, result) {
  const total = equity + debt;
  const after = kd * (1 - tax / 100);
  const share = (x) => (x / total) * 100;
  return [
    { title: 'Where the money comes from', text: 'Add the two sources together and see what share each one provides.', rows: [['Equity', `${money(equity)} ÷ ${money(total)}`, pct(share(equity))], ['Debt', `${money(debt)} ÷ ${money(total)}`, pct(share(debt))]] },
    { title: 'What debt really costs', text: 'Interest reduces the company’s tax bill, so the tax saved comes off the cost.', value: `${kd}% × (1 − ${tax}%) = ${pct(after)}` },
    { title: 'Weigh each cost by its share', text: 'The bigger source counts for more.', rows: [['Equity', `${pct(share(equity))} × ${ke}%`, `= ${pct((share(equity) * ke) / 100)}`], ['Debt', `${pct(share(debt))} × ${pct(after)}`, `= ${pct((share(debt) * after) / 100)}`]] },
    { title: 'Add them together', text: 'On average, the company pays this much a year for its money. A project should earn more than this to be worthwhile.', value: `${pct((share(equity) * ke) / 100)} + ${pct((share(debt) * after) / 100)} = ${pct(result.rows[0].value)}`, tone: 'ok' },
  ];
}

function leverageSteps(v, { liab, debt, income }, result) {
  const answer = formatValue(result.rows[0].value, 'x');
  return [
    { title: 'Everything owed', text: 'Add the liabilities and the debts. If a debt is already part of your liabilities, enter it only once.', value: `${money(liab)} + ${money(debt)} = ${money(liab + debt)}` },
    { title: 'Compare it with income', text: 'Divide what is owed by what comes in.', value: `${money(liab + debt)} ÷ ${money(income)} = ${answer}`, tone: 'ok' },
    { title: 'What it means', text: 'The lower the figure, the easier the debts are to carry.', value: `For every 1 of income, ${money(result.rows[0].value)} is owed` },
  ];
}

const STEPS = {
  loan: loanSteps, 'flat-rate': flatRateSteps, compound: compoundSteps, fv: futureSteps, pv: presentSteps, npv: npvSteps, irr: irrSteps, xirr: xirrSteps,
  roi: roiSteps, payback: paybackSteps, cagr: cagrSteps, rule72: doublingSteps, inflation: inflationSteps, wacc: waccSteps, leverage: leverageSteps,
};

// Steps for any of the calculators, or null when it has no answer to explain.
export function financeSteps(id, v) {
  const calc = CALCULATORS.find((c) => c.id === id);
  const result = runCalculator(calc, v);
  if (result.error || !Number.isFinite(result.rows[0].value)) return null;
  const numbers = Object.fromEntries(calc.fields.filter((f) => !f.kind).map((f) => [f.key, parseNumber(v[f.key], f.label)]));
  return STEPS[id](v, numbers, result);
}
