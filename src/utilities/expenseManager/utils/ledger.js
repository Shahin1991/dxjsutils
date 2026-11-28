import { CURRENCIES, formatMoney, moneyToInput, parseMoney, splitAmount } from './money';

// One person's books, from their point of view. Other people are just names: nobody else logs in.
//
// Outside a group, debts run directly between you and each person. Inside a group everyone shares one
// pot: each member has a single net balance and the settle-up plan says who pays whom. Keeping groups
// as pots means a "fewest payments" transfer between two other members can never leave stale debts
// on your side.
export const ME = 'me';
export const VERSION = 1;
export const CATEGORIES = ['Food & dining', 'Groceries', 'Transport', 'Travel', 'Housing', 'Utilities', 'Shopping', 'Entertainment', 'Health', 'Education', 'Gifts', 'Other'];
export const SPLIT_MODES = [
  { id: 'equal', label: 'Equally' },
  { id: 'exact', label: 'Exact amounts' },
  { id: 'percent', label: 'Percentages' },
  { id: 'shares', label: 'Shares' },
];

export const emptyState = () => ({ version: VERSION, currency: 'AED', people: [], groups: [], entries: [] });

export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// Local calendar date. toISOString would give yesterday's date before 4am in Dubai.
export function today(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export const nameOf = (state, id) => (id === ME ? 'You' : state.people.find((p) => p.id === id)?.name ?? 'Unknown');
export const groupOf = (state, id) => state.groups.find((g) => g.id === id);

const bump = (obj, key, n) => {
  obj[key] = (obj[key] || 0) + n;
};

/* ---------- Balances ---------- */

// How an entry changes what each person owes you, for entries outside a group. Positive: they owe you more.
export function directEffects(e) {
  if (e.groupId) return {};
  const out = {};
  if (e.kind === 'expense') {
    if (e.paidBy === ME) Object.entries(e.shares).forEach(([id, n]) => id !== ME && bump(out, id, n));
    else if (e.shares[ME]) bump(out, e.paidBy, -e.shares[ME]);
  } else if (e.kind === 'loan') {
    if (e.lender === ME) bump(out, e.borrower, e.amount);
    else bump(out, e.lender, -e.amount);
  } else if (e.kind === 'payment') {
    if (e.from === ME) bump(out, e.to, e.amount);
    else bump(out, e.from, -e.amount);
  }
  return out;
}

// How an entry changes your overall net position. Positive: you are owed more, or owe less.
export function entryImpact(e) {
  if (e.kind === 'expense') return (e.paidBy === ME ? e.amount : 0) - (e.shares[ME] || 0);
  if (e.kind === 'loan') return e.lender === ME ? e.amount : -e.amount;
  return (e.from === ME ? e.amount : 0) - (e.to === ME ? e.amount : 0);
}

// { personId: { AED: 5000 } }, positive when they owe you. Settled currencies are dropped.
export function directBalances(state) {
  const out = Object.fromEntries(state.people.map((p) => [p.id, {}]));
  state.entries.forEach((e) => {
    Object.entries(directEffects(e)).forEach(([id, n]) => {
      if (out[id]) bump(out[id], e.currency, n);
    });
  });
  Object.values(out).forEach((byCur) => {
    Object.keys(byCur).forEach((c) => {
      if (byCur[c] === 0) delete byCur[c];
    });
  });
  return out;
}

// { AED: { memberId: { paid, share, net } } } for one group. Net is positive when the member is owed.
export function groupSummary(state, groupId) {
  const group = groupOf(state, groupId);
  const out = {};
  const row = (cur, id) => {
    if (!out[cur]) out[cur] = Object.fromEntries(group.members.map((m) => [m, { paid: 0, share: 0, net: 0 }]));
    return out[cur][id];
  };
  state.entries.filter((e) => e.groupId === groupId).forEach((e) => {
    if (e.kind === 'expense') {
      const payer = row(e.currency, e.paidBy);
      payer.paid += e.amount;
      payer.net += e.amount;
      Object.entries(e.shares).forEach(([id, n]) => {
        const member = row(e.currency, id);
        member.share += n;
        member.net -= n;
      });
    } else if (e.kind === 'payment') {
      row(e.currency, e.from).net += e.amount;
      row(e.currency, e.to).net -= e.amount;
    }
  });
  return out;
}

// Turns net balances into a short list of payments: largest debtor pays largest creditor.
export function settlePlan(nets) {
  const pick = (test, abs) => Object.entries(nets)
    .filter(([, n]) => test(n))
    .map(([id, n]) => ({ id, left: abs(n) }))
    .sort((a, b) => b.left - a.left);
  const debtors = pick((n) => n < 0, (n) => -n);
  const creditors = pick((n) => n > 0, (n) => n);
  const plan = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const amount = Math.min(debtors[d].left, creditors[c].left);
    plan.push({ from: debtors[d].id, to: creditors[c].id, amount });
    debtors[d].left -= amount;
    creditors[c].left -= amount;
    if (debtors[d].left === 0) d += 1;
    if (creditors[c].left === 0) c += 1;
  }
  return plan;
}

