import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DueDates } from '../utilities/dueDates/DueDates';
import { EXPANDED_COUNT, alarmTrigger, buildIcs, coveredUntil, escapeText, expandedDates, fingerprint, foldLine, rrule } from '../utilities/dueDates/utils/ics';
import {
  blankForm, changeKind, costSummary, describeWhen, emptyState, formToItem, itemToForm, markDone, parseBackup, resolveTrial, saveItem, upcomingGroups, validateState,
} from '../utilities/dueDates/utils/items';
import { indexAfter, missedCount, nextDue, occurrence, payBy, repeatText, shiftDays, status, today, yearlyCost } from '../utilities/dueDates/utils/schedule';
import { RECOVERY_KEY, STORAGE_KEY, loadState, saveState } from '../utilities/dueDates/utils/store';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SETTINGS = { currency: 'AED', shift: false, weekend: [6, 0], notify: false };

// Builds an item through the same checks as the form.
const make = (fields) => {
  const kind = fields.kind || 'bill';
  const { item, error } = formToItem({ ...blankForm(kind, emptyState()), name: 'Rent', start: '2026-12-01', ...fields });
  if (error) throw new Error(error);
  return item;
};

describe('schedule', () => {
  test('monthly dates are counted from the start, so month ends never drift', () => {
    const s = { start: '2026-01-31', unit: 'month', every: 1, end: null };
    expect([0, 1, 2, 3].map((k) => occurrence(s, k))).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(occurrence({ ...s, start: '2028-01-31' }, 1)).toBe('2028-02-29');
    expect(occurrence({ start: '2026-11-30', unit: 'month', every: 3, end: null }, 1)).toBe('2027-02-28');
  });

  test('29 February yearly items fall on 28 February in other years', () => {
    const s = { start: '2024-02-29', unit: 'year', every: 1, end: null };
    expect(occurrence(s, 1)).toBe('2025-02-28');
    expect(occurrence(s, 4)).toBe('2028-02-29');
  });

  test('weeks, days and one-offs', () => {
    expect(occurrence({ start: '2026-11-02', unit: 'week', every: 2, end: null }, 1)).toBe('2026-11-16');
    expect(occurrence({ start: '2026-11-02', unit: 'day', every: 10, end: null }, 3)).toBe('2026-12-02');
    expect(occurrence({ start: '2026-11-02', unit: 'once', every: 1, end: null }, 1)).toBeNull();
  });

  test('the next due date follows what has been marked done, and stops at the end date', () => {
    const item = make({ start: '2026-01-15', unit: 'month', end: '2026-03-15' });
    expect(nextDue(item)).toBe('2026-01-15');
    expect(nextDue({ ...item, paidThrough: '2026-01-15' })).toBe('2026-02-15');
    expect(nextDue({ ...item, paidThrough: '2026-02-01' })).toBe('2026-02-15'); // after an edit moved the dates
    expect(nextDue({ ...item, paidThrough: '2026-03-15' })).toBeNull();
    expect(nextDue({ ...make({ unit: 'once' }), paidThrough: '2026-12-01' })).toBeNull();
  });

  test('long-running items find their place without walking every date', () => {
    const s = { start: '2020-01-01', unit: 'day', every: 1, end: null };
    expect(occurrence(s, indexAfter(s, '2026-11-27'))).toBe('2026-11-28');
    const monthly = { start: '2001-05-31', unit: 'month', every: 1, end: null };
    expect(occurrence(monthly, indexAfter(monthly, '2026-02-28'))).toBe('2026-03-31');
  });

  test('status at the edges of the warning window', () => {
    const bill = make({ start: '2026-12-01', leadDays: '3' });
    expect(status(bill, '2026-11-27')).toBe('upcoming');
    expect(status(bill, '2026-11-28')).toBe('dueSoon');
    expect(status(bill, '2026-12-01')).toBe('dueSoon');
    expect(status(bill, '2026-12-02')).toBe('overdue');
    expect(status({ ...bill, archived: true }, '2026-12-02')).toBe('archived');

    // A free trial has to be cancelled the day before the first charge.
    const trial = make({ kind: 'trial', name: 'Music', start: '2026-12-01', leadDays: '3' });
    expect(status(trial, '2026-11-26')).toBe('upcoming');
    expect(status(trial, '2026-11-27')).toBe('dueSoon');
    expect(status(trial, '2026-12-01')).toBe('overdue');
  });

  test('missed dates are counted for an item left alone', () => {
    const item = make({ start: '2026-08-01' });
    expect(missedCount(item, '2026-11-27')).toBe(4);
    expect(missedCount({ ...item, paidThrough: '2026-10-01' }, '2026-11-27')).toBe(1);
    expect(missedCount(make({ start: '2000-01-01', unit: 'day' }), '2026-11-27')).toBe(999);
  });

  test('pay-by dates step back over weekends and UAE holidays', () => {
    const on = { shift: true, weekend: [6, 0] };
    expect(payBy('2026-11-29', on)).toEqual({ date: '2026-11-27', reason: 'weekend' }); // Sunday → Friday
    expect(payBy('2026-12-03', on)).toEqual({ date: '2026-12-01', reason: 'UAE National Day' });
    expect(payBy('2026-12-01', on)).toEqual({ date: '2026-12-01', reason: null });
    expect(payBy('2026-11-29', { ...on, shift: false }).date).toBe('2026-11-29');
  });

  test('yearly costs', () => {
    expect(yearlyCost(make({ amount: '199', unit: 'month' }))).toBe(238800);
    expect(yearlyCost(make({ amount: '300', unit: 'month', every: '3' }))).toBe(120000);
    expect(yearlyCost(make({ amount: '1200', unit: 'year' }))).toBe(120000);
    expect(yearlyCost(make({ amount: '10', unit: 'week' }))).toBe(52179);
    expect(yearlyCost(make({ amount: '10', unit: 'once' }))).toBe(0);
    expect(yearlyCost(make({ unit: 'month' }))).toBe(0);
  });

  test('repeat text', () => {
    expect(repeatText({ unit: 'month', every: 1, end: null })).toBe('Every month');
    expect(repeatText({ unit: 'week', every: 2, end: '2027-01-01' })).toBe('Every 2 weeks until 1 Jan 2027');
    expect(repeatText({ unit: 'once', every: 1, end: null })).toBe("Doesn't repeat");
  });
});

