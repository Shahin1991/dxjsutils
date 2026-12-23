// Electron smoke check for the production build. Run with `npm run smoke` after `npm run build`.
// It loads build/index.html with the real preload and security setup, opens every utility, and
// fails if any Content Security Policy violation, page error or console error appears. It also checks
// that new windows and navigation away from the app are sent to the system browser, and that a tool's
// export reaches disk through the Save dialog handlers (with a stand-in dialog).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, BrowserWindow, nativeImage } = require('electron');
const { appRootFor } = require('../public/urlPolicy');
const { hardenApp, handleTrusted } = require('../public/security');
const { registerFileSave } = require('../public/fileSave');

const ROOT_DIR = path.join(__dirname, '..');
const BUILD = path.join(ROOT_DIR, 'build');
const APP_ROOT = appRootFor({ isDev: false, buildDir: BUILD });
const opened = [];
hardenApp({ appRoot: APP_ROOT, openExternal: async (url) => { opened.push(url); } });

// The real save handlers, with a Save dialog that always picks a temporary folder.
const SAVE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dxjsutils-smoke-'));
const shown = [];
registerFileSave((channel, fn) => handleTrusted(APP_ROOT, channel, fn), {
  dialog: {
    showSaveDialog: async (_win, opts) => ({ canceled: false, filePath: path.join(SAVE_DIR, path.basename(opts.defaultPath)) }),
    showOpenDialog: async () => ({ canceled: false, filePaths: [SAVE_DIR] }),
  },
  shell: { showItemInFolder: (p) => shown.push(p) },
  defaultDir: () => SAVE_DIR,
});

