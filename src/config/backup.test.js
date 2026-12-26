import { webcrypto } from 'crypto';
import { TextEncoder, TextDecoder } from 'util';

Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
Object.assign(globalThis, { TextEncoder, TextDecoder });

const b = require('../utilities/backupRestore/utils/backup');
const { emptyState: emptyLedger } = require('../utilities/expenseManager/utils/ledger');
const { emptyState: emptyDueDates } = require('../utilities/dueDates/utils/items');

// A Storage-like object; setItem can be made to fail to simulate a full disk.
function fakeStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  const s = {
    failOn: null,
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => {
      if (s.failOn && s.failOn(k)) throw new Error('QuotaExceededError');
      m.set(k, String(v));
    },
    removeItem: (k) => m.delete(k),
    dump: () => Object.fromEntries(m),
  };
  return s;
}

const NOW = new Date('2026-11-28T10:00:00Z');
const ledger = JSON.stringify(emptyLedger());
const due = JSON.stringify(emptyDueDates());

test('a backup holds every stored value exactly, except caches and backup bookkeeping', () => {
  const s = fakeStorage({
    expenseManager: ledger, theme: 'light', favorites: '["calculator"]', 'some-future-tool': 'x',
    'currencyRates:usd': '{"big":"cache"}', 'backup:lastAt': '2026-01-01T00:00:00Z', 'backup:undo': '{}',
  });
  const backup = b.collectBackup(s, NOW);
  expect(backup).toEqual({
    app: 'dxjsutils', kind: 'backup', format: 1, exportedAt: '2026-11-28T10:00:00.000Z',
    data: { expenseManager: ledger, favorites: '["calculator"]', 'some-future-tool': 'x', theme: 'light' },
  });
  expect(b.backupFileName(new Date(2026, 0, 5))).toBe('tool-hangar-backup-2026-01-05.json');
});

test('parseBackup accepts only Tool Hangar backups of a known format', () => {
  const good = JSON.stringify(b.collectBackup(fakeStorage({ theme: 'dark' }), NOW));
  expect(b.parseBackup(good).data).toEqual({ theme: 'dark' });
  expect(() => b.parseBackup('nope')).toThrow(/not JSON/);
  expect(() => b.parseBackup('{"app":"other"}')).toThrow(/not a Tool Hangar backup/);
  expect(() => b.parseBackup(JSON.stringify({ app: 'dxjsutils', kind: 'backup', format: 2, data: {} }))).toThrow(/newer version/);
  expect(() => b.parseBackup(JSON.stringify({ app: 'dxjsutils', kind: 'backup', format: 1, data: { theme: 1 } }))).toThrow(/damaged/);
  // An Expense Manager backup file (the tool's own format) is not an app backup.
  expect(() => b.parseBackup(ledger)).toThrow(/not a Tool Hangar backup/);
});

test('planRestore compares with this device and flags entries that fail their tool check', () => {
  const backup = { data: { expenseManager: ledger, dueDates: '{"version":99}', theme: 'light', calendarNotes: '{}' } };
  const s = fakeStorage({ theme: 'dark', calendarNotes: '{}' });
  const rows = b.planRestore(backup, s);
  expect(rows.map((r) => [r.key, r.status, r.problem])).toEqual([
    ['calendarNotes', 'same', null],
    ['dueDates', 'new', 'This backup comes from a different version of Due Dates.'],
    ['expenseManager', 'new', null],
    ['theme', 'different', null],
  ]);
  expect(rows[2].label).toBe('Expense Manager records');
  expect(b.entryProblem('expenseManager', '{oops')).toBe('The data is damaged.');
  expect(b.entryProblem('dueDates', due)).toBeNull();
});

