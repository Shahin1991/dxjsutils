import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TextDecoder, TextEncoder } from 'util';
import { webcrypto } from 'crypto';
import { TEMPLATES, applyFormat, blankField, blankType, checkValue, exportType, finishType, importType, typeFromTemplate, typeProblem, visibleFields } from '../utilities/myRecords/utils/types';
import { blankRecord, dataProblem, emptyData, finishRecord, remindersOf, removeType, saveRecord, saveType, usedFields, validateStored } from '../utilities/myRecords/utils/records';
import { DueDates } from '../utilities/dueDates/DueDates';
import { loadRecordItems } from '../utilities/myRecords/utils/reminders';
import { buildIcs, fingerprint } from '../utilities/dueDates/utils/ics';
import { collectBackup, entryProblem } from '../utilities/backupRestore/utils/backup';

// Loaded after the globals below exist: the encryption code needs TextEncoder, which jsdom lacks.
const aes = () => require('../utilities/textEncryption/utils/aes');
const store = () => require('../utilities/myRecords/utils/store');
const mountRecords = () => mount(require('../utilities/myRecords/MyRecords').MyRecords);

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.TextDecoder = globalThis.TextDecoder || TextDecoder;
globalThis.TextEncoder = globalThis.TextEncoder || TextEncoder;
if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });

const template = (key) => typeFromTemplate(TEMPLATES.find((t) => t.key === key));
const FAST = { iterations: 1000 };

// A licence record saved the way the form does it.
function withLicence(expires = '2027-08-14') {
  const type = template('uae-driving-licence');
  const { record, errors } = finishRecord({ ...blankRecord(type), title: "Sara's licence", values: { 'f-number': '1234567', 'f-expires': expires } }, type);
  if (errors) throw new Error(JSON.stringify(errors));
  return { type, record, data: saveRecord(emptyData(), record, type) };
}

beforeEach(() => localStorage.clear());

describe('formats', () => {
  test.each([
    ['AAAAA9999A', 'abcde1234f', 'ABCDE1234F'],
    ['AAAAA9999A', 'ABCDE 1234 F', 'ABCDE1234F'],
    ['999-9999-9999999-9', '784199012345671', '784-1990-1234567-1'],
    ['999-9999-9999999-9', '784-1990-1234567-1', '784-1990-1234567-1'],
    ['XY-**9', 'xy-a17', 'XY-A17'],
    ['AAAAA9999A', 'ABC123', null],
    ['AAAAA9999A', 'ABCDE1234FG', null],
    ['XY-99', '12', null], // letters that are part of the format can't be skipped
  ])('%s with %s', (format, value, result) => expect(applyFormat(format, value)).toBe(result));
});