// { AED: 5000 }: your net in one group, settled currencies dropped.
export function myGroupNet(state, groupId) {
  const out = {};
  Object.entries(groupSummary(state, groupId)).forEach(([cur, rows]) => {
    if (rows[ME]?.net) out[cur] = rows[ME].net;
  });
  return out;
}

// { AED: { owed, owe } } across direct balances and every group.
export function totals(state) {
  const out = {};
  const add = (byCur) => Object.entries(byCur).forEach(([cur, n]) => {
    if (!out[cur]) out[cur] = { owed: 0, owe: 0 };
    if (n > 0) out[cur].owed += n;
    else out[cur].owe -= n;
  });
  Object.values(directBalances(state)).forEach(add);
  state.groups.forEach((g) => add(myGroupNet(state, g.id)));
  return out;
}

/* ---------- Spending: your share of each expense, whoever paid. Loans and repayments are not spending. ---------- */

export function spendingByMonth(entries, currency) {
  const out = {};
  entries.forEach((e) => {
    if (e.kind === 'expense' && e.currency === currency && e.shares[ME]) bump(out, e.date.slice(0, 7), e.shares[ME]);
  });
  return out;
}

export function spendingByCategory(entries, currency, month) {
  const out = {};
  entries.forEach((e) => {
    if (e.kind === 'expense' && e.currency === currency && e.shares[ME] && e.date.startsWith(month)) bump(out, e.category, e.shares[ME]);
  });
  return Object.entries(out).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

/* ---------- Budgets: a monthly cap per category, in minor units. Optional; older data has none. ---------- */

// { Groceries: 150000 } for one currency.
export const budgetsFor = (state, currency) => state.budgets?.[currency] || {};

// Replaces one currency's budgets. Categories with no amount (or zero) have no budget.
export function setBudgets(state, currency, caps) {
  const clean = Object.fromEntries(Object.entries(caps).filter(([c, n]) => CATEGORIES.includes(c) && Number.isSafeInteger(n) && n > 0));
  const budgets = { ...(state.budgets || {}) };
  if (Object.keys(clean).length) budgets[currency] = clean;
  else delete budgets[currency];
  const next = { ...state, budgets };
  if (!Object.keys(budgets).length) delete next.budgets;
  return next;
}

// One row per budgeted category for a month, in category order: { category, spent, budget, left }.
export function budgetProgress(state, currency, month) {
  const caps = budgetsFor(state, currency);
  const spent = Object.fromEntries(spendingByCategory(state.entries, currency, month).map((r) => [r.category, r.amount]));
  return CATEGORIES.filter((c) => caps[c]).map((category) => {
    const used = spent[category] || 0;
    return { category, spent: used, budget: caps[category], left: caps[category] - used };
  });
}

// Your spending per month and category as CSV for Chart Maker: Month, then one column per category,
// biggest first. Beyond `maxSeries` columns the smallest are added together.
export function spendingChartCsv(entries, currency, months, maxSeries = 8) {
  const byMonth = {};
  const totalByCat = {};
  entries.forEach((e) => {
    const month = e.date.slice(0, 7);
    if (e.kind !== 'expense' || e.currency !== currency || !e.shares[ME] || !months.includes(month)) return;
    byMonth[month] = byMonth[month] || {};
    bump(byMonth[month], e.category, e.shares[ME]);
    bump(totalByCat, e.category, e.shares[ME]);
  });
  let cats = Object.keys(totalByCat).sort((a, b) => totalByCat[b] - totalByCat[a]);
  const REST = 'Everything else';
  const rest = cats.length > maxSeries ? cats.slice(maxSeries - 1) : [];
  if (rest.length) cats = [...cats.slice(0, maxSeries - 1), REST];
  const value = (month, cat) => {
    const row = byMonth[month] || {};
    const n = cat === REST ? rest.reduce((sum, c) => sum + (row[c] || 0), 0) : row[cat] || 0;
    return moneyToInput(n, currency);
  };
  const cell = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [['Month', ...cats], ...months.map((m) => [m, ...cats.map((c) => value(m, c))])].map((r) => r.map(cell).join(',')).join('\n');
}

export function usedCurrencies(state) {
  const set = new Set(state.entries.map((e) => e.currency));
  return set.size ? CURRENCIES.filter((c) => set.has(c)) : [state.currency];
}

/* ---------- Lists ---------- */

export const sortEntries = (entries) => [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

export function entryPeople(e) {
  if (e.kind === 'expense') return [e.paidBy, ...Object.keys(e.shares)];
  if (e.kind === 'loan') return [e.lender, e.borrower];
  return [e.from, e.to];
}

export function filterEntries(entries, { q = '', kind = '', person = '', group = '', category = '', month = '' } = {}) {
  const needle = q.trim().toLowerCase();
  return entries.filter((e) => (!kind || e.kind === kind)
    && (!person || entryPeople(e).includes(person))
    && (!group || e.groupId === group)
    && (!category || e.category === category)
    && (!month || e.date.startsWith(month))
    && (!needle || `${e.description} ${e.notes || ''}`.toLowerCase().includes(needle)));
}

// Direct entries with one person, newest first, with the balance after each one.
export function personLedger(state, personId) {
  const running = {};
  const rows = [...state.entries]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((entry) => ({ entry, effect: directEffects(entry)[personId] || 0 }))
    .filter((r) => r.effect !== 0)
    .map((r) => {
      bump(running, r.entry.currency, r.effect);
      return { ...r, balance: running[r.entry.currency] };
    });
  return rows.reverse();
}

// Totals by type for the person page: { AED: { lent, borrowed } }.
export function loanTotals(state, personId) {
  const out = {};
  state.entries.forEach((e) => {
    if (e.kind !== 'loan' || (e.lender !== personId && e.borrower !== personId)) return;
    if (!out[e.currency]) out[e.currency] = { lent: 0, borrowed: 0 };
    out[e.currency][e.lender === ME ? 'lent' : 'borrowed'] += e.amount;
  });
  return out;
}

// One plain sentence about who did what, for a list row.
export function describeEntry(state, e) {
  const name = (id) => nameOf(state, id);
  const amount = formatMoney(e.amount, e.currency);
  if (e.kind === 'loan') return e.lender === ME ? `You lent ${name(e.borrower)} ${amount}` : `${name(e.lender)} lent you ${amount}`;
  if (e.kind === 'payment') {
    if (e.from === ME) return `You paid ${name(e.to)} ${amount}`;
    if (e.to === ME) return `${name(e.from)} paid you ${amount}`;
    return `${name(e.from)} paid ${name(e.to)} ${amount}`;
  }
  const people = Object.keys(e.shares);
  if (e.paidBy === ME && people.length === 1 && people[0] === ME) return `${amount}, just you`;
  const payer = e.paidBy === ME ? 'You' : name(e.paidBy);
  if (people.length === 1) return `${payer} paid ${amount} for ${people[0] === ME ? 'you' : name(people[0])}`;
  return `${payer} paid ${amount}, split between ${people.length} people`;
}

/* ---------- Changes. Each returns { state } or { error } and never mutates its input. ---------- */

function cleanName(state, name, ignoreId) {
  const clean = String(name ?? '').trim();
  if (!clean) return { error: 'Enter a name.' };
  if (clean.toLowerCase() === 'you' || clean.toLowerCase() === 'me') return { error: '"You" is already in every list. Use a different name.' };
  if (state.people.some((p) => p.id !== ignoreId && p.name.toLowerCase() === clean.toLowerCase())) return { error: `${clean} is already in your people.` };
  return { name: clean };
}

export function addPerson(state, name) {
  const { name: clean, error } = cleanName(state, name);
  if (error) return { error };
  const person = { id: newId('p'), name: clean };
  return { state: { ...state, people: [...state.people, person] }, id: person.id };
}

export function renamePerson(state, id, name) {
  const { name: clean, error } = cleanName(state, name, id);
  if (error) return { error };
  return { state: { ...state, people: state.people.map((p) => (p.id === id ? { ...p, name: clean } : p)) } };
}

export function removePerson(state, id) {
  const count = state.entries.filter((e) => entryPeople(e).includes(id)).length;
  if (count) return { error: `${nameOf(state, id)} is on ${count} ${count === 1 ? 'entry' : 'entries'}. Delete those first.` };
  return {
    state: {
      ...state,
      people: state.people.filter((p) => p.id !== id),
      groups: state.groups.map((g) => ({ ...g, members: g.members.filter((m) => m !== id) })),
    },
  };
}

export function addGroup(state, name, members = []) {
  const clean = String(name ?? '').trim();
  if (!clean) return { error: 'Enter a group name.' };
  if (state.groups.some((g) => g.name.toLowerCase() === clean.toLowerCase())) return { error: `You already have a group called ${clean}.` };
  const group = { id: newId('g'), name: clean, members: [ME, ...members.filter((m) => m !== ME)] };
  return { state: { ...state, groups: [...state.groups, group] }, id: group.id };
}

export function updateGroup(state, id, { name, members }) {
  const group = groupOf(state, id);
  const clean = name === undefined ? group.name : String(name).trim();
  if (!clean) return { error: 'Enter a group name.' };
  if (state.groups.some((g) => g.id !== id && g.name.toLowerCase() === clean.toLowerCase())) return { error: `You already have a group called ${clean}.` };
  const next = members === undefined ? group.members : [ME, ...members.filter((m) => m !== ME)];
  const inUse = new Set(state.entries.filter((e) => e.groupId === id).flatMap(entryPeople));
  const stuck = group.members.find((m) => !next.includes(m) && inUse.has(m));
  if (stuck) return { error: `${nameOf(state, stuck)} is on entries in this group, so they can't be removed.` };
  return { state: { ...state, groups: state.groups.map((g) => (g.id === id ? { ...g, name: clean, members: next } : g)) } };
}

export function removeGroup(state, id) {
  const count = state.entries.filter((e) => e.groupId === id).length;
  if (count) return { error: `This group has ${count} ${count === 1 ? 'entry' : 'entries'}. Delete those first.` };
  return { state: { ...state, groups: state.groups.filter((g) => g.id !== id) } };
}

export function saveEntry(state, entry) {
  const exists = state.entries.some((e) => e.id === entry.id);
  return {
    ...state,
    currency: entry.currency,
    entries: exists ? state.entries.map((e) => (e.id === entry.id ? entry : e)) : [...state.entries, entry],
  };
}

export const removeEntry = (state, id) => ({ ...state, entries: state.entries.filter((e) => e.id !== id) });

/* ---------- Forms ---------- */

export function blankForm(kind, state, preset = {}) {
  const base = { kind, amount: '', currency: state.currency, date: today(), description: '', notes: '' };
  if (kind === 'expense') {
    const group = preset.groupId ? groupOf(state, preset.groupId) : null;
    const participants = group ? [...group.members] : preset.person ? [ME, preset.person] : [ME];
    return { ...base, category: 'Other', shared: Boolean(group || preset.person), groupId: preset.groupId || '', paidBy: ME, participants, mode: 'equal', values: {} };
  }
  if (kind === 'loan') return { ...base, direction: 'lent', person: '', ...preset };
  return { ...base, groupId: '', direction: 'paid', person: '', from: ME, to: '', ...preset };
}

export function entryToForm(e) {
  const base = {
    id: e.id, createdAt: e.createdAt, kind: e.kind, amount: moneyToInput(e.amount, e.currency), currency: e.currency, date: e.date, description: e.description, notes: e.notes || '',
  };
  if (e.kind === 'expense') {
    const participants = e.split?.participants || Object.keys(e.shares);
    const shared = Boolean(e.groupId) || e.paidBy !== ME || participants.length !== 1 || participants[0] !== ME;
    return { ...base, category: e.category, shared, groupId: e.groupId || '', paidBy: e.paidBy, participants, mode: e.split?.mode || 'equal', values: e.split?.values || {} };
  }
  if (e.kind === 'loan') return { ...base, direction: e.lender === ME ? 'lent' : 'borrowed', person: e.lender === ME ? e.borrower : e.lender };
  return { ...base, groupId: e.groupId || '', direction: e.from === ME ? 'paid' : 'received', person: e.from === ME ? e.to : e.from, from: e.from, to: e.to };
}

// Checks a filled-in form. Returns { entry } or { error }.
export function formToEntry(form, state) {
  const { value: amount, error: amountError } = parseMoney(form.amount, form.currency);
  if (amountError) return { error: amountError };
  if (amount <= 0) return { error: 'The amount must be more than zero.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date || '')) return { error: 'Pick a date.' };
  const description = String(form.description ?? '').trim();
  const base = {
    id: form.id || newId('x'), createdAt: form.createdAt || Date.now(), kind: form.kind, amount, currency: form.currency, date: form.date, description, notes: String(form.notes ?? '').trim(),
  };

  if (form.kind === 'expense') {
    if (!description) return { error: 'Say what the expense was for.' };
    if (!form.shared) {
      return { entry: { ...base, category: form.category, paidBy: ME, shares: { [ME]: amount }, split: { mode: 'equal', participants: [ME], values: {} } } };
    }
    const { shares, error } = splitAmount(amount, form.currency, form.mode, form.participants, form.values);
    if (error) return { error };
    if (!form.groupId && form.paidBy !== ME && !shares[ME]) return { error: 'Outside a group, an expense has to involve you. Put it in a group or include yourself.' };
    return {
      entry: {
        ...base, ...(form.groupId ? { groupId: form.groupId } : {}), category: form.category, paidBy: form.paidBy, shares, split: { mode: form.mode, participants: form.participants, values: form.mode === 'equal' ? {} : form.values },
      },
    };
  }

  if (form.kind === 'loan') {
    if (!form.person) return { error: 'Pick who the loan is with.' };
    const lent = form.direction === 'lent';
    return { entry: { ...base, description: description || 'Loan', lender: lent ? ME : form.person, borrower: lent ? form.person : ME } };
  }

  if (form.groupId) {
    if (!form.from || !form.to) return { error: 'Pick who paid and who received it.' };
    if (form.from === form.to) return { error: 'The payer and the receiver must be different people.' };
    return { entry: { ...base, description: description || 'Settle up', groupId: form.groupId, from: form.from, to: form.to } };
  }
  if (!form.person) return { error: 'Pick who the payment is with.' };
  const paid = form.direction === 'paid';
  return { entry: { ...base, description: description || 'Settle up', from: paid ? ME : form.person, to: paid ? form.person : ME } };
}

/* ---------- Backup and export ---------- */

const ID = /^[pgx]-[a-z0-9-]+$/;

// Returns a problem description, or null when the data is safe to use.
export function validateState(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'This is not an Expense Manager backup.';
  if (s.version !== VERSION) return 'This backup comes from a different version of Expense Manager.';
  if (!CURRENCIES.includes(s.currency) || !Array.isArray(s.people) || !Array.isArray(s.groups) || !Array.isArray(s.entries)) return 'This is not an Expense Manager backup.';
  const people = new Set([ME]);
  for (const p of s.people) {
    if (!p || !ID.test(p.id) || typeof p.name !== 'string' || !p.name.trim() || people.has(p.id)) return 'A person in this backup is damaged.';
    people.add(p.id);
  }
  const groups = new Map();
  for (const g of s.groups) {
    if (!g || !ID.test(g.id) || typeof g.name !== 'string' || !Array.isArray(g.members) || !g.members.includes(ME) || groups.has(g.id) || !g.members.every((m) => people.has(m))) return 'A group in this backup is damaged.';
    groups.set(g.id, new Set(g.members));
  }
  if (s.budgets !== undefined) {
    const damaged = 'The budgets in this backup are damaged.';
    if (!s.budgets || typeof s.budgets !== 'object' || Array.isArray(s.budgets)) return damaged;
    for (const [cur, caps] of Object.entries(s.budgets)) {
      if (!CURRENCIES.includes(cur) || !caps || typeof caps !== 'object' || Array.isArray(caps)) return damaged;
      if (!Object.entries(caps).every(([c, n]) => CATEGORIES.includes(c) && Number.isSafeInteger(n) && n > 0)) return damaged;
    }
  }
  const ids = new Set();
  for (const e of s.entries) {
    const bad = (why) => `The entry "${e?.description ?? e?.id ?? '?'}" in this backup is damaged: ${why}.`;
    if (!e || !ID.test(e.id) || ids.has(e.id)) return bad('bad id');
    ids.add(e.id);
    if (!Number.isSafeInteger(e.amount) || e.amount <= 0) return bad('bad amount');
    if (!CURRENCIES.includes(e.currency)) return bad('unknown currency');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !Number.isFinite(e.createdAt) || typeof e.description !== 'string') return bad('bad details');
    let involved;
    if (e.kind === 'expense') {
      if (!CATEGORIES.includes(e.category) || !e.shares || typeof e.shares !== 'object') return bad('bad split');
      const parts = Object.entries(e.shares);
      if (!parts.every(([id, n]) => (id === ME || ID.test(id)) && Number.isSafeInteger(n) && n > 0) || parts.reduce((a, [, n]) => a + n, 0) !== e.amount) return bad('the split does not add up');
      involved = [e.paidBy, ...parts.map(([id]) => id)];
    } else if (e.kind === 'loan') {
      if (e.groupId || (e.lender === ME) === (e.borrower === ME)) return bad('a loan must be between you and one person');
      involved = [e.lender, e.borrower];
    } else if (e.kind === 'payment') {
      if (e.from === e.to) return bad('payer and receiver are the same');
      involved = [e.from, e.to];
    } else return bad('unknown type');
    if (!involved.every((id) => people.has(id))) return bad('unknown person');
    if (e.groupId) {
      const members = groups.get(e.groupId);
      if (!members) return bad('unknown group');
      if (!involved.every((id) => members.has(id))) return bad('someone is not in the group');
    } else if (!involved.includes(ME)) return bad('outside a group, an entry has to involve you');
  }
  return null;
}

export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { error: 'This file is not valid JSON.' };
  }
  const error = validateState(data);
  return error ? { error } : { state: data };
}

