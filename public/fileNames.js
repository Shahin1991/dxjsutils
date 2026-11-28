// File-name rules for the native Save dialog. No Electron imports, so Jest can test them.
const path = require('path');

// Windows-reserved device names, which cannot be file names on any drive.
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

// A suggested name from the page becomes a plain file name: no folders, no characters any of
// Windows, macOS or Linux reject, no leading dots (hidden files) and at most 200 characters.
function safeFileName(name, fallback = 'download') {
  const base = path.posix.basename(String(name ?? '').replace(/\\/g, '/'));
  let cleaned = base
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_')
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '');
  if (RESERVED.test(cleaned)) cleaned = `_${cleaned}`;
  if (cleaned.length > 200) {
    const ext = path.extname(cleaned).slice(0, 20);
    cleaned = cleaned.slice(0, 200 - ext.length) + ext;
  }
  return cleaned || fallback;
}

// Save-dialog filters: the file's own type first, then "All files".
function filtersFor(name) {
  const ext = path.extname(name).slice(1);
  const all = { name: 'All files', extensions: ['*'] };
  if (!ext) return [all];
  return [{ name: `${ext.toUpperCase()} file`, extensions: [ext] }, all];
}

// "report.pdf" → "report (2).pdf" until `taken` says the name is free.
function uniqueName(name, taken) {
  if (!taken(name)) return name;
  const ext = path.extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  for (let n = 2; ; n += 1) {
    const candidate = `${stem} (${n})${ext}`;
    if (!taken(candidate)) return candidate;
  }
}

module.exports = { safeFileName, filtersFor, uniqueName };