test('applyRestore writes only chosen, valid entries, and undo puts back exactly what was there', () => {
  const backup = { data: { theme: 'light', expenseManager: ledger, dueDates: '{"version":99}', 'backup:lastAt': 'x' } };
  const s = fakeStorage({ theme: 'dark', favorites: '["a"]' });
  const written = b.applyRestore(backup, ['theme', 'expenseManager', 'dueDates', 'backup:lastAt', 'missing'], s, NOW);
  expect(written).toEqual(['theme', 'expenseManager']);
  expect(s.getItem('theme')).toBe('light');
  expect(s.getItem('expenseManager')).toBe(ledger);
  expect(s.getItem('dueDates')).toBeNull();
  expect(s.getItem('backup:lastAt')).toBeNull();
  expect(b.readUndo(s).at).toBe(NOW.toISOString());

  expect(b.undoRestore(s)).toBe(true);
  expect(s.dump()).toEqual({ theme: 'dark', favorites: '["a"]' });
  expect(b.undoRestore(s)).toBe(false);
});

test('a restore that runs out of space changes nothing', () => {
  const backup = { data: { theme: 'light', calendarNotes: '{"2026-01-01":"x"}' } };
  const s = fakeStorage({ theme: 'dark' });
  s.failOn = (k) => k === 'calendarNotes';
  expect(() => b.applyRestore(backup, ['theme', 'calendarNotes'], s, NOW)).toThrow(/not enough storage space/);
  s.failOn = null;
  expect(s.dump()).toEqual({ theme: 'dark' });
});

test('the reminder waits 30 days from the last backup, or from when records first appeared', () => {
  const day = 24 * 60 * 60 * 1000;
  const at = (days) => new Date(NOW.getTime() + days * day);
  const s = fakeStorage({ theme: 'dark' });
  expect(b.backupReminder(s, NOW)).toBeNull(); // settings only: nothing worth reminding about

  s.setItem('expenseManager', ledger);
  expect(b.backupReminder(s, NOW)).toBeNull(); // first sighting is recorded
  expect(b.backupReminder(s, at(29))).toBeNull();
  expect(b.backupReminder(s, at(30))).toEqual({ days: 30, never: true });

  b.snoozeReminder(s, at(30));
  expect(b.backupReminder(s, at(36))).toBeNull();
  expect(b.backupReminder(s, at(37))).toEqual({ days: 37, never: true });

  b.recordBackup(s, at(37));
  expect(b.lastBackupAt(s)).toEqual(at(37));
  expect(b.backupReminder(s, at(66))).toBeNull();
  expect(b.backupReminder(s, at(67))).toEqual({ days: 30, never: false });
  expect(b.backupReminder(fakeStorage({ usefulLinks: '[]' }), NOW)).toBeNull();
});

test('Backup & Restore screen: back up, restore into a fresh device, then undo', async () => {
  const React = require('react');
  const { createRoot } = require('react-dom/client');
  const { act } = require('react');
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!Blob.prototype.arrayBuffer) {
    Blob.prototype.arrayBuffer = function arrayBuffer() {
      return new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsArrayBuffer(this); });
    };
  }
  const reload = jest.fn();
  delete window.location;
  window.location = { reload, hash: '' };
  const saved = [];
  window.electron = { saveFile: async (name, data) => { saved.push({ name, data }); return { path: `/tmp/${name}` }; } };
  const { BackupRestore } = require('../utilities/backupRestore/BackupRestore');
  const until = async (check) => {
    for (let i = 0; i < 100 && !check(); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    }
    expect(check()).toBe(true);
  };
  const mount = () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    act(() => createRoot(el).render(React.createElement(BackupRestore)));
    return el;
  };
  const button = (el, re) => [...el.querySelectorAll('button')].find((x) => re.test(x.textContent));

  localStorage.clear();
  localStorage.setItem('expenseManager', ledger);
  localStorage.setItem('theme', 'light');
  let el = mount();
  expect(el.textContent).toContain('You have not saved a backup on this device yet.');
  expect(el.textContent).toContain('Expense Manager records');
  await act(async () => { button(el, /Save backup/).click(); });
  await until(() => el.textContent.includes('Backed up 2 items'));
  expect(saved[0].name).toMatch(/^tool-hangar-backup-\d{4}-\d\d-\d\d\.json$/);
  expect(localStorage.getItem('backup:lastAt')).not.toBeNull();

  // "New device": different theme, no expenses. Drop the backup in.
  localStorage.clear();
  localStorage.setItem('theme', 'dark');
  el = mount();
  const input = el.querySelector('input[type=file]');
  Object.defineProperty(input, 'files', { value: [new File([saved[0].data], saved[0].name, { type: 'application/json' })], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await until(() => el.textContent.includes('Choose what to restore'));
  expect(el.textContent).toContain('Will be replaced');
  expect(el.textContent).toContain('Not on this device');
  act(() => button(el, /Restore 2 items/).click());
  expect(reload).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('expenseManager')).toBe(ledger);
  expect(localStorage.getItem('theme')).toBe('light');

  // After the reload: confirmation, then undo.
  el = mount();
  expect(el.textContent).toContain(`Restored 2 items from ${saved[0].name}`);
  act(() => button(el, /Undo that restore/).click());
  expect(reload).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem('expenseManager')).toBeNull();
  expect(localStorage.getItem('theme')).toBe('dark');
  delete window.electron;
});

