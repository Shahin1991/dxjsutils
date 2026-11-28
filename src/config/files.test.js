const { safeFileName, filtersFor, uniqueName } = require('../../public/fileNames');
const { saveFile, saveFiles, FILE_SAVED_EVENT } = require('../utils/files');
const { downloadFile } = require('../utils/clipboard');

// jsdom's Blob has no arrayBuffer(); Electron and browsers do.
if (!Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function arrayBuffer() {
    return new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.readAsArrayBuffer(this);
    });
  };
}

const events = [];
const onSaved = (e) => events.push(e.detail);
beforeEach(() => {
  events.length = 0;
  window.addEventListener(FILE_SAVED_EVENT, onSaved);
  delete window.electron;
  delete window.showSaveFilePicker;
  delete window.showDirectoryPicker;
  URL.createObjectURL = jest.fn(() => 'blob:x');
  URL.revokeObjectURL = jest.fn();
});
afterEach(() => window.removeEventListener(FILE_SAVED_EVENT, onSaved));

test('safeFileName keeps a plain name and strips paths and unsafe characters', () => {
  expect(safeFileName('report.pdf')).toBe('report.pdf');
  expect(safeFileName('../../etc/passwd')).toBe('passwd');
  expect(safeFileName('C:\\Users\\me\\a.txt')).toBe('a.txt');
  expect(safeFileName('a<b>c:d"e|f?g*.png')).toBe('a_b_c_d_e_f_g_.png');
  expect(safeFileName('.bashrc')).toBe('bashrc');
  expect(safeFileName('name. ')).toBe('name');
  expect(safeFileName('CON.txt')).toBe('_CON.txt');
  expect(safeFileName('line\nbreak.txt')).toBe('line_break.txt');
  expect(safeFileName('')).toBe('download');
  expect(safeFileName(undefined)).toBe('download');
  const long = safeFileName(`${'x'.repeat(300)}.json`);
  expect(long).toHaveLength(200);
  expect(long.endsWith('.json')).toBe(true);
});

test('filtersFor lists the file type first, then all files', () => {
  expect(filtersFor('chart.png')).toEqual([{ name: 'PNG file', extensions: ['png'] }, { name: 'All files', extensions: ['*'] }]);
  expect(filtersFor('README')).toEqual([{ name: 'All files', extensions: ['*'] }]);
});

