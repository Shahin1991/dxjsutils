import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { allocate, formatMoney, minorDigits, moneyToInput, parseMoney, splitAmount } from '../utilities/expenseManager/utils/money';
import {
  ME, addGroup, addPerson, blankForm, directBalances, emptyState, entriesToCsv, entryImpact, entryToForm, filterEntries, formToEntry, groupSummary, loanTotals, myGroupNet, parseBackup, personLedger, removeGroup, removePerson, saveEntry, settlePlan, shiftMonth, sortEntries, spendingByCategory, spendingByMonth, today, totals, updateGroup, validateState,
} from '../utilities/expenseManager/utils/ledger';
import { RECOVERY_KEY, STORAGE_KEY, loadLedger, saveLedger } from '../utilities/expenseManager/utils/store';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// A world with two people and a helper that goes through the same form checks as the UI.
const world = () => {
  let state = emptyState();
  const ali = addPerson(state, 'Ali');
  state = ali.state;
  const ben = addPerson(state, 'Ben');
  state = ben.state;
  return { state, ali: ali.id, ben: ben.id };
};
const add = (state, kind, fields) => {
  const { entry, error } = formToEntry({ ...blankForm(kind, state), date: '2026-03-10', ...fields }, state);
  if (error) throw new Error(error);
  return saveEntry(state, entry);
};

test('amounts are read without floating point and respect each currency', () => {
  expect(parseMoney('1,250.50', 'AED').value).toBe(125050);
  expect(parseMoney('0.1', 'AED').value).toBe(10);
  expect(parseMoney('.5', 'AED').value).toBe(50);
  expect(parseMoney('19.99', 'USD').value).toBe(1999);
  expect(parseMoney('1.234', 'KWD').value).toBe(1234);
  expect(parseMoney('500', 'JPY').value).toBe(500);
  expect(minorDigits('KWD')).toBe(3);

  expect(parseMoney('1.234', 'AED').error).toMatch(/2 decimals/);
  expect(parseMoney('1.5', 'JPY').error).toMatch(/no decimals/);
  ['', 'abc', '-5', '12,50', '1,23,456', '.', '1e3'].forEach((bad) => expect(parseMoney(bad, 'AED').error).toBeTruthy());
  expect(parseMoney('99999999999999', 'AED').error).toMatch(/too large/);

  expect(moneyToInput(125050, 'AED')).toBe('1250.50');
  expect(moneyToInput(5, 'AED')).toBe('0.05');
  expect(moneyToInput(-5, 'AED')).toBe('-0.05');
  expect(moneyToInput(1234, 'KWD')).toBe('1.234');
  expect(moneyToInput(500, 'JPY')).toBe('500');
  expect(formatMoney(125050, 'AED')).toContain('1,250.50');
});

test('splits always add back up to the exact total', () => {
  expect(splitAmount(100, 'AED', 'equal', ['a', 'b', 'c']).shares).toEqual({ a: 34, b: 33, c: 33 });
  expect(splitAmount(1000, 'AED', 'shares', ['a', 'b'], { a: '3', b: '1' }).shares).toEqual({ a: 750, b: 250 });
  expect(splitAmount(1000, 'AED', 'percent', ['a', 'b', 'c'], { a: '33.33', b: '33.33', c: '33.34' }).shares).toEqual({ a: 333, b: 333, c: 334 });
  expect(splitAmount(1000, 'AED', 'exact', ['a', 'b'], { a: '2.50', b: '7.50' }).shares).toEqual({ a: 250, b: 750 });
  // Someone with a zero share simply owes nothing.
  expect(splitAmount(1000, 'AED', 'shares', ['a', 'b'], { a: '1', b: '0' }).shares).toEqual({ a: 1000 });
  for (let amount = 1; amount < 500; amount += 7) {
    [[1, 1, 1], [1, 2, 3], [5, 0, 1], [7, 11, 13]].forEach((w) => {
      const sum = Object.values(allocate(amount, ['a', 'b', 'c'], w)).reduce((x, y) => x + y, 0);
      expect(sum).toBe(amount);
    });
  }

  expect(splitAmount(1000, 'AED', 'equal', []).error).toBeTruthy();
  expect(splitAmount(1000, 'AED', 'exact', ['a', 'b'], { a: '2' }).error).toMatch(/unassigned/);
  expect(splitAmount(1000, 'AED', 'exact', ['a', 'b'], { a: '20' }).error).toMatch(/over the total/);
  expect(splitAmount(1000, 'AED', 'percent', ['a', 'b'], { a: '50', b: '40' }).error).toMatch(/90%/);
  expect(splitAmount(1000, 'AED', 'shares', ['a', 'b'], { a: '0', b: '' }).error).toBeTruthy();
  expect(splitAmount(1000, 'AED', 'shares', ['a'], { a: 'x' }).error).toMatch(/numbers/);
});

