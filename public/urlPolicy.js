// Rules for which URLs the app window may show, which links go to the system browser, which
// renderer frames may call the main process and which web permissions pages may get.
// No Electron imports here, so Jest can test these rules directly.
const path = require('path');
const { pathToFileURL } = require('url');

const DEV_URL = 'http://localhost:3000/';
const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
// Clipboard copy and paste, timer notifications and fullscreen video in the Code Playground.
// The camera ('media', video only, see isAllowedPermission) is allowed for the Document Reader.
const ALLOWED_PERMISSIONS = new Set(['clipboard-read', 'clipboard-sanitized-write', 'notifications', 'fullscreen']);

function parse(url) {
  try {
    return new URL(url);
  } catch (e) {
    return null;
  }
}

// The URL every app page lives under: the dev server, or the build folder as a file: URL ending in "/".
function appRootFor({ isDev, buildDir }) {
  if (isDev) return DEV_URL;
  const href = pathToFileURL(path.resolve(buildDir)).href;
  return href.endsWith('/') ? href : `${href}/`;
}

// True for a page of this app. On http the origin must match; on file: the path must sit inside the
// build folder, so another local HTML file cannot pass for the app.
function isAppUrl(url, appRoot) {
  const u = parse(url);
  const root = parse(appRoot);
  if (!u || !root || u.protocol !== root.protocol) return false;
  if (u.protocol === 'file:') {
    // The URL parser has already resolved "." and ".." segments, including encoded ones.
    // appRoot ends in "/", so "build-other/" cannot match "build/".
    try {
      return decodeURIComponent(u.pathname).startsWith(decodeURIComponent(root.pathname));
    } catch (e) {
      return false; // Malformed percent-encoding.
    }
  }
  return u.origin === root.origin;
}

// True for a link the system browser or mail app should open. Rejects file:, javascript:, custom
// app schemes and anything that does not parse.
function isExternalUrl(url) {
  const u = parse(url);
  if (!u || !EXTERNAL_PROTOCOLS.has(u.protocol)) return false;
  if (u.protocol === 'mailto:') return u.pathname.length > 0;
  return u.hostname.length > 0 && !u.username && !u.password;
}

// True when an IPC call comes from the app's own top-level page. Iframes, such as the Code
// Playground preview, and any page that is not the app are refused.
function isTrustedSender(frame, appRoot) {
  if (!frame || frame.parent) return false;
  return isAppUrl(frame.url, appRoot);
}

// mediaTypes comes from the permission request details; for 'media' it must name video and nothing else.
function isAllowedPermission(permission, requestingUrl, appRoot, mediaTypes) {
  if (!isAppUrl(requestingUrl, appRoot)) return false;
  if (permission === 'media') return Array.isArray(mediaTypes) && mediaTypes.length > 0 && mediaTypes.every((t) => t === 'video');
  return ALLOWED_PERMISSIONS.has(permission);
}

module.exports = { DEV_URL, appRootFor, isAppUrl, isExternalUrl, isTrustedSender, isAllowedPermission };