test('desktop: sends the bytes to the main process and announces the saved path', async () => {
  const saveFileIpc = jest.fn(async () => ({ path: '/Users/me/Downloads/notes.md' }));
  window.electron = { saveFile: saveFileIpc };
  const res = await saveFile('notes.md', 'héllo', 'text/markdown');
  expect(res).toEqual({ ok: true, status: 'saved', name: 'notes.md', path: '/Users/me/Downloads/notes.md' });
  const [name, bytes] = saveFileIpc.mock.calls[0];
  expect(name).toBe('notes.md');
  expect(Buffer.from(bytes).toString('utf8')).toBe('héllo');
  expect(events).toEqual([res]);
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

test('desktop: a cancelled dialog saves nothing and announces nothing', async () => {
  window.electron = { saveFile: async () => ({ canceled: true }) };
  const res = await downloadFile('a.txt', 'x');
  expect(res).toMatchObject({ ok: false, status: 'canceled' });
  expect(events).toEqual([]);
});

test('desktop: a write error is reported, not swallowed into a download', async () => {
  window.electron = { saveFile: async () => { throw new Error('EACCES: permission denied'); } };
  const res = await saveFile('a.txt', 'x');
  expect(res).toMatchObject({ ok: false, status: 'error', message: 'EACCES: permission denied' });
  expect(events).toHaveLength(1);
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

test('browser: uses the Save dialog when available, and treats Escape as cancel', async () => {
  const chunks = [];
  const writable = { write: jest.fn(async (b) => chunks.push(b)), close: jest.fn(async () => {}) };
  window.showSaveFilePicker = jest.fn(async () => ({ name: 'picked.csv', createWritable: async () => writable }));
  const res = await saveFile('data.csv', 'a,b', 'text/csv');
  expect(res).toEqual({ ok: true, status: 'saved', name: 'picked.csv' });
  expect(window.showSaveFilePicker.mock.calls[0][0]).toEqual({
    suggestedName: 'data.csv',
    types: [{ description: 'CSV file', accept: { 'text/csv': ['.csv'] } }],
  });
  expect(writable.close).toHaveBeenCalled();

  window.showSaveFilePicker = jest.fn(async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }); });
  expect(await saveFile('data.csv', 'a,b')).toMatchObject({ status: 'canceled' });
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

test('browser: falls back to a download when the dialog is unavailable or refused', async () => {
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  expect(await saveFile('a.txt', 'x')).toEqual({ ok: true, status: 'downloaded', name: 'a.txt' });
  window.showSaveFilePicker = jest.fn(async () => { throw Object.assign(new Error('no gesture'), { name: 'SecurityError' }); });
  expect(await saveFile('b.txt', 'x')).toMatchObject({ status: 'downloaded' });
  expect(click).toHaveBeenCalledTimes(2);
  click.mockRestore();
});

test('SaveNotice shows where a file went, with Show in folder on the desktop', () => {
  const React = require('react');
  const { createRoot } = require('react-dom/client');
  const { act } = require('react');
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { SaveNotice } = require('../components/SaveNotice');
  const show = jest.fn(async () => true);
  window.electron = { showSavedFile: show };
  const el = document.createElement('div');
  act(() => createRoot(el).render(React.createElement(SaveNotice)));
  expect(el.textContent).toBe('');

  act(() => {
    window.dispatchEvent(new CustomEvent(FILE_SAVED_EVENT, { detail: { ok: true, status: 'saved', name: 'a.pdf', path: '/Users/me/Docs/a.pdf' } }));
  });
  expect(el.textContent).toContain('Saved a.pdf in /Users/me/Docs');
  act(() => el.querySelector('.save-notice-btn').click());
  expect(show).toHaveBeenCalledWith('/Users/me/Docs/a.pdf');

  act(() => {
    window.dispatchEvent(new CustomEvent(FILE_SAVED_EVENT, { detail: { ok: false, status: 'error', name: 'b.txt', message: 'Disk full' } }));
  });
  expect(el.textContent).toContain("Couldn't save b.txt: Disk full");
  expect(el.querySelector('.save-notice-btn')).toBeNull();
  act(() => el.querySelector('.save-notice-close').click());
  expect(el.textContent).toBe('');
});

test('uniqueName adds a number until the name is free', () => {
  const taken = new Set(['a.pdf', 'a (2).pdf', 'notes']);
  expect(uniqueName('b.pdf', (n) => taken.has(n))).toBe('b.pdf');
  expect(uniqueName('a.pdf', (n) => taken.has(n))).toBe('a (3).pdf');
  expect(uniqueName('notes', (n) => taken.has(n))).toBe('notes (2)');
});

test('saveFiles: desktop sends every file in one call and announces the folder', async () => {
  const ipc = jest.fn(async (files) => ({ dir: '/Users/me/Out', paths: files.map((f) => `/Users/me/Out/${f.name}`) }));
  window.electron = { saveFilesToFolder: ipc };
  const res = await saveFiles([{ name: 'a-part-01.pdf', content: 'one' }, { name: 'a-part-02.pdf', content: new Blob(['two']) }]);
  expect(res).toEqual({ ok: true, status: 'saved', name: '2 files', count: 2, dir: '/Users/me/Out', path: '/Users/me/Out/a-part-01.pdf' });
  expect(ipc.mock.calls[0][0].map((f) => [f.name, Buffer.from(f.bytes).toString()])).toEqual([['a-part-01.pdf', 'one'], ['a-part-02.pdf', 'two']]);
  expect(events).toEqual([res]);

  window.electron = { saveFilesToFolder: async () => ({ canceled: true }) };
  expect(await saveFiles([{ name: 'x', content: 'x' }])).toMatchObject({ ok: false, status: 'canceled', name: '1 file' });
});

test('saveFiles: browser folder picker never overwrites, and falls back to downloads', async () => {
  const written = {};
  const existing = ['a.png'];
  window.showDirectoryPicker = jest.fn(async () => ({
    name: 'Pictures',
    async *keys() { yield* existing; },
    getFileHandle: async (name) => ({ createWritable: async () => ({ write: async (b) => { written[name] = b; }, close: async () => {} }) }),
  }));
  const res = await saveFiles([{ name: 'a.png', content: '1' }, { name: 'A.png', content: '2' }, { name: 'b.png', content: '3' }]);
  expect(Object.keys(written)).toEqual(['a (2).png', 'A (3).png', 'b.png']);
  expect(res).toMatchObject({ ok: true, status: 'saved', dir: 'Pictures', count: 3 });

  delete window.showDirectoryPicker;
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  expect(await saveFiles([{ name: 'a', content: '1' }, { name: 'b', content: '2' }])).toMatchObject({ status: 'downloaded', count: 2 });
  expect(click).toHaveBeenCalledTimes(2);
  click.mockRestore();
});