describe('record types', () => {
  test('every ready-made type is valid', () => {
    TEMPLATES.forEach((t) => expect([t.key, typeProblem(typeFromTemplate(t))]).toEqual([t.key, null]));
  });

  test('a type the app has never heard of works from definition to record', () => {
    const draft = { ...blankType(), name: ' Gym membership ', fields: [
      { ...blankField(), label: 'Member no.', format: 'AA-999', required: true },
      { ...blankField(), label: 'Plan', kind: 'choice', options: ['Gold', '', ' Silver '] },
      { ...blankField(), label: 'Ends', kind: 'date', remind: 14 },
    ] };
    const { type, error } = finishType(draft);
    expect(error).toBeUndefined();
    expect(type.fields[1].options).toEqual(['Gold', 'Silver']);
    const [no, plan, ends] = type.fields.map((x) => x.id);
    expect(finishRecord({ ...blankRecord(type), title: 'Gym', values: { [no]: 'x', [ends]: '2027-02-30' } }, type).errors).toEqual({
      [no]: expect.stringContaining('should look like AA-999'), [ends]: expect.stringContaining('valid date'),
    });
    const { record } = finishRecord({ ...blankRecord(type), title: 'Gym', values: { [no]: 'gm123', [plan]: 'Gold', [ends]: '2027-03-01' } }, type);
    expect(record.values[no]).toBe('GM-123');
    expect(remindersOf(saveRecord(emptyData(), record, type))).toEqual([{ recordId: record.id, fieldId: ends, name: 'Gym', label: 'Ends', date: '2027-03-01', leadDays: 14 }]);
  });

  test('unusable types are refused with a reason', () => {
    const withFields = (fields) => finishType({ ...blankType(), name: 'T', fields }).error;
    expect(withFields([{ ...blankField(), label: '' }])).toMatch(/needs a name/);
    expect(withFields([{ ...blankField(), label: 'A' }, { ...blankField(), label: 'a ' }])).toMatch(/two fields are called/);
    expect(withFields([{ ...blankField(), label: 'A', kind: 'choice', options: [''] }])).toMatch(/choices/);
    expect(withFields([{ ...blankField(), label: 'A', kind: 'date', remind: '' }])).toMatch(/reminder/);
    expect(withFields([])).toMatch(/fields/);
  });

  test('exporting shares the fields and nothing else, and imports as a new type', () => {
    const { type } = withLicence();
    const text = exportType({ ...type, fields: [...type.fields, { ...blankField(), label: 'Old', removed: true }] });
    expect(text).not.toMatch(/Sara|1234567|Old/);
    const { type: back } = importType(text);
    expect(back.id).not.toBe(type.id);
    expect(back.fields).toEqual(type.fields);
    expect(importType('nope').error).toMatch(/not JSON/);
    expect(importType('{"app":"dxjsutils","kind":"record-type","format":1,"type":{"name":"x","icon":"y","fields":[{"id":"f-a","label":"A","kind":"__proto__"}]}}').error).toMatch(/can't be used/);
    expect(importType('{"app":"dxjsutils","kind":"record-type","format":1,"type":{"name":"x","icon":"y","fields":[null]}}').error).toBeTruthy();
  });

  test('numbers may use separators, but words are refused', () => {
    const field = { ...blankField(), label: 'N', kind: 'number' };
    ['12', '-3.5', '1,250', '1 250 000.75'].forEach((v) => expect(checkValue(field, v)).toEqual({ value: v }));
    expect(checkValue(field, 'ten').error).toMatch(/number/);
  });
});

test('removing a field hides its value and keeps it through an edit; a type in use cannot be deleted', () => {
  const { type, record, data } = withLicence();
  const without = { ...type, fields: type.fields.map((x) => (x.id === 'f-number' ? { ...x, removed: true } : x)) };
  expect(visibleFields(without).some((x) => x.id === 'f-number')).toBe(false);
  const edited = finishRecord({ ...record, title: 'New name' }, without).record;
  expect(edited.values['f-number']).toBe('1234567');
  expect(usedFields(data, type.id).has('f-number')).toBe(true);
  expect(removeType(data, type.id)).toBe(data);
  expect(dataProblem(saveType(data, without))).toBeNull();
});

describe('storage and the lock', () => {
  test('locked data hides everything but names and reminder dates, and opens only with the passphrase', async () => {
    const { data } = withLicence();
    const s = store();
    expect(await s.saveStore(data, 'correct horse', FAST)).toBe(true);
    const raw = localStorage.getItem(s.STORAGE_KEY);
    expect(raw).not.toContain('1234567');
    expect(raw).not.toContain('Traffic');
    const { locked } = s.loadStore();
    await expect(s.unlock(locked, 'wrong')).rejects.toThrow(/Wrong passphrase/);
    expect(await s.unlock(locked, 'correct horse')).toEqual(data);
    expect(loadRecordItems()).toHaveLength(1); // reminders still work
    expect(entryProblem(s.STORAGE_KEY, raw)).toBeNull(); // and it can be backed up
    expect(collectBackup(localStorage).data[s.STORAGE_KEY]).toBe(raw);
  });

  test('turning the lock on removes an unlocked copy kept by a restore', () => {
    const s = store();
    localStorage.setItem('backup:undo', JSON.stringify({ at: 'x', previous: { theme: 'dark' } }));
    s.dropUnlockedCopies();
    expect(localStorage.getItem('backup:undo')).not.toBeNull();
    localStorage.setItem('backup:undo', JSON.stringify({ at: 'x', previous: { myRecords: '{}' } }));
    s.dropUnlockedCopies();
    expect(localStorage.getItem('backup:undo')).toBeNull();
  });

  test('unreadable data is set aside, and damaged data is refused', () => {
    const s = store();
    localStorage.setItem(s.STORAGE_KEY, '{"version":1,"data":{}}');
    expect(s.loadStore()).toMatchObject({ data: emptyData(), recoverable: true });
    expect(localStorage.getItem(s.RECOVERY_KEY)).toBe('{"version":1,"data":{}}');
    expect(loadRecordItems()).toEqual([]);
    const { data } = withLicence();
    expect(validateStored({ version: 1, reminders: [], data })).toBeNull();
    expect(validateStored({ version: 1, reminders: [], data: { ...data, types: [] } })).toMatch(/damaged/);
    expect(validateStored({ version: 1, reminders: [], locked: 'x', data })).toMatch(/damaged/);
  });
});

// ---- On screen ----

function mount(Component) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => root.render(React.createElement(Component)));
  const button = (text) => [...el.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.textContent).includes(text));
  const click = (text) => act(() => button(text).click());
  const type = (selector, value) => act(() => {
    const input = el.querySelector(selector);
    const proto = { TEXTAREA: HTMLTextAreaElement, SELECT: HTMLSelectElement }[input.tagName] || HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  const until = async (check) => {
    for (let i = 0; i < 200 && !check(); i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 25)); }); // eslint-disable-line no-await-in-loop
    expect(check()).toBeTruthy();
  };
  return { el, root, button, click, type, until };
}