test('personal expenses never touch balances, only spending', () => {
  const { state: s0, ali } = world();
  const state = add(s0, 'expense', { description: 'Coffee', amount: '20', category: 'Food & dining' });
  expect(directBalances(state)[ali]).toEqual({});
  expect(totals(state)).toEqual({});
  expect(spendingByMonth(state.entries, 'AED')).toEqual({ '2026-03': 2000 });
});

test('shared expenses, loans and payments move the balance the right way', () => {
  const { state: s0, ali, ben } = world();
  // I pay 90, split three ways: each of them owes me 30.
  let state = add(s0, 'expense', { description: 'Dinner', amount: '90', shared: true, participants: [ME, ali, ben] });
  expect(directBalances(state)).toEqual({ [ali]: { AED: 3000 }, [ben]: { AED: 3000 } });
  // Ali pays 40 split with me: I owe 20, leaving Ali owing 10.
  state = add(state, 'expense', { description: 'Taxi', amount: '40', shared: true, paidBy: ali, participants: [ME, ali] });
  expect(directBalances(state)[ali]).toEqual({ AED: 1000 });
  // A loan to Ali raises what Ali owes; Ben lending to me makes me the debtor.
  state = add(state, 'loan', { direction: 'lent', person: ali, amount: '500' });
  state = add(state, 'loan', { direction: 'borrowed', person: ben, amount: '100' });
  expect(directBalances(state)).toEqual({ [ali]: { AED: 51000 }, [ben]: { AED: -7000 } });
  expect(loanTotals(state, ali)).toEqual({ AED: { lent: 50000, borrowed: 0 } });
  // Repayments in both directions.
  state = add(state, 'payment', { direction: 'received', person: ali, amount: '510' });
  state = add(state, 'payment', { direction: 'paid', person: ben, amount: '30' });
  expect(directBalances(state)).toEqual({ [ali]: {}, [ben]: { AED: -4000 } });
  expect(totals(state)).toEqual({ AED: { owed: 0, owe: 4000 } });
  // Spending counts my share only (30 + 20), never loans or repayments.
  expect(spendingByMonth(state.entries, 'AED')).toEqual({ '2026-03': 5000 });
  // Overpaying flips the direction rather than going missing.
  state = add(state, 'payment', { direction: 'paid', person: ben, amount: '100' });
  expect(directBalances(state)[ben]).toEqual({ AED: 6000 });
});

test('currencies stay apart and are never added together', () => {
  const { state: s0, ali } = world();
  let state = add(s0, 'loan', { person: ali, amount: '100', currency: 'AED' });
  state = add(state, 'loan', { person: ali, amount: '50', currency: 'USD' });
  state = add(state, 'payment', { direction: 'received', person: ali, amount: '50', currency: 'USD' });
  expect(directBalances(state)[ali]).toEqual({ AED: 10000 });
  expect(state.currency).toBe('USD'); // next form starts on the currency used last
});