describe('items', () => {
  test('the form checks what people type', () => {
    const base = { ...blankForm('bill', emptyState()), name: 'Rent', start: '2026-12-01' };
    expect(formToItem({ ...base, name: ' ' }).error).toMatch(/name/);
    expect(formToItem({ ...base, amount: '0' }).error).toMatch(/above zero/);
    expect(formToItem({ ...base, amount: '1.234' }).error).toMatch(/2 decimals/);
    expect(formToItem({ ...base, start: '2026-02-30' }).error).toMatch(/next due date/);
    expect(formToItem({ ...base, every: '0' }).error).toMatch(/1 to 999/);
    expect(formToItem({ ...base, end: '2026-11-01' }).error).toMatch(/before the first/);
    expect(formToItem({ ...base, leadDays: '-1' }).error).toMatch(/between 0/);
    expect(formToItem({ ...base, amount: '7,500' }).item.amount).toBe(750000);
  });

  test('changing kind brings that kind\'s defaults to a new item only', () => {
    const form = changeKind(blankForm('bill', emptyState()), 'renewal');
    expect(form).toMatchObject({ unit: 'year', leadDays: '30', category: 'Documents' });
    const trial = changeKind(form, 'trial');
    expect(trial.unit).toBe('once');
    expect(formToItem({ ...trial, name: 'X', unit: 'month' }).item.schedule.unit).toBe('once');
    const edited = changeKind({ ...itemToForm(make({ leadDays: '5' })) }, 'subscription');
    expect(edited.leadDays).toBe('5');
  });

  test('editing keeps progress and history', () => {
    const item = markDone(make({ amount: '100' }), 'paid', '2026-12-01');
    const { item: edited } = formToItem({ ...itemToForm(item), name: 'Flat rent' }, item);
    expect(edited).toMatchObject({ id: item.id, name: 'Flat rent', paidThrough: '2026-12-01' });
    expect(edited.history).toHaveLength(1);
  });

  test('paid and skipped move to the next date; skipped records no amount', () => {
    const item = make({ amount: '100' });
    const paid = markDone(item, 'paid', '2026-11-30');
    expect(nextDue(paid)).toBe('2027-01-01');
    expect(paid.history[0]).toEqual({ due: '2026-12-01', on: '2026-11-30', how: 'paid', amount: 10000 });
    expect(markDone(paid, 'skipped', '2026-12-20').history[1].amount).toBeNull();
    const once = markDone(make({ unit: 'once' }), 'paid', '2026-12-01');
    expect(markDone(once, 'paid', '2026-12-02')).toBe(once);
  });

  test('a free trial is either cancelled or becomes a monthly subscription', () => {
    const trial = make({ kind: 'trial', name: 'Music', amount: '25', start: '2026-12-01' });
    expect(resolveTrial(trial, false, '2026-11-30')).toMatchObject({ archived: true, paidThrough: '2026-12-01' });
    const kept = resolveTrial(trial, true, '2026-12-05');
    expect(kept).toMatchObject({ kind: 'subscription', schedule: { start: '2026-12-01', unit: 'month', every: 1, end: null }, paidThrough: '2026-12-01' });
    expect(nextDue(kept)).toBe('2027-01-01');
    expect(nextDue(resolveTrial(trial, true, '2026-11-28'))).toBe('2026-12-01'); // kept before the first charge
  });

  test('describing when to act', () => {
    const now = '2026-11-27';
    expect(describeWhen(make({ start: '2026-11-28' }), now, SETTINGS)).toBe('Due Sat 28 Nov (tomorrow)');
    expect(describeWhen(make({ start: '2026-11-29' }), now, { ...SETTINGS, shift: true })).toBe('Due Sun 29 Nov (in 2 days). Pay by Fri 27 Nov: the due date is a weekend.');
    expect(describeWhen(make({ start: '2026-08-01' }), now, SETTINGS)).toBe('Was due Sat 1 Aug (118 days ago), and 3 more since');
    expect(describeWhen(make({ kind: 'trial', name: 'Music', start: '2026-12-01' }), now, SETTINGS)).toBe('Cancel by Mon 30 Nov (in 3 days). First charge 1 Dec 2026.');
    expect(describeWhen(make({ kind: 'renewal', name: 'Passport', start: '2027-08-14' }), now, SETTINGS)).toBe('Expires Sat 14 Aug 2027 (in 260 days)');
    expect(describeWhen(make({ kind: 'subscription', name: 'TV', start: '2026-12-05' }), now, SETTINGS)).toBe('Renews Sat 5 Dec (in 8 days)');
  });

  test('upcoming groups and cost totals per currency', () => {
    let state = emptyState();
    [
      make({ name: 'Late', start: '2026-11-20', amount: '10' }),
      make({ name: 'Soon', start: '2026-11-29', amount: '100', currency: 'USD' }),
      make({ name: 'Month', start: '2026-12-20', amount: '50' }),
      make({ name: 'Far', start: '2027-06-01', unit: 'year', amount: '1200' }),
      { ...make({ name: 'Gone', start: '2026-12-02', amount: '999' }), archived: true },
    ].forEach((i) => { state = saveItem(state, i); });
    const g = upcomingGroups(state, '2026-11-27');
    expect(Object.fromEntries(Object.entries(g).map(([k, list]) => [k, list.map((r) => r.item.name)]))).toEqual({ overdue: ['Late'], dueSoon: ['Soon'], next30: ['Month'], later: ['Far'] });
    const { rows, totals } = costSummary(state, '2026-11-27');
    expect(rows.map((r) => r.item.name)).toEqual(['Far', 'Soon', 'Month', 'Late']); // ties go by name
    expect(totals).toEqual({ AED: 12000 + 60000 + 120000, USD: 120000 });
  });
});