// Spreadsheets run cells starting with these as formulas, so free text is quoted to stay text.
const csvText = (v) => {
  const s = String(v ?? '');
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};
const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const EXPORT_HEADER = ['Date', 'Type', 'Description', 'Category', 'Group', 'Currency', 'Amount', 'Details', 'Your share', 'Effect on your balance', 'Notes'];
const TEXT_COLUMNS = new Set([2, 4, 7, 10]);
const MONEY_COLUMNS = new Set([6, 8, 9]);

// One row per entry, newest first, with amounts in minor units (null where a column does not apply).
function exportRows(state) {
  const TYPE = { expense: 'Expense', loan: 'Loan', payment: 'Payment' };
  return sortEntries(state.entries).map((e) => [
    e.date,
    TYPE[e.kind],
    e.description,
    e.category || '',
    e.groupId ? groupOf(state, e.groupId)?.name ?? '' : '',
    e.currency,
    e.amount,
    describeEntry(state, e),
    e.kind === 'expense' ? e.shares[ME] || 0 : null,
    entryImpact(e),
    e.notes || '',
  ]);
}

export function entriesToCsv(state) {
  const rows = exportRows(state).map((r) => r.map((v, i) => {
    if (MONEY_COLUMNS.has(i)) return v === null ? '' : moneyToInput(v, r[5]);
    return TEXT_COLUMNS.has(i) ? csvText(v) : v;
  }));
  return [EXPORT_HEADER, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

// The same table for a spreadsheet: real numbers and dates, and text cells stay text (no formula escaping needed).
export function entriesToSheetRows(state) {
  const rows = exportRows(state).map((r) => r.map((v, i) => {
    if (MONEY_COLUMNS.has(i)) return v === null ? null : Number(moneyToInput(v, r[5]));
    return v;
  }));
  return [EXPORT_HEADER, ...rows];
}