test('groups keep one pot, and the settle plan clears every balance', () => {
  const { state: s0, ali, ben } = world();
  const g = addGroup(s0, 'Trip', [ali, ben]);
  let state = g.state;
  state = add(state, 'expense', { description: 'Hotel', amount: '300', shared: true, groupId: g.id, paidBy: ME, participants: [ME, ali, ben] });
  state = add(state, 'expense', { description: 'Car', amount: '90', shared: true, groupId: g.id, paidBy: ali, participants: [ME, ali, ben] });

  const rows = groupSummary(state, g.id).AED;
  expect(rows[ME]).toEqual({ paid: 30000, share: 13000, net: 17000 });
  expect(rows[ali]).toEqual({ paid: 9000, share: 13000, net: -4000 });
  expect(rows[ben]).toEqual({ paid: 0, share: 13000, net: -13000 });
  // Group money is separate from one-to-one balances but still counts towards my totals.
  expect(directBalances(state)[ali]).toEqual({});
  expect(myGroupNet(state, g.id)).toEqual({ AED: 17000 });
  expect(totals(state)).toEqual({ AED: { owed: 17000, owe: 0 } });

  const plan = settlePlan(Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, r.net])));
  expect(plan).toEqual([{ from: ben, to: ME, amount: 13000 }, { from: ali, to: ME, amount: 4000 }]);
  plan.forEach((t) => {
    state = add(state, 'payment', { groupId: g.id, from: t.from, to: t.to, amount: moneyToInput(t.amount, 'AED') });
  });
  expect(myGroupNet(state, g.id)).toEqual({});
  expect(totals(state)).toEqual({});
  expect(Object.values(groupSummary(state, g.id).AED).every((r) => r.net === 0)).toBe(true);
});

test('settlePlan uses few payments and always balances', () => {
  expect(settlePlan({})).toEqual([]);
  expect(settlePlan({ a: 0, b: 0 })).toEqual([]);
  // A pays C through B in pairwise terms; here it is one payment.
  expect(settlePlan({ a: -10, b: 0, c: 10 })).toEqual([{ from: 'a', to: 'c', amount: 10 }]);
  const nets = { a: -50, b: -25, c: 40, d: 20, e: 15 };
  const plan = settlePlan(nets);
  expect(plan.length).toBeLessThanOrEqual(4);
  const after = { ...nets };
  plan.forEach((t) => {
    after[t.from] += t.amount;
    after[t.to] -= t.amount;
  });
  expect(Object.values(after).every((n) => n === 0)).toBe(true);
});

test('my net always equals the sum of what each entry did to me', () => {
  const { state: s0, ali, ben } = world();
  const g = addGroup(s0, 'Flat', [ali, ben]);
  let state = g.state;
  state = add(state, 'expense', { description: 'a', amount: '10.01', shared: true, participants: [ME, ali, ben] });
  state = add(state, 'expense', { description: 'b', amount: '77.77', shared: true, paidBy: ali, participants: [ME, ben] });
  state = add(state, 'expense', { description: 'c', amount: '33.33', shared: true, groupId: g.id, paidBy: ben, participants: [ME, ali, ben] });
  state = add(state, 'expense', { description: 'd', amount: '50', shared: true, groupId: g.id, paidBy: ali, participants: [ali, ben] });
  state = add(state, 'loan', { person: ben, amount: '12.34' });
  state = add(state, 'payment', { groupId: g.id, from: ali, to: ben, amount: '5' });
  state = add(state, 'payment', { direction: 'received', person: ali, amount: '1.11' });
  const t = totals(state).AED;
  const impact = state.entries.reduce((sum, e) => sum + entryImpact(e), 0);
  expect(t.owed - t.owe).toBe(impact);
});