test('add a licence, see it hidden until shown, then find its date in Due Dates', async () => {
  const s = store();
  const { el, root, click, type, until } = mountRecords();
  click('Add your first record');
  click('UAE Driving Licence');
  click('Save');
  expect(el.textContent).toContain('Enter Licence number.');
  type('#mr-title', "Sara's licence");
  type('#mr-f-number', '1234567');
  type('#mr-f-expires', '2099-08-14');
  click('Save');
  expect(el.textContent).toContain("Sara's licence");
  expect(el.textContent).not.toContain('1234567');
  click('Show Licence number');
  expect(el.textContent).toContain('1234567');
  await until(() => localStorage.getItem(s.STORAGE_KEY));
  act(() => root.unmount());

  const due = mount(DueDates);
  expect(due.el.textContent).toContain('Expiry date: ');
  expect(due.el.textContent).toContain('From My Records');
  expect(due.button('Open record')).toBeTruthy();
  expect(due.button('Renewed')).toBeUndefined(); // it is changed in My Records
  expect(localStorage.getItem('dueDates') || '').not.toContain('Sara'); // never copied
});

test('make a new type on screen and use it', () => {
  const { el, click, type } = mountRecords();
  click('Record types');
  click('New record type');
  type('#mr-type-name', 'Library card');
  type('[data-field-name]', 'Card number');
  click('Add a field');
  const kinds = el.querySelectorAll('select');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(kinds[1], 'date');
    kinds[1].dispatchEvent(new Event('change', { bubbles: true }));
  });
  click('Save record type');
  expect(el.querySelector('[role=alert]').textContent).toMatch(/field needs a name/);
  const names = el.querySelectorAll('[data-field-name]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(names[1], 'Renew by');
    names[1].dispatchEvent(new Event('input', { bubbles: true }));
  });
  click('Save record type');
  expect(el.textContent).toContain('Card number, Renew by');
  act(() => [...el.querySelectorAll('[role=tab]')][0].click());
  click('Add your first record');
  click('Library card');
  expect([...el.querySelectorAll('label')].map((l) => l.textContent)).toEqual(['Name for this record (required)', 'Card number', 'Renew by']);
});

test('locked records ask for the passphrase, refuse a wrong one and lock again', async () => {
  const { data } = withLicence('2099-08-14');
  const s = store();
  await s.saveStore(data, 'correct horse', FAST);
  const { el, click, type, until } = mountRecords();
  expect(el.textContent).toContain('Your records are locked');
  expect(el.textContent).not.toContain('Sara');
  type('#mr-pass', 'nope');
  click('Unlock');
  await until(() => el.querySelector('[role=alert]'));
  expect(el.querySelector('[role=alert]').textContent).toMatch(/not right/);
  type('#mr-pass', 'correct horse');
  click('Unlock');
  await until(() => el.textContent.includes("Sara's licence"));
  await act(async () => { [...el.querySelectorAll('button')].find((b) => b.textContent.includes('Lock now')).click(); });
  await until(() => el.textContent.includes('Your records are locked'));
  expect(el.textContent).not.toContain('Sara');
  expect(aes().ITERATIONS).toBeGreaterThanOrEqual(600000); // what real saves use
});

test('calendar entries name the field, and existing Due Dates fingerprints are unchanged', () => {
  const { data } = withLicence();
  store().saveStore(data, null);
  const settings = { currency: 'AED', shift: false, weekend: [6, 0], notify: false };
  const items = [require('../utilities/myRecords/utils/records').dueDatesItem(remindersOf(data)[0])];
  expect(buildIcs({ settings, items }, '2026-12-27')).toContain("SUMMARY:Sara's licence: Expiry date");
  const { source, label, ...plain } = items[0];
  expect(fingerprint({ items: [plain] })).not.toBe(fingerprint({ items }));
  expect(fingerprint({ items: [{ ...plain, label: 'x' }] })).toBe(fingerprint({ items: [plain] }));
});