test('BackupReminder shows on the home screen when a backup is overdue', () => {
  const React = require('react');
  const { createRoot } = require('react-dom/client');
  const { act } = require('react');
  const { BackupReminder } = require('../components/BackupReminder');
  localStorage.clear();
  localStorage.setItem('dueDates', due);
  localStorage.setItem('backup:lastAt', '2020-01-01T00:00:00Z');
  const onBackUp = jest.fn();
  const el = document.createElement('div');
  act(() => createRoot(el).render(React.createElement(BackupReminder, { onBackUp })));
  expect(el.textContent).toMatch(/Your last backup was \d+ days ago/);
  act(() => [...el.querySelectorAll('button')].find((x) => /Back up now/.test(x.textContent)).click());
  expect(onBackUp).toHaveBeenCalled();
  act(() => [...el.querySelectorAll('button')].find((x) => /next week/.test(x.textContent)).click());
  expect(el.textContent).toBe('');
  expect(localStorage.getItem('backup:snoozeUntil')).not.toBeNull();
});

test('a passphrase-protected backup restores only with the passphrase', async () => {
  const React = require('react');
  const { createRoot } = require('react-dom/client');
  const { act } = require('react');
  const aes = require('../utilities/textEncryption/utils/aes');
  const reload = jest.fn();
  delete window.location;
  window.location = { reload, hash: '' };
  const saved = [];
  window.electron = { saveFile: async (name, data) => { saved.push({ name, data }); return { path: `/tmp/${name}` }; } };
  const { BackupRestore } = require('../utilities/backupRestore/BackupRestore');
  const until = async (check) => {
    for (let i = 0; i < 200 && !check(); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    }
    expect(check()).toBe(true);
  };
  const type = (input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const mount = () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    act(() => createRoot(el).render(React.createElement(BackupRestore)));
    return el;
  };
  const button = (el, re) => [...el.querySelectorAll('button')].find((x) => re.test(x.textContent));

  localStorage.clear();
  localStorage.setItem('calendarNotes', '{"2026-11-28":"dentist"}');
  let el = mount();
  act(() => el.querySelector('input[type=checkbox]').click());
  const [p1, p2] = el.querySelectorAll('input[type=password]');
  act(() => { type(p1, 'pw'); type(p2, 'pw'); });
  await act(async () => { button(el, /Save backup/).click(); });
  await until(() => el.textContent.includes('Backed up 1 item'));
  expect(saved[0].name).toMatch(/\.json\.dxenc$/);
  expect(aes.isEncryptedFile(saved[0].data)).toBe(true);
  expect(new TextDecoder().decode(saved[0].data)).not.toContain('dentist');

  localStorage.clear();
  el = mount();
  const input = el.querySelector('input[type=file]');
  Object.defineProperty(input, 'files', { value: [new File([saved[0].data], saved[0].name)], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await until(() => el.textContent.includes('is protected'));
  type(el.querySelector('input[type=password]'), 'wrong');
  await act(async () => { el.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await until(() => el.textContent.includes('Wrong passphrase'));
  act(() => type(el.querySelector('input[type=password]'), 'pw'));
  await act(async () => { el.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await until(() => el.textContent.includes('Choose what to restore'));
  act(() => button(el, /Restore 1 item/).click());
  expect(localStorage.getItem('calendarNotes')).toBe('{"2026-11-28":"dentist"}');
  expect(reload).toHaveBeenCalled();
  delete window.electron;
}, 60000);