describe('calendar file', () => {
  test('text escaping and line folding follow RFC 5545', () => {
    expect(escapeText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne');
    const long = foldLine('x'.repeat(100)).split('\r\n');
    expect(long).toEqual(['x'.repeat(75), ` ${'x'.repeat(25)}`]);
    const wide = foldLine('SUMMARY:' + 'é'.repeat(60)).split('\r\n');
    wide.forEach((l) => expect(Buffer.byteLength(l, 'utf8')).toBeLessThanOrEqual(75));
    expect(wide.map((l, i) => (i ? l.slice(1) : l)).join('')).toBe('SUMMARY:' + 'é'.repeat(60));
  });

  test('repeat rules keep month ends and leap days', () => {
    expect(rrule({ start: '2026-01-15', unit: 'month', every: 1, end: null })).toBe('FREQ=MONTHLY');
    expect(rrule({ start: '2026-01-31', unit: 'month', every: 1, end: null })).toBe('FREQ=MONTHLY;BYMONTHDAY=-1');
    expect(rrule({ start: '2026-01-31', unit: 'month', every: 2, end: '2026-12-31' })).toBe('FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=-1;UNTIL=20261231');
    expect(rrule({ start: '2024-02-29', unit: 'year', every: 1, end: null })).toBe('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1');
    expect(rrule({ start: '2026-03-30', unit: 'year', every: 1, end: null })).toBe('FREQ=YEARLY');
    // No BYSETPOS anywhere: some calendar apps ignore it and show the event on several days a month.
    expect(rrule({ start: '2026-01-30', unit: 'month', every: 1, end: null })).toBeNull();
    expect(rrule({ start: '2026-01-01', unit: 'week', every: 2, end: null })).toBe('FREQ=WEEKLY;INTERVAL=2');
    expect(rrule({ start: '2026-01-01', unit: 'once', every: 1, end: null })).toBeNull();
  });

  test('monthly items on the 29th or 30th are written out date by date', () => {
    const item = make({ name: 'Salary loan', start: '2026-01-30' });
    const dates = expandedDates(item, '2026-11-28');
    expect(dates).toHaveLength(EXPANDED_COUNT);
    expect(dates.slice(0, 4)).toEqual(['2026-11-30', '2026-12-30', '2027-01-30', '2027-02-28']);
    expect(expandedDates(make({ start: '2026-01-30', end: '2027-01-31' }), '2026-11-28')).toEqual(['2026-11-30', '2026-12-30', '2027-01-30']);
    expect(expandedDates(make({ start: '2026-01-31' }), '2026-11-28')).toBeNull();

    const state = saveItem(saveItem(emptyState(), item), make({ name: 'Short', start: '2026-01-29', end: '2027-03-01' }));
    expect(coveredUntil(state, '2026-11-28')).toBe(dates[EXPANDED_COUNT - 1]); // only items that keep going count
    const ics = buildIcs(state, '2026-11-28');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(EXPANDED_COUNT + 4);
    expect(ics).toContain(`UID:${item.id}-20270228@dxjsutils`);
    expect(ics).not.toContain('RRULE');
  });

  test('alarms fire at 9 am', () => {
    expect(alarmTrigger(0)).toBe('PT9H');
    expect(alarmTrigger(1)).toBe('-PT15H');
    expect(alarmTrigger(3)).toBe('-P2DT15H');
  });

  test('the file has one event per item that is not archived', () => {
    let state = emptyState();
    const rent = make({ name: 'Rent, flat 4', amount: '7500', leadDays: '3' });
    const trial = make({ kind: 'trial', name: 'Music', start: '2026-12-10', leadDays: '0' });
    state = saveItem(saveItem(saveItem(state, rent), trial), { ...make({ name: 'Old' }), archived: true });
    const ics = buildIcs(state, '2026-11-27', new Date(Date.UTC(2026, 10, 27, 9, 0, 0)));
    expect(ics.split('\r\n').every((l) => !l.includes('\n'))).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain(`UID:${rent.id}@dxjsutils`);
    expect(ics).toContain('DTSTAMP:20261127T090000Z');
    expect(ics).toContain('SUMMARY:Pay Rent\\, flat 4 (AED 7500.00)');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261202');
    expect(ics).toContain('TRIGGER:-P2DT15H');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261209'); // the day before the trial charges
    expect(ics).not.toContain('Old');
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(3);
  });

  test('marking something paid does not make the calendar out of date, editing does', () => {
    const item = make({});
    const state = saveItem(emptyState(), item);
    const print = fingerprint(state);
    expect(fingerprint(saveItem(state, markDone(item, 'paid', '2026-12-01')))).toBe(print);
    expect(fingerprint(saveItem(state, { ...item, name: 'Flat rent' }))).not.toBe(print);
  });
});

describe('storage', () => {
  beforeEach(() => localStorage.clear());

  test('backups are checked before they replace anything', () => {
    const state = saveItem(emptyState(), make({ amount: '10' }));
    expect(validateState(state)).toBeNull();
    expect(parseBackup(JSON.stringify(state)).state).toEqual(state);
    expect(parseBackup('nope').error).toMatch(/JSON/);
    expect(parseBackup('[]').error).toMatch(/not a Due Dates backup/);
    expect(validateState({ ...state, version: 2 })).toMatch(/different version/);
    expect(validateState({ ...state, items: [{ ...state.items[0], amount: -5 }] })).toMatch(/bad amount/);
    expect(validateState({ ...state, items: [state.items[0], state.items[0]] })).toMatch(/duplicate/);
    expect(validateState({ ...state, items: [{ ...state.items[0], kind: 'trial' }] })).toMatch(/bad schedule/);
  });

  test('unreadable data is set aside, never overwritten', () => {
    localStorage.setItem(STORAGE_KEY, '{"broken":');
    const res = loadState();
    expect(res.state).toEqual(emptyState());
    expect(res.recoverable).toBe(true);
    expect(localStorage.getItem(RECOVERY_KEY)).toBe('{"broken":');
    expect(saveState(res.state)).toBe(true);
    expect(loadState().warning).toBeUndefined();
  });
});

describe('Due Dates screen', () => {
  let el;
  let root;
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
  const save = () => act(() => el.querySelector('form.em-form-panel').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY));

  beforeEach(() => {
    localStorage.clear();
    el = document.createElement('div');
    document.body.appendChild(el);
    act(() => {
      root = createRoot(el);
      root.render(React.createElement(DueDates));
    });
  });
  afterEach(() => {
    act(() => root.unmount());
    el.remove();
    localStorage.clear();
  });

  test('first run explains itself and every tab renders while empty', () => {
    expect(el.querySelector('h2').textContent).toMatch(/Due Dates/);
    expect(el.textContent).toMatch(/Nothing to track yet/);
    ['All items', 'Costs', 'Reminders & backup', 'Upcoming'].forEach((tab) => {
      click(tab);
      expect(button(tab).getAttribute('aria-selected')).toBe('true');
    });
  });

  test('add a bill, mark it paid, undo, and it is all saved', () => {
    click('Add bill');
    save();
    expect(el.textContent).toMatch(/Give it a name/);
    type(field('dd-name'), 'Phone plan');
    type(field('dd-amount'), '199');
    save();
    expect(el.textContent).toMatch(/Saved Phone plan/);
    expect(el.textContent).toMatch(/Due soon/); // due today with a 3-day warning
    expect(el.querySelector('[role=tab]').textContent).toBe('Upcoming (1 need attention)');
    expect(saved().items[0]).toMatchObject({ name: 'Phone plan', amount: 19900, paidThrough: null });

    click('Mark paid: Phone plan');
    expect(saved().items[0].paidThrough).toBe(today());
    expect(el.textContent).not.toMatch(/Due soon/);
    click('Undo');
    expect(saved().items[0].paidThrough).toBeNull();

    click('Costs');
    expect(el.textContent).toMatch(/2,388\.00/);
    click('Reminders & backup');
    expect(el.textContent).toMatch(/Download calendar file/);
  });

  test('only a saved calendar file counts as exported, and an edit makes it stale', async () => {
    const state = saveItem(emptyState(), make({ name: 'Rent', start: shiftDays(today(), 10) }));
    act(() => root.unmount());
    saveState(state);
    act(() => {
      root = createRoot(el);
      root.render(React.createElement(DueDates));
    });
    expect(el.textContent).toMatch(/can only remind you while it is open/);

    // Cancelling the browser's Save dialog changes nothing.
    window.showSaveFilePicker = jest.fn(() => Promise.reject(Object.assign(new Error('cancel'), { name: 'AbortError' })));
    await act(async () => button('Export to calendar').click());
    expect(window.showSaveFilePicker).toHaveBeenCalled();
    expect(saved().lastExport).toBeNull();
    expect(el.textContent).toMatch(/can only remind you while it is open/);
    expect(el.textContent).not.toMatch(/Calendar file/);
    delete window.showSaveFilePicker;

    // Without a Save dialog it falls back to a download, which counts.
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => {};
    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await act(async () => button('Export to calendar').click());
    expect(clickSpy).toHaveBeenCalled();
    expect(saved().lastExport.fingerprint).toBe(fingerprint(saved()));
    expect(el.textContent).toMatch(/Calendar file downloaded/);
    expect(el.textContent).not.toMatch(/can only remind you/);

    click('Edit Rent');
    type(field('dd-name'), 'Flat rent');
    save();
    expect(el.textContent).toMatch(/your calendar is out of date/);
    clickSpy.mockRestore();
    URL.createObjectURL = realCreate;
    URL.revokeObjectURL = realRevoke;
  });
});