// Stand-ins for every other IPC channel the preload uses, behind the same sender check as electron.js.
const channels = [...fs.readFileSync(path.join(__dirname, '../public/preload.js'), 'utf8').matchAll(/invoke\('([^']+)'/g)].map((m) => m[1]);
new Set(channels.filter((c) => !/^files?-/.test(c))).forEach((channel) => handleTrusted(APP_ROOT, channel, () => (channel === 'clipboard-read' ? '' : { error: 'Not available in the smoke check' })));

const ids = [...fs.readFileSync(path.join(ROOT_DIR, 'src/config/utilities.js'), 'utf8').matchAll(/\{ id: "([^"]+)"/g)].map((m) => m[1]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const fail = (msg) => { failures.push(msg); console.log(`  ✕ ${msg}`); };
const pass = (msg) => console.log(`  ✓ ${msg}`);

async function main() {
  await app.whenReady();
  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 820,
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(ROOT_DIR, 'public/preload.js') },
  });
  let current = 'startup';
  const problems = [];
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 3) problems.push(`[${current}] console error: ${message}`);
  });
  win.webContents.on('render-process-gone', (_e, d) => problems.push(`[${current}] renderer gone: ${d.reason}`));
  await win.loadURL(new URL('index.html', APP_ROOT).href);
  await win.webContents.executeJavaScript(`
    window.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violations.push(e.violatedDirective + ' ' + e.blockedURI));
    window.addEventListener('error', (e) => window.__violations.push('page error: ' + e.message));
    true`);

  console.log(`Opening ${ids.length} utilities`);
  let previousTitle = '';
  for (const id of ids) {
    current = id;
    const settle = ['diagram-editor', 'code-playground', 'chart-maker'].includes(id) ? 2000 : 300;
    await win.webContents.executeJavaScript(`location.hash = '#/${id}'; true`);
    // Wait for this tool's own heading (tools load lazily), then a moment for effects to run.
    const state = await win.webContents.executeJavaScript(`new Promise((resolve) => {
      const started = Date.now();
      (function poll() {
        const title = document.querySelector('.tl-title, h2')?.textContent || '';
        const crashed = /Something went wrong/i.test(document.body.innerText);
        if ((title && title !== ${JSON.stringify(previousTitle)}) || crashed || Date.now() - started > 5000) {
          setTimeout(() => resolve({ title, crashed, violations: window.__violations.splice(0) }), ${settle});
        } else setTimeout(poll, 100);
      })();
    })`);
    state.violations.forEach((v) => problems.push(`[${id}] ${v}`));
    if (!state.title || state.title === previousTitle || state.crashed) problems.push(`[${id}] did not render`);
    previousTitle = state.title;
  }
  const relevant = problems.filter((p) => !/Electron Security Warning/.test(p));
  if (relevant.length) relevant.forEach(fail);
  else pass(`all ${ids.length} utilities rendered with no policy violations or errors`);

  // Code Playground: the sample logs "Ready" from inside the sandboxed frame.
  current = 'code-playground';
  await win.webContents.executeJavaScript(`location.hash = '#/code-playground'; true`);
  await sleep(2500);
  const logs = await win.webContents.executeJavaScript(`document.querySelector('.pg-logs')?.innerText || ''`);
  if (/Ready/.test(logs)) pass('Code Playground runs user scripts in its sandbox');
  else fail(`Code Playground printed no output (console panel: ${JSON.stringify(logs)})`);

  // Paste on Home: the content is recognised, and Enter (a click on the focused match) opens it filled in.
  current = 'paste on Home';
  await win.webContents.executeJavaScript(`document.querySelector('.brand').click(); true`);
  await sleep(500);
  const pasted = await win.webContents.executeJavaScript(`(async () => {
    const data = new DataTransfer();
    data.setData('text/plain', '{"smoke": "pasted-value"}');
    document.querySelector('.welcome-search').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 300));
    document.activeElement.click();
    await new Promise((r) => setTimeout(r, 1000));
    return location.hash + ' ' + document.querySelector('.app-main').innerText;
  })()`);
  if (/json-viewer/.test(pasted) && /pasted-value/.test(pasted)) pass('JSON pasted on Home opens in JSON Viewer');
  else fail(`pasting on Home did not open JSON Viewer: ${JSON.stringify(pasted.slice(0, 120))}`);

  // Diagram Editor: Mermaid draws an SVG.
  await win.webContents.executeJavaScript(`location.hash = '#/diagram-editor'; true`);
  await sleep(2500);
  if (await win.webContents.executeJavaScript(`!!document.querySelector('.dg-preview svg')`)) pass('Mermaid renders under the policy');
  else fail('Mermaid did not render a diagram');

  // pdf.js worker loads from the build folder.
  const worker = fs.readdirSync(path.join(BUILD, 'static/media')).find((f) => /^pdf\.worker.*\.mjs$/.test(f));
  const workerOk = await win.webContents.executeJavaScript(`new Promise((resolve) => {
    const w = new Worker('./static/media/${worker}', { type: 'module' });
    w.onerror = () => resolve(false);
    setTimeout(() => { w.terminate(); resolve(true); }, 1000);
  })`);
  if (workerOk) pass('pdf.js worker loads'); else fail('pdf.js worker was blocked');

  // An inline script injected into the page must not run.
  const injected = await win.webContents.executeJavaScript(`new Promise((resolve) => {
    window.__ran = false;
    const d = document.createElement('div');
    d.innerHTML = '<img src="x" onerror="window.__ran = true">';
    document.body.appendChild(d);
    setTimeout(() => { d.remove(); resolve(window.__ran); }, 500);
  })`);
  if (!injected) pass('injected inline handlers are blocked'); else fail('an injected inline handler ran');

  // IPC still works from the app page.
  const ipc = await win.webContents.executeJavaScript(`window.electron.readClipboard().then(() => true, (e) => e.message)`);
  if (ipc === true) pass('IPC answers the app page'); else fail(`IPC refused the app page: ${ipc}`);

  // A tool's export goes through the Save dialog to disk, and the notice can reveal it.
  await win.webContents.executeJavaScript(`location.hash = '#/markdown-editor'; true`);
  await sleep(1000);
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('button')].find((b) => /Export \\.md/.test(b.textContent)).click(); true`);
  await sleep(800);
  const savedPath = path.join(SAVE_DIR, 'document.md');
  const notice = await win.webContents.executeJavaScript(`document.querySelector('.save-notice')?.innerText || ''`);
  if (fs.existsSync(savedPath) && fs.statSync(savedPath).size > 0 && notice.includes('document.md')) pass('Markdown export is saved to disk through the Save dialog');
  else fail(`Markdown export: file ${fs.existsSync(savedPath) ? 'written' : 'missing'}, notice ${JSON.stringify(notice)}`);
  await win.webContents.executeJavaScript(`document.querySelector('.save-notice-btn')?.click(); true`);
  await sleep(200);
  const other = await win.webContents.executeJavaScript(`window.electron.showSavedFile('/etc/hosts')`);
  if (shown.includes(savedPath) && other === false) pass('Show in folder reveals saved files only');
  else fail(`Show in folder: revealed ${JSON.stringify(shown)}, other path answer ${other}`);

  // PDF Tools: pdf.js text extraction and page images, and a split saved into one folder.
  await checkPdfTools(win);
  await checkImageTools(win);
  await checkBarcodeReader(win);
  await checkExpenseImport(win);
  await checkHijriPrayer(win);
  await checkGratuity(win);
  fs.rmSync(SAVE_DIR, { recursive: true, force: true });

  // A page that is not the app gets nothing from IPC, even with the preload.
  const outsider = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, preload: path.join(ROOT_DIR, 'public/preload.js') } });
  await outsider.loadURL('data:text/html,<p>outsider</p>');
  const refused = await outsider.webContents.executeJavaScript(`window.electron.readClipboard().then(() => 'answered', (e) => e.message)`);
  outsider.destroy();
  if (/Blocked clipboard-read/.test(refused)) pass('IPC refuses pages that are not the app');
  else fail(`IPC answered a page that is not the app: ${refused}`);

  // New windows and navigation away go to the system browser.
  await win.webContents.executeJavaScript(`window.open('https://example.com/new-window'); true`);
  await win.webContents.executeJavaScript(`location.href = 'https://example.com/navigate'; true`);
  await sleep(800);
  const windows = BrowserWindow.getAllWindows().length;
  const stayed = isAppPage(win.webContents.getURL());
  if (windows === 1 && opened.includes('https://example.com/new-window')) pass('window.open goes to the system browser');
  else fail(`window.open: ${windows} windows, opened ${JSON.stringify(opened)}`);
  if (stayed && opened.includes('https://example.com/navigate')) pass('navigation away goes to the system browser');
  else fail(`navigation: now at ${win.webContents.getURL()}, opened ${JSON.stringify(opened)}`);

  console.log(failures.length ? `\n${failures.length} check(s) failed` : '\nAll checks passed');
  app.exit(failures.length ? 1 : 0);
}

async function samplePdfBase64() {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i += 1) {
    const page = doc.addPage([400, 300]);
    page.drawText(`Smoke page ${i}`, { x: 40, y: 240, size: 18, font });
    page.drawText('second line', { x: 40, y: 210, size: 18, font });
  }
  return Buffer.from(await doc.save()).toString('base64');
}

async function checkPdfTools(win) {
  const js = (code) => win.webContents.executeJavaScript(code);
  // The first matching button, or with last: true the last one (an action button can share its
  // mode button's label, e.g. "Extract text").
  const clickButton = (re, { last = false } = {}) => js(`(() => { const all = [...document.querySelectorAll('button')].filter((x) => ${re}.test(x.textContent)); const b = ${last} ? all.pop() : all[0]; if (b) b.click(); return !!b; })()`);
  const waitFor = async (code, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      // eslint-disable-next-line no-await-in-loop
      if (await js(code)) return true;
      // eslint-disable-next-line no-await-in-loop
      await sleep(100);
    }
    return false;
  };
  const b64 = await samplePdfBase64();
  const drop = () => js(`(() => {
    const bytes = Uint8Array.from(atob('${b64}'), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'smoke.pdf', { type: 'application/pdf' }));
    const input = document.querySelector('input[type=file]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);

  await js(`location.hash = '#/pdf-tools'; true`);
  await sleep(800);
  await clickButton('/^Extract text$/');
  await drop();
  await waitFor(`!!document.querySelector('table.tl-table')`);
  await clickButton('/^Extract text$/', { last: true }); // the action button, now that a file is loaded
  const textOk = await waitFor(`(document.querySelector('textarea[aria-label="Extracted text"]')?.value || '').includes('Smoke page 3')`);
  const text = await js(`document.querySelector('textarea[aria-label="Extracted text"]')?.value || ''`);
  if (textOk && /Smoke page 1\nsecond line/.test(text)) pass('PDF Tools extracts text with pdf.js');
  else fail(`PDF text extraction gave ${JSON.stringify(text.slice(0, 120))}`);

  await clickButton('/^To images$/');
  await drop();
  await waitFor(`!!document.querySelector('table.tl-table')`);
  await clickButton('/Make images & save/');
  const pngs = () => fs.readdirSync(SAVE_DIR).filter((f) => /^smoke-page-\d\.png$/.test(f));
  const end = Date.now() + 10000;
  while (pngs().length < 3 && Date.now() < end) await sleep(100); // eslint-disable-line no-await-in-loop
  const png = pngs()[0] && fs.readFileSync(path.join(SAVE_DIR, pngs()[0]));
  if (pngs().length === 3 && png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) === Math.floor(400 * 150 / 72)) pass('PDF Tools renders pages to images and saves them into one folder');
  else fail(`PDF to images saved ${JSON.stringify(pngs())}`);

  await clickButton('/^Split$/');
  await drop();
  await waitFor(`!!document.querySelector('table.tl-table')`);
  await clickButton('/Split into 3 files/');
  const parts = () => fs.readdirSync(SAVE_DIR).filter((f) => /^smoke-part-0\d\.pdf$/.test(f));
  const end2 = Date.now() + 8000;
  while (parts().length < 3 && Date.now() < end2) await sleep(100); // eslint-disable-line no-await-in-loop
  if (parts().length === 3) pass('PDF Tools splits a PDF into a folder');
  else fail(`PDF split saved ${JSON.stringify(parts())}`);
}

