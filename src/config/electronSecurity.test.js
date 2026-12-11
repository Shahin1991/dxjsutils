const fs = require('fs');
const path = require('path');
const {
  DEV_URL, appRootFor, isAppUrl, isExternalUrl, isTrustedSender, isAllowedPermission,
} = require('../../public/urlPolicy');

const ROOT = 'file:///Users/me/My%20Apps/dxjsutils/build/';

test('appRootFor gives the dev server or the build folder as a file: URL ending in /', () => {
  expect(appRootFor({ isDev: true, buildDir: '/x' })).toBe(DEV_URL);
  const root = appRootFor({ isDev: false, buildDir: '/Users/me/My Apps/dxjsutils/build' });
  expect(root).toBe(ROOT);
});

test('isAppUrl accepts only pages inside the build folder or on the dev origin', () => {
  expect(isAppUrl(`${ROOT}index.html#/pdf-tools`, ROOT)).toBe(true);
  expect(isAppUrl(`${ROOT}playground.html`, ROOT)).toBe(true);
  expect(isAppUrl('file:///Users/me/My%20Apps/dxjsutils/build-evil/index.html', ROOT)).toBe(false);
  expect(isAppUrl(`${ROOT}../secret.html`, ROOT)).toBe(false);
  expect(isAppUrl(`${ROOT}%2e%2e/secret.html`, ROOT)).toBe(false);
  expect(isAppUrl('file:///etc/passwd', ROOT)).toBe(false);
  expect(isAppUrl('https://example.com/', ROOT)).toBe(false);
  expect(isAppUrl(`${ROOT}%E0`, ROOT)).toBe(false);
  expect(isAppUrl('not a url', ROOT)).toBe(false);

  expect(isAppUrl('http://localhost:3000/#/help', DEV_URL)).toBe(true);
  expect(isAppUrl('http://localhost:3001/', DEV_URL)).toBe(false);
  expect(isAppUrl('http://localhost.evil.com:3000/', DEV_URL)).toBe(false);
});

test('isExternalUrl allows web and mail links only', () => {
  expect(isExternalUrl('https://mermaid.js.org/intro/')).toBe(true);
  expect(isExternalUrl('http://example.com')).toBe(true);
  expect(isExternalUrl('mailto:someone@example.com')).toBe(true);
  expect(isExternalUrl('file:///etc/passwd')).toBe(false);
  expect(isExternalUrl('javascript:alert(1)')).toBe(false);
  expect(isExternalUrl('smb://server/share')).toBe(false);
  expect(isExternalUrl('ms-msdt:/id')).toBe(false);
  expect(isExternalUrl('https://user:pass@example.com')).toBe(false);
  expect(isExternalUrl('mailto:')).toBe(false);
  expect(isExternalUrl('')).toBe(false);
});

test('isTrustedSender accepts only the top-level app page', () => {
  expect(isTrustedSender({ url: `${ROOT}index.html`, parent: null }, ROOT)).toBe(true);
  expect(isTrustedSender({ url: `${ROOT}playground.html`, parent: { url: `${ROOT}index.html` } }, ROOT)).toBe(false);
  expect(isTrustedSender({ url: 'https://example.com/', parent: null }, ROOT)).toBe(false);
  expect(isTrustedSender(null, ROOT)).toBe(false);
});

test('isAllowedPermission grants the allowlist to app pages only', () => {
  expect(isAllowedPermission('notifications', `${ROOT}index.html`, ROOT)).toBe(true);
  expect(isAllowedPermission('clipboard-read', `${ROOT}index.html`, ROOT)).toBe(true);
  expect(isAllowedPermission('media', `${ROOT}index.html`, ROOT)).toBe(false); // no media types named
  expect(isAllowedPermission('media', `${ROOT}index.html`, ROOT, ['video'])).toBe(true); // the camera
  expect(isAllowedPermission('media', `${ROOT}index.html`, ROOT, ['video', 'audio'])).toBe(false); // never the microphone
  expect(isAllowedPermission('media', `${ROOT}index.html`, ROOT, ['audio'])).toBe(false);
  expect(isAllowedPermission('media', 'https://example.com/', ROOT, ['video'])).toBe(false);
  expect(isAllowedPermission('geolocation', `${ROOT}index.html`, ROOT)).toBe(false);
  expect(isAllowedPermission('notifications', 'https://example.com/', ROOT)).toBe(false);
});

test('index.html declares a Content Security Policy without inline or eval scripts', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../public/index.html'), 'utf8');
  const csp = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  const scriptSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src'));
  // 'wasm-unsafe-eval' lets the app compile its own WebAssembly (the barcode reader); it does not
  // allow eval() or inline scripts.
  expect(scriptSrc).toBe("script-src 'self' 'wasm-unsafe-eval'");
  expect(csp).toMatch(/object-src 'none'/);
  expect(fs.readFileSync(path.join(__dirname, '../../.env'), 'utf8')).toMatch(/^INLINE_RUNTIME_CHUNK=false$/m);
});
