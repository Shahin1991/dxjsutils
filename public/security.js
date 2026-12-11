// Electron hardening that follows the Electron security checklist:
// https://www.electronjs.org/docs/latest/tutorial/security
// - links that open a new window, or navigate away from the app, go to the system browser instead
// - <webview> tags are refused
// - web permissions are granted only from a short allowlist, and only to app pages
// - IPC handlers answer only the app's own top-level page
const { app, ipcMain, session, shell } = require('electron');
const { isAppUrl, isExternalUrl, isTrustedSender, isAllowedPermission } = require('./urlPolicy');

function openOutside(url, openExternal) {
  if (isExternalUrl(url)) openExternal(url).catch(() => {});
}

// Call once, before any window is created.
function hardenApp({ appRoot, openExternal = shell.openExternal }) {
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      openOutside(url, openExternal);
      return { action: 'deny' };
    });
    contents.on('will-navigate', (event, legacyUrl) => {
      const url = event.url || legacyUrl;
      if (isAppUrl(url, appRoot)) return;
      event.preventDefault();
      openOutside(url, openExternal);
    });
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) => {
      callback(isAllowedPermission(permission, details.requestingUrl, appRoot, details.mediaTypes));
    });
  });
}

// ipcMain.handle, but calls from anything other than the app's top-level page are rejected.
function handleTrusted(appRoot, channel, handler) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isTrustedSender(event.senderFrame, appRoot)) {
      throw new Error(`Blocked ${channel} call from an untrusted page`);
    }
    return handler(event, ...args);
  });
}

module.exports = { hardenApp, handleTrusted };