// A 40×20 picture with a different colour in each quarter, turned right and mirrored left–right,
// must come out 20×40 with the quarters where the eye expects them.
async function checkImageTools(win) {
  const js = (code) => win.webContents.executeJavaScript(code);
  await js(`location.hash = '#/image-tools'; true`);
  await sleep(800);
  await js(`(async () => {
    const c = document.createElement('canvas');
    c.width = 40; c.height = 20;
    const x = c.getContext('2d');
    [['#ff0000', 0, 0], ['#00ff00', 20, 0], ['#0000ff', 0, 10], ['#ffffff', 20, 10]].forEach(([col, px, py]) => { x.fillStyle = col; x.fillRect(px, py, 20, 10); });
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'quarters.png', { type: 'image/png' }));
    const input = document.querySelector('input[type=file]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(500);
  await js(`(() => {
    const select = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'image/png'));
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'image/png');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('button[aria-label="Rotate right"]').click();
    [...document.querySelectorAll('label')].find((l) => /Mirror left/.test(l.textContent)).querySelector('input').click();
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Convert').click();
    return true;
  })()`);
  const end = Date.now() + 5000;
  while (Date.now() < end && !(await js(`!!document.querySelector('.it-table')`))) await sleep(100); // eslint-disable-line no-await-in-loop
  await js(`[...document.querySelectorAll('.it-table button')].find((b) => b.textContent === 'Save')?.click(); true`);
  const file = path.join(SAVE_DIR, 'quarters.png');
  const end2 = Date.now() + 5000;
  while (Date.now() < end2 && !fs.existsSync(file)) await sleep(100); // eslint-disable-line no-await-in-loop
  if (!fs.existsSync(file)) {
    fail('Image Tools did not save the converted picture');
    return;
  }
  const img = nativeImage.createFromPath(file);
  const { width, height } = img.getSize();
  const bgra = img.toBitmap();
  const at = (x, y) => {
    const i = (y * width + x) * 4;
    return [bgra[i + 2], bgra[i + 1], bgra[i]].map((v) => (v > 127 ? 1 : 0)).join('');
  };
  const corners = { topLeft: at(2, 2), topRight: at(width - 3, 2), bottomLeft: at(2, height - 3), bottomRight: at(width - 3, height - 3) };
  const expected = { topLeft: '100', topRight: '001', bottomLeft: '010', bottomRight: '111' };
  if (width === 20 && height === 40 && JSON.stringify(corners) === JSON.stringify(expected)) pass('Image Tools turns right and mirrors the picture correctly');
  else fail(`Image Tools gave ${width}×${height} with corners ${JSON.stringify(corners)}, expected 20×40 ${JSON.stringify(expected)}`);
}

// Barcode & QR Reader: the zxing WebAssembly loads from the build under the policy, reads a QR code
// from a PNG and from a PDF page, and hands a boarding pass to the decoder.
async function checkBarcodeReader(win) {
  const js = (code) => win.webContents.executeJavaScript(code);
  const sample = fs.readFileSync(path.join(ROOT_DIR, 'src/utilities/boardingPass/BoardingPass.jsx'), 'utf8').match(/export const SAMPLE = '([^']+)'/)[1]
    .replace('SMITH/JOHN MR       ', 'DOE/JANE MS         '); // differs from the decoder's own sample, so the handoff shows
  const png = await require('qrcode').toBuffer(sample, { type: 'png', margin: 4, scale: 6 });
  const { PDFDocument } = require('pdf-lib');
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const image = await doc.embedPng(png);
  page.drawImage(image, { x: 150, y: 400, width: 300, height: 300 });
  const pdf = Buffer.from(await doc.save());

  const read = async (bytes, name, type) => {
    await js(`location.hash = '#/barcode-reader'; true`);
    await sleep(800);
    await js(`(() => {
      const bytes = Uint8Array.from(atob('${bytes.toString('base64')}'), (c) => c.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], '${name}', { type: '${type}' }));
      const input = document.querySelector('input[type=file]');
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    const end = Date.now() + 15000;
    let text = '';
    while (Date.now() < end) {
      // eslint-disable-next-line no-await-in-loop
      text = await js(`document.body.innerText`);
      if (/Found \d+ code|No codes found|⚠/.test(text)) break;
      await sleep(100); // eslint-disable-line no-await-in-loop
    }
    return { found: /Found 1 code\./.test(text), decoded: await js(`[...document.querySelectorAll('.br-code pre')].map((p) => p.textContent)`), text };
  };

  const fromPng = await read(png, 'pass.png', 'image/png');
  if (fromPng.found && fromPng.decoded[0] === sample && /QR code/.test(fromPng.text)) pass('Barcode Reader reads a QR code from a picture with zxing WebAssembly');
  else fail(`Barcode Reader (PNG) gave ${JSON.stringify(fromPng.decoded)}: ${fromPng.text.slice(-200)}`);

  const fromPdf = await read(pdf, 'pass.pdf', 'application/pdf');
  if (fromPdf.found && fromPdf.decoded[0] === sample && /pass\.pdf, page 1/.test(fromPdf.text)) pass('Barcode Reader reads a QR code from a PDF page');
  else fail(`Barcode Reader (PDF) gave ${JSON.stringify(fromPdf.decoded)}: ${fromPdf.text.slice(-200)}`);

  await js(`[...document.querySelectorAll('button')].find((b) => /Open in Boarding Pass Decoder/.test(b.textContent))?.click(); true`);
  await sleep(1000);
  const handed = await js(`({ hash: location.hash, value: document.querySelector('#bp-in')?.value || '' })`);
  if (handed.hash === '#/boarding-pass' && handed.value === sample) pass('Barcode Reader hands a boarding pass to the decoder');
  else fail(`Handoff to the decoder: ${JSON.stringify(handed).slice(0, 200)}`);
}