test('forms refuse entries that make no sense', () => {
  const { state, ali, ben } = world();
  const err = (kind, fields) => formToEntry({ ...blankForm(kind, state), amount: '10', description: 'x', ...fields }, state).error;
  expect(err('expense', { amount: '' })).toMatch(/amount/i);
  expect(err('expense', { amount: '0' })).toMatch(/more than zero/);
  expect(err('expense', { description: '  ' })).toMatch(/for/);
  expect(err('expense', { date: '' })).toMatch(/date/);
  expect(err('expense', { shared: true, participants: [] })).toMatch(/at least one/);
  expect(err('expense', { shared: true, paidBy: ali, participants: [ali, ben] })).toMatch(/involve you/);
  expect(err('loan', {})).toMatch(/who/);
  expect(err('payment', {})).toMatch(/who/);
  expect(err('payment', { groupId: 'g-1', from: ali, to: ali })).toMatch(/different/);
});

test('editing and saving without changes reproduces every kind of entry exactly', () => {
  const { state: s0, ali, ben } = world();
  const g = addGroup(s0, 'Trip', [ali, ben]);
  let state = g.state;
  state = add(state, 'expense', { description: 'solo', amount: '12.34' });
  state = add(state, 'expense', { description: 'equal', amount: '10', shared: true, participants: [ME, ali, ben] });
  state = add(state, 'expense', { description: 'exact', amount: '10', shared: true, mode: 'exact', participants: [ME, ali], values: { [ME]: '2.50', [ali]: '7.50' } });
  state = add(state, 'expense', { description: 'percent', amount: '10', shared: true, mode: 'percent', paidBy: ali, participants: [ME, ali], values: { [ME]: '30', [ali]: '70' } });
  state = add(state, 'expense', { description: 'shares', amount: '10', shared: true, mode: 'shares', participants: [ME, ali, ben], values: { [ME]: '1', [ali]: '0', [ben]: '4' } });
  state = add(state, 'expense', { description: 'group', amount: '10', shared: true, groupId: g.id, paidBy: ben, participants: [ali, ben] });
  state = add(state, 'loan', { direction: 'borrowed', person: ali, amount: '5', notes: 'soon' });
  state = add(state, 'payment', { direction: 'received', person: ben, amount: '1.5' });
  state = add(state, 'payment', { groupId: g.id, from: ali, to: ben, amount: '3' });
  state.entries.forEach((e) => {
    expect(formToEntry(entryToForm(e), state).entry).toEqual(e);
  });
  expect(validateState(state)).toBeNull();
});

test('people and groups in use cannot vanish from under their entries', () => {
  const { state: s0, ali, ben } = world();
  const g = addGroup(s0, 'Trip', [ali, ben]);
  let state = g.state;
  expect(addPerson(state, ' ali ').error).toMatch(/already/);
  expect(addPerson(state, 'You').error).toBeTruthy();
  expect(addPerson(state, '   ').error).toBeTruthy();
  expect(addGroup(state, 'trip').error).toMatch(/already/);

  state = add(state, 'expense', { description: 'Hotel', amount: '30', shared: true, groupId: g.id, participants: [ME, ali] });
  expect(removePerson(state, ali).error).toMatch(/1 entry/);
  expect(removeGroup(state, g.id).error).toMatch(/1 entry/);
  expect(updateGroup(state, g.id, { members: [ME, ben] }).error).toMatch(/Ali/);
  expect(updateGroup(state, g.id, { members: [ME, ali] }).state.groups[0].members).toEqual([ME, ali]);
  // An unused person leaves their groups too, and the data stays valid.
  const removed = removePerson(state, ben).state;
  expect(removed.groups[0].members).toEqual([ME, ali]);
  expect(validateState(removed)).toBeNull();
});

