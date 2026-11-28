// Electron smoke check for the production build. Run with `npm run smoke` after `npm run build`.
// It loads build/index.html with the real preload and security setup, opens every utility, and
// fails if any Content Security Policy violation, page error or console error appears. It also checks
// that new windows and navigation away from the app are sent to the system browser, and that a tool's
// export reaches disk through the Save dialog handlers (with a stand-in dialog).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, BrowserWindow } = require('electron');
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
  dialog: { showSaveDialog: async (_win, opts) => ({ canceled: false, filePath: path.join(SAVE_DIR, path.basename(opts.defaultPath)) }) },
  shell: { showItemInFolder: (p) => shown.push(p) },
  defaultDir: () => SAVE_DIR,
});

// Stand-ins for every other IPC channel the preload uses, behind the same sender check as electron.js.
const channels = [...fs.readFileSync(path.join(__dirname, '../public/preload.js'), 'utf8').matchAll(/invoke\('([^']+)'/g)].map((m) => m[1]);
new Set(channels.filter((c) => !c.startsWith('file-'))).forEach((channel) => handleTrusted(APP_ROOT, channel, () => (channel === 'clipboard-read' ? '' : { error: 'Not available in the smoke check' })));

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

function isAppPage(url) {
  return url.startsWith(APP_ROOT);
}

main().catch((err) => {
  console.error(err);
  app.exit(1);
});