// UAE Gratuity Calculator: the worked example from the help gives the same figure in the app.
async function checkGratuity(win) {
  const js = (code) => win.webContents.executeJavaScript(code);
  await js(`location.hash = '#/uae-gratuity'; true`);
  await sleep(800);
  await js(`(() => {
    const el = document.querySelector('#ug-end');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '2026-08-31');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(300);
  const got = await js(`({ amount: document.querySelector('#ug-amount')?.textContent, rows: document.querySelectorAll('.ug-table tbody tr').length, note: /Not legal advice/.test(document.body.innerText) })`);
  if (got.amount === 'AED 60,041.10' && got.rows === 8 && got.note) pass('UAE Gratuity Calculator gives the worked example, year by year');
  else fail(`UAE Gratuity Calculator: ${JSON.stringify(got)}`);
}

// Hijri Dates & Prayer Times: Chromium's Umm al-Qura calendar converts both ways, adhan gives a
// day of times with the next prayer marked, the month timetable saves as CSV, and the Calendar
// shows Hijri days.
async function checkHijriPrayer(win) {
  const js = (code) => win.webContents.executeJavaScript(code);
  await js(`location.hash = '#/hijri-prayer-times'; true`);
  await sleep(1000);
  await js(`(() => {
    const set = (el, v) => {
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
      el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    };
    set(document.querySelector('#hp-greg'), '2026-11-28');
    set(document.querySelector('[aria-label="Hijri day"]'), '1');
    set(document.querySelector('[aria-label="Hijri month"]'), '9');
    set(document.querySelector('[aria-label="Hijri year"]'), '1447');
    return true;
  })()`);
  await sleep(300);
  const conv = await js(`({ g: document.querySelector('#hp-greg-out')?.textContent, h: document.querySelector('#hp-hijri-out')?.textContent })`);
  if (conv.g === '18 Jumada al-Akhirah 1448 AH' && conv.h === 'Wednesday, 18 February 2026') pass('Hijri dates convert both ways with the Umm al-Qura calendar');
  else fail(`Hijri conversion gave ${JSON.stringify(conv)}`);

  const times = await js(`({ rows: [...document.querySelectorAll('.hp-time .hp-clock')].map((c) => c.textContent), next: document.querySelectorAll('.hp-next').length })`);
  if (times.rows.length === 6 && times.rows.every((t) => /^\d\d:\d\d$/.test(t)) && times.next <= 1) pass('Prayer times are calculated with adhan');
  else fail(`Prayer times: ${JSON.stringify(times)}`);

  await js(`[...document.querySelectorAll('button')].find((b) => /Download CSV/.test(b.textContent)).click(); true`);
  await sleep(800);
  const csv = fs.readdirSync(SAVE_DIR).find((f) => /^prayer-times-dubai-\d{4}-\d\d\.csv$/.test(f));
  const lines = csv ? fs.readFileSync(path.join(SAVE_DIR, csv), 'utf8').split('\r\n') : [];
  if (lines[0] === 'Date,Hijri date,Fajr,Sunrise,Dhuhr,Asr,Maghrib,Isha' && lines.length >= 29 && / AH,\d\d:\d\d/.test(lines[1])) pass('The prayer timetable saves as CSV');
  else fail(`Prayer timetable CSV: ${csv || 'not saved'} ${JSON.stringify(lines.slice(0, 2))}`);

  await js(`location.hash = '#/calendar'; true`);
  await sleep(800);
  const cal = await js(`({ days: document.querySelectorAll('.cal-hj').length, span: document.querySelector('.cal-hijri-span')?.textContent || '' })`);
  if (cal.days >= 28 && / AH$/.test(cal.span)) pass('The Calendar shows Hijri dates');
  else fail(`Calendar Hijri dates: ${JSON.stringify(cal)}`);
  await js(`localStorage.removeItem('hijriPrayer:settings'); true`);
}

// Expense Manager: a bank statement is imported (incoming money left out), importing it again finds
// every row already recorded, a budget shows as over, spending opens in Chart Maker as a stacked
// chart, and the entries export to an Excel file.
async function checkExpenseImport(win) {
  const js = (code) => win.webContents.executeJavaScript(code);
  const clickButton = (re) => js(`(() => { const b = [...document.querySelectorAll('button')].find((x) => ${re}.test(x.textContent)); if (b) b.click(); return !!b; })()`);
  const waitFor = async (code, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await js(code)) return true; // eslint-disable-line no-await-in-loop
      await sleep(100); // eslint-disable-line no-await-in-loop
    }
    return false;
  };
  const now = new Date();
  const d = (day) => `${String(day).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  const csv = [
    'Account statement', 'Account number,0123456789', '',
    'Transaction Date,Description,Amount,Balance',
    `${d(1)},POS PURCHASE CARREFOUR 4521,-245.50,1000`,
    `${d(2)},SALARY,15000.00,16000`,
    `${d(3)},"TALABAT, DUBAI",-62.00,15938`,
    `${d(3)},DEWA BILL,"-1,020.75",14917.25`,
  ].join('\n');
  const drop = () => js(`(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([${JSON.stringify(csv)}], 'statement.csv', { type: 'text/csv' }));
    const input = document.querySelector('.em-import input[type=file]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  const ledger = () => js(`JSON.parse(localStorage.getItem('expenseManager') || '{"entries":[]}')`);

  await js(`localStorage.removeItem('expenseManager'); localStorage.removeItem('expenseManager:importProfiles'); location.hash = '#/home'; true`);
  await sleep(300);
  await js(`location.hash = '#/expense-manager'; true`);
  await sleep(800);
  await clickButton('/^Import statement$/');
  await waitFor(`!!document.querySelector('.em-import input[type=file]')`);
  await drop();
  const ready = await waitFor(`[...document.querySelectorAll('button')].some((b) => b.textContent === 'Import 3 expenses')`);
  await js(`(() => {
    const input = document.querySelector('#imp-bank');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Smoke bank');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await clickButton('/^Import 3 expenses$/');
  await sleep(500);
  const after = await ledger();
  const categories = after.entries.map((e) => e.category).sort().join(',');
  if (ready && after.entries.length === 3 && categories === 'Food & dining,Groceries,Utilities') pass('Expense Manager imports a bank statement and guesses categories');
  else fail(`Statement import: ready ${ready}, saved ${JSON.stringify(after.entries.map((e) => [e.description, e.category]))}`);

  await clickButton('/^Import statement$/');
  await waitFor(`!!document.querySelector('.em-import input[type=file]')`);
  await drop();
  const again = await waitFor(`[...document.querySelectorAll('button')].some((b) => b.textContent === 'Import 0 expenses') && /3 are already in your records/.test(document.body.innerText) && /saved settings for Smoke bank/.test(document.body.innerText)`);
  if (again) pass('Importing the same statement again finds every row already recorded, with the saved bank settings');
  else fail(`Re-import: ${(await js(`document.querySelector('.em-import')?.innerText || ''`)).slice(0, 300)}`);
  await clickButton('/^Cancel$/');
  await sleep(300);

  await clickButton('/^Spending$/');
  await sleep(300);
  await clickButton('/^Set budgets$/');
  await sleep(200);
  await js(`(() => {
    const input = [...document.querySelectorAll('.em-budget-field')].find((l) => /Food & dining/.test(l.textContent)).querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '50'); // below the AED 62.00 Talabat order
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await clickButton('/^Save budgets$/');
  await sleep(300);
  const budget = await js(`document.querySelector('.em-budget.over')?.innerText || ''`);
  if (/Food & dining/.test(budget) && /over/.test(budget)) pass('Expense Manager shows a budget that has been overspent');
  else fail(`Budgets: ${JSON.stringify(budget)}`);

  await clickButton('/^Open in Chart Maker$/');
  const charted = await waitFor(`location.hash === '#/chart-maker' && /^Month,Utilities,Groceries,Food & dining/.test(document.querySelector('#cmk-text')?.value || '') && [...document.querySelectorAll('button[aria-pressed="true"]')].some((b) => b.textContent === 'Stacked column') && !!document.querySelector('svg[role=img]')`);
  if (charted) pass('Spending opens in Chart Maker as a stacked column chart');
  else fail(`Chart Maker handoff: ${JSON.stringify(await js(`({ hash: location.hash, text: (document.querySelector('#cmk-text')?.value || '').slice(0, 80), pressed: [...document.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.textContent) })`))}`);

  await js(`location.hash = '#/expense-manager'; true`);
  await sleep(800);
  await clickButton('/^Overview$/');
  await sleep(300);
  await clickButton('/^Export Excel$/');
  const xlsx = () => fs.readdirSync(SAVE_DIR).find((f) => /^expenses-\d{4}-\d{2}-\d{2}\.xlsx$/.test(f));
  const end = Date.now() + 8000;
  while (!xlsx() && Date.now() < end) await sleep(100); // eslint-disable-line no-await-in-loop
  const bytes = xlsx() && fs.readFileSync(path.join(SAVE_DIR, xlsx()));
  if (bytes && bytes.subarray(0, 2).toString() === 'PK') {
    const { read, utils } = require('xlsx');
    const rows = utils.sheet_to_json(read(bytes).Sheets.Entries, { header: 1 });
    if (rows.length === 4 && rows.slice(1).some((r) => r[6] === 1020.75)) pass('Expense Manager exports entries to Excel with real numbers');
    else fail(`Excel export rows: ${JSON.stringify(rows.slice(0, 2))}`);
  } else fail(`Excel export: ${xlsx() || 'no file saved'}`);

  await js(`localStorage.removeItem('expenseManager'); localStorage.removeItem('expenseManager:importProfiles'); true`);
}

function isAppPage(url) {
  return url.startsWith(APP_ROOT);
}

// Never hang: a stuck check fails the run instead.
setTimeout(() => {
  console.log('  ✕ smoke check timed out after 4 minutes');
  app.exit(1);
}, 4 * 60 * 1000).unref();

main().catch((err) => {
  console.error(err);
  app.exit(1);
});