test('person history shows the balance after each entry, newest first', () => {
  const { state: s0, ali } = world();
  let state = add(s0, 'loan', { person: ali, amount: '100', date: '2026-01-01' });
  state = add(state, 'payment', { direction: 'received', person: ali, amount: '100', date: '2026-02-01' });
  state = add(state, 'loan', { direction: 'borrowed', person: ali, amount: '30', date: '2026-01-15' });
  expect(personLedger(state, ali).map((r) => r.balance)).toEqual([-3000, 7000, 10000]);
  expect(sortEntries(state.entries).map((e) => e.date)).toEqual(['2026-02-01', '2026-01-15', '2026-01-01']);
});

test('filters and spending breakdowns', () => {
  const { state: s0, ali } = world();
  let state = add(s0, 'expense', { description: 'Pizza night', amount: '50', category: 'Food & dining', notes: 'with friends' });
  state = add(state, 'expense', { description: 'Bus', amount: '5', category: 'Transport', date: '2026-04-01' });
  state = add(state, 'expense', { description: 'Rent', amount: '100', category: 'Housing', shared: true, participants: [ME, ali] });
  state = add(state, 'loan', { person: ali, amount: '999' });
  const names = (f) => filterEntries(state.entries, f).map((e) => e.description);
  expect(names({ q: 'FRIENDS' })).toEqual(['Pizza night']);
  expect(names({ kind: 'loan' })).toEqual(['Loan']);
  expect(names({ person: ali })).toEqual(['Rent', 'Loan']);
  expect(names({ month: '2026-04' })).toEqual(['Bus']);
  expect(names({ category: 'Housing' })).toEqual(['Rent']);
  expect(spendingByCategory(state.entries, 'AED', '2026-03')).toEqual([{ category: 'Food & dining', amount: 5000 }, { category: 'Housing', amount: 5000 }]);
  expect(spendingByCategory(state.entries, 'USD', '2026-03')).toEqual([]);
});

test('dates use the local calendar and months roll over years', () => {
  expect(today(new Date(2026, 0, 5, 1, 30))).toBe('2026-01-05');
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2026-03', -14)).toBe('2025-01');
});

test('backups round-trip and damaged ones are refused', () => {
  const { state: s0, ali } = world();
  const state = add(add(s0, 'loan', { person: ali, amount: '5' }), 'expense', { description: 'x', amount: '5', shared: true, participants: [ME, ali] });
  expect(parseBackup(JSON.stringify(state)).state).toEqual(state);

  expect(parseBackup('not json').error).toMatch(/JSON/);
  expect(parseBackup('[]').error).toBeTruthy();
  expect(parseBackup('{}').error).toBeTruthy();
  const tamper = (fn) => {
    const copy = JSON.parse(JSON.stringify(state));
    fn(copy);
    return validateState(copy);
  };
  const expense = (s) => s.entries.find((e) => e.kind === 'expense');
  expect(tamper((s) => { s.version = 99; })).toMatch(/version/);
  expect(tamper((s) => { expense(s).shares[ME] += 1; })).toMatch(/add up/);
  expect(tamper((s) => { s.entries[0].amount = 1.5; })).toMatch(/amount/);
  expect(tamper((s) => { s.entries[0].currency = 'XXX'; })).toMatch(/currency/);
  expect(tamper((s) => { s.people = []; })).toMatch(/unknown person/);
  expect(tamper((s) => { s.people[0].id = 'constructor'; })).toMatch(/person/);
  expect(tamper((s) => { expense(s).category = '__proto__'; })).toMatch(/split/);
  expect(tamper((s) => { s.entries[1].id = s.entries[0].id; })).toMatch(/id/);
});

test('CSV keeps commas intact and stops spreadsheets running formulas', () => {
  const { state: s0, ali } = world();
  const state = add(s0, 'expense', { description: '=HYPERLINK("http://x")', amount: '12.50', shared: true, participants: [ME, ali], notes: 'a, b' });
  const csv = entriesToCsv(state);
  expect(csv.split('\n')[0]).toMatch(/^Date,Type,Description/);
  expect(csv).toContain('"\'=HYPERLINK(""http://x"")"');
  expect(csv).toContain('"a, b"');
  expect(csv).toContain(',12.50,');
  expect(csv).toContain(',6.25,6.25,'); // your share, effect on your balance
});

test('unreadable saved data is set aside rather than overwritten', () => {
  localStorage.clear();
  expect(loadLedger().state).toEqual(emptyState());
  localStorage.setItem(STORAGE_KEY, '{oops');
  const res = loadLedger();
  expect(res.warning).toMatch(/could not be read/);
  expect(res.state).toEqual(emptyState());
  expect(localStorage.getItem(RECOVERY_KEY)).toBe('{oops');

  const { state } = world();
  expect(saveLedger(state)).toBe(true);
  expect(loadLedger().state).toEqual(state);
  expect(loadLedger().warning).toBeUndefined();
  localStorage.clear();
});

describe('Expense Manager screens', () => {
  const { ExpenseManager } = require('../utilities/expenseManager/ExpenseManager');
  let el;
  let root;
  const mount = () => {
    el = document.createElement('div');
    document.body.appendChild(el);
    act(() => {
      root = createRoot(el);
      root.render(React.createElement(ExpenseManager));
    });
  };
  const button = (label) => {
    const found = [...el.querySelectorAll('button')].find((b) => b.textContent.trim() === label || b.getAttribute('aria-label') === label);
    if (!found) throw new Error(`No button "${label}" in: ${el.textContent}`);
    return found;
  };
  const click = (label) => act(() => button(label).click());
  const type = (input, value) => act(() => {
    const proto = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, value);
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  const field = (id) => el.querySelector(`#${id}`);
  const checkbox = (name) => [...el.querySelectorAll('label')].find((l) => l.textContent.trim() === name).querySelector('input');
  const save = () => act(() => el.querySelector('form.em-form-panel').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY));

  beforeEach(() => {
    localStorage.clear();
    mount();
  });
  afterEach(() => {
    act(() => root.unmount());
    el.remove();
    localStorage.clear();
  });

  test('first run explains itself and every tab renders while empty', () => {
    expect(el.querySelector('h2').textContent).toMatch(/Expense Manager/);
    expect(el.textContent).toMatch(/Nothing logged yet/);
    ['Activity', 'People', 'Groups', 'Spending', 'Overview'].forEach((tab) => {
      click(tab);
      expect(button(tab).getAttribute('aria-selected')).toBe('true');
    });
  });

  test('a shared expense, a settle up and an undo, all the way through and persisted', () => {
    click('Add expense');
    // Validation shows in the form and nothing is saved.
    save();
    expect(el.querySelector('[role="alert"]').textContent).toMatch(/amount/i);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    type(field('em-description'), 'Dinner');
    type(field('em-amount'), '100');
    act(() => [...el.querySelectorAll('input[type="radio"]')].find((r) => r.value === 'shared').click());
    type(el.querySelector('input[aria-label="New person\'s name"]'), 'Sam');
    click('Add person');
    expect(el.querySelector('.em-people').textContent).toContain('AED');
    expect(el.querySelector('.em-people').textContent).toContain('50.00');
    save();

    expect(el.querySelector('.em-balance').textContent).toMatch(/Sam.*owes you/);
    expect(saved().entries).toHaveLength(1);
    expect(Object.values(saved().entries[0].shares)).toEqual([5000, 5000]);

    // The Settle up button pre-fills the exact balance.
    click('Settle up with Sam');
    expect(field('em-amount').value).toBe('50.00');
    save();
    expect(el.textContent).toContain('You are all settled up');

    // Delete, then undo.
    click('Delete Settle up');
    expect(saved().entries).toHaveLength(1);
    expect(el.querySelector('.em-balance').textContent).toMatch(/Sam.*owes you/);
    click('Undo');
    expect(saved().entries).toHaveLength(2);
    expect(el.textContent).toContain('You are all settled up');

    // Everything is back after a remount, as after restarting the app.
    act(() => root.unmount());
    el.remove();
    mount();
    expect(el.textContent).toContain('Dinner');
  });

  test('editing an entry keeps its identity and updates balances', () => {
    click('Lend or borrow');
    type(el.querySelector('input[aria-label="New person\'s name"]'), 'Noor');
    click('Add person');
    expect(field('em-person').selectedOptions[0].textContent).toBe('Noor');
    type(field('em-amount'), '200');
    save();
    expect(el.querySelector('.em-balance').textContent).toMatch(/Noor.*owes you/);
    const { id } = saved().entries[0];

    click('Edit Loan');
    expect(field('em-amount').value).toBe('200.00');
    act(() => [...el.querySelectorAll('input[type="radio"]')].find((r) => r.value === 'borrowed').click());
    save();
    expect(saved().entries).toHaveLength(1);
    expect(saved().entries[0].id).toBe(id);
    expect(el.querySelector('.em-balance').textContent).toMatch(/Noor.*you owe/);
  });

  test('a group shows the settle plan and recording it clears the balance', () => {
    click('People');
    ['Ali', 'Ben'].forEach((name) => {
      type(el.querySelector('input[aria-label="Person\'s name"]'), name);
      act(() => el.querySelector('form.em-inline-add').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    });
    click('Groups');
    type(field('em-new-group'), 'Muscat trip');
    act(() => checkbox('Ali').click());
    act(() => checkbox('Ben').click());
    click('Create group');

    click('Add group expense');
    type(field('em-description'), 'Villa');
    type(field('em-amount'), '300');
    save();
    expect(el.textContent).toContain('Ali pays you');
    expect(el.textContent).toContain('Ben pays you');
    expect(saved().entries[0].groupId).toBeTruthy();

    click('Record Ali paying You');
    expect(field('em-amount').value).toBe('100.00');
    save();
    click('Record Ben paying You');
    save();
    expect(el.textContent).toContain('Everyone is settled up');
  });

  test('the spending view counts only your share and shows the month', () => {
    click('Add expense');
    type(field('em-description'), 'Groceries run');
    type(field('em-amount'), '80');
    type(field('em-category'), 'Groceries');
    save();
    click('Spending');
    expect(el.querySelector('.em-bars').textContent).toContain('Groceries');
    expect(el.querySelector('.em-bars').textContent).toContain('100%');
    expect(el.querySelectorAll('.em-col')).toHaveLength(12);
    expect(el.querySelector('.em-col.on').getAttribute('aria-label')).toContain('80.00');
    click('Previous month');
    expect(el.textContent).toContain('No spending in AED this month.');
  });

  test('restoring a backup asks first, and a bad file changes nothing', async () => {
    const { state: backup, ali } = world();
    const good = add(backup, 'loan', { person: ali, amount: '5' });
    const input = el.querySelector('input[type="file"]');
    const pick = async (text, name) => {
      const file = new File([text], name, { type: 'application/json' });
      file.text = async () => text;
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      await act(async () => {
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
    await pick('{"bad":true}', 'bad.json');
    expect(el.textContent).toContain('bad.json');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    await pick(JSON.stringify(good), 'good.json');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull(); // nothing until confirmed
    click('Keep my records');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    await pick(JSON.stringify(good), 'good.json');
    click('Replace my records');
    expect(saved()).toEqual(good);
    expect(el.querySelector('.em-balance').textContent).toMatch(/Ali.*owes you/);
  });

  test('deleting a person retires a pending Undo so it cannot restore a broken entry', () => {
    click('Lend or borrow');
    type(el.querySelector('input[aria-label="New person\'s name"]'), 'Noor');
    click('Add person');
    type(field('em-amount'), '10');
    save();
    click('Delete Loan');
    expect(button('Undo')).toBeTruthy();
    click('People');
    click('Noor');
    click('Remove');
    expect(el.textContent).not.toContain('Undo');
    expect(validateState(saved())).toBeNull();
  });
});
