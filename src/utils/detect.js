// Works out what a piece of pasted text or a dropped file is, and which tools can use it.
// Runs entirely on this device: it only looks at the text, and never opens or fetches anything.
// Each suggestion is { id, why } plus one of:
//   seed  - fields to fill in through the in-memory drafts (utils/toolState)
//   offer - a one-time payload, for tools that must not keep personal data between visits (utils/handoff)
import { hexToRgb, hslToRgb, parseFn } from '../utilities/colorConverter/utils/color';
import { brand, luhn, validateIban } from '../utilities/cardValidator/utils/validate';

const parseJson = (t) => {
  if (!/^[[{]/.test(t)) return undefined;
  try {
    return JSON.parse(t);
  } catch (e) {
    return undefined;
  }
};

function colour(t) {
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t)) return hexToRgb(t);
  if (/^rgba?\(/i.test(t)) {
    const n = parseFn(t, 'rgb', [255, 255, 255]);
    return n && { r: n[0], g: n[1], b: n[2] };
  }
  if (/^hsla?\(/i.test(t)) {
    const n = parseFn(t, 'hsl', [360, 100, 100]);
    return n && hslToRgb(n[0], n[1], n[2]);
  }
  return null;
}

// Base64 that decodes to readable text. Plain words are also valid Base64, so the decoded bytes must be
// clean UTF-8 and the input must not look like an ordinary word or a hex digest.
function decodesToText(t) {
  const s = t.replace(/\s+/g, '');
  if (s.length < 12 || s.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s) || /^[0-9a-f]+$/i.test(s)) return false;
  try {
    const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    // eslint-disable-next-line no-control-regex
    return !/[\x00-\x08\x0e-\x1f\x7f]/.test(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch (e) {
    return false;
  }
}

const CRON_FIELD = /^(\*|\?|[\dA-Z]+)([-,/#LW](\*|[\dA-Z]+))*$/i;
const isCron = (t) => {
  const f = t.split(/\s+/);
  return (f.length === 5 || f.length === 6) && t.includes('*') && f.every((x) => CRON_FIELD.test(x));
};

const isCidr = (t) => {
  const m = t.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/);
  return Boolean(m) && m.slice(1, 5).every((n) => Number(n) <= 255) && (m[5] === undefined || Number(m[5]) <= 32);
};

// The same separator, the same number of times, on every one of the first lines.
function isTable(lines) {
  if (lines.length < 2) return false;
  const head = lines.slice(0, 5);
  return ['\t', ';', ','].some((sep) => {
    const n = head[0].split(sep).length;
    // Prose has commas too, but followed by spaces; a table rarely does that on every line.
    return n > 1 && head.every((l) => l.split(sep).length === n) && !(sep === ',' && head.every((l) => /, /.test(l)));
  });
}

function specific(t) {
  const lines = t.split(/\r?\n/).filter((l) => l.trim());
  const jwt = t.replace(/^(authorization:\s*)?bearer\s+/i, '');
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(jwt)) return { what: 'a JWT', tools: [{ id: 'jwt-decoder', why: 'See what is inside and when it expires', seed: { token: jwt } }] };
  if (/^\$?\s*curl\s/i.test(t)) return { what: 'a curl command', tools: [{ id: 'curl-decoder', why: 'Break it into method, URL, headers and body', seed: { input: t.replace(/^\$\s*/, '') } }] };

  const json = parseJson(t);
  if (json !== undefined) {
    const tools = [
      { id: 'json-viewer', why: 'Explore it as a tree', seed: { text: t } },
      { id: 'code-formatter', why: 'Pretty-print it', seed: { input: t, type: 'auto' } },
    ];
    if (Array.isArray(json) && json.length && typeof json[0] === 'object') tools.push({ id: 'json-converter', why: 'Turn it into CSV', seed: { mode: 'json-csv', input: t } });
    else tools.push({ id: 'json-converter', why: 'Turn it into YAML', seed: { mode: 'json-yaml', input: t } });
    tools.push(
      { id: 'json-to-typescript', why: 'Generate interfaces', seed: { input: t } },
      { id: 'json-diff', why: 'Compare it with another version', seed: { left: t, right: '' } }
    );
    return { what: 'JSON', tools };
  }

  if (/^(METAR|SPECI|TAF)\s/i.test(t) || /^[A-Z]{4} \d{6}Z\s/.test(t)) return { what: 'an airport weather report', tools: [{ id: 'metar-decoder', why: 'Read it in plain words', seed: { input: t } }] };
  if (/^M[1-4][A-Z][A-Z /.'-]{19}[E ]/.test(t) && t.length >= 60) return { what: 'boarding pass data', tools: [{ id: 'boarding-pass', why: 'See passenger, flight and seat', offer: { text: t } }] };

  if (/^[A-Z]{2}\d{2}[A-Z0-9 ]{10,40}$/i.test(t) && validateIban(t)?.checks.every(([, ok]) => ok)) {
    return { what: 'an IBAN', tools: [{ id: 'card-validator', why: 'Check its length and check digits', offer: { iban: t } }] };
  }
  const digits = t.replace(/[\s-]/g, '');
  if (/^\d{13,19}$/.test(digits) && luhn(digits) && brand(digits) !== 'Unknown') {
    const tools = [{ id: 'card-validator', why: 'Check the number', offer: { card: t } }];
    if (/^\d{13}$/.test(t)) tools.unshift({ id: 'unix-timestamp', why: 'Read it as a date', seed: { epoch: t } });
    return { what: 'a card number', tools };
  }
  if (/^(\d{10}|\d{13})$/.test(t)) return { what: 'a Unix timestamp', tools: [{ id: 'unix-timestamp', why: 'Read it as a date', seed: { epoch: t } }] };

  const rgb = colour(t);
  if (rgb) return { what: 'a colour', tools: [{ id: 'color-converter', why: 'Convert it and check contrast', seed: { rgb } }] };
  if (isCidr(t)) return { what: 'an IP address', tools: [{ id: 'cidr-calculator', why: 'See its network, range and mask', seed: { input: t } }] };
  if (lines.length === 1 && isCron(t)) return { what: 'a cron schedule', tools: [{ id: 'cron-parser', why: 'Say it in words and list the next runs', seed: { expr: t } }] };

  if (/^https?:\/\/\S+$/i.test(t)) {
    return {
      what: 'a web address',
      tools: [
        { id: 'scam-check', why: 'See where it really leads, without opening it', seed: { text: t } },
        { id: 'url-tools', why: 'Decode it and split it into parts', seed: { mode: 'decode', input: t } },
        { id: 'qr-code-generator', why: 'Make a QR code', seed: { type: 'url', url: t } },
      ],
    };
  }
  if (/^\s*(<\?xml|<!doctype html|<[a-z][\w:-]*(\s[^>]*)?>)[\s\S]*<\/[a-z][\w:-]*>\s*$/i.test(t)) {
    return { what: 'XML or HTML', tools: [{ id: 'code-formatter', why: 'Pretty-print it', seed: { input: t, type: 'auto' } }, { id: 'text-encoders', why: 'Escape it', seed: { kind: 'html', direction: 'encode', input: t } }] };
  }
  if (/^(select\s[\s\S]+\sfrom|insert\s+into|update\s+\S+\s+set|create\s+table|delete\s+from)\s/i.test(t)) return { what: 'SQL', tools: [{ id: 'code-formatter', why: 'Pretty-print it', seed: { input: t, type: 'auto' } }] };
  if (decodesToText(t)) return { what: 'Base64 text', tools: [{ id: 'base64', why: 'Decode it', seed: { mode: 'decode', input: t } }] };
  if (/%[0-9a-f]{2}/i.test(t) && !/\s/.test(t)) return { what: 'URL-encoded text', tools: [{ id: 'url-tools', why: 'Decode it', seed: { mode: 'decode', input: t } }] };
  if (isTable(lines)) {
    return {
      what: 'a table',
      tools: [
        { id: 'csv-viewer', why: 'Sort and filter the rows', seed: { text: t, delim: 'auto' } },
        { id: 'chart-maker', why: 'Draw a chart from it', offer: { text: t } },
        { id: 'json-converter', why: 'Turn it into JSON', seed: { mode: 'csv-json', input: t } },
      ],
    };
  }
  if (lines.length > 1 && lines.filter((l) => /^\s*(- |[\w."'/-]+:(\s|$)|#)/.test(l)).length === lines.length && lines.some((l) => /^[\w."'/-]+:(\s|$)/.test(l))) {
    return { what: 'YAML', tools: [{ id: 'json-converter', why: 'Turn it into JSON', seed: { mode: 'yaml-json', input: t } }, { id: 'yaml-sorter', why: 'Sort its keys', seed: { input: t } }, { id: 'yaml-comparator', why: 'Compare it with another file', seed: { left: t, right: '' } }] };
  }
  if (/https?:\/\/\S+/i.test(t)) {
    return { what: 'a message with a link', tools: [{ id: 'scam-check', why: 'Check whether the link is suspicious', seed: { text: t } }, ...plain(t).slice(0, 3)] };
  }
  return null;
}

const plain = (t) => [
  { id: 'text-diff', why: 'Compare it with another text', seed: { a: t, b: '' } },
  { id: 'string-tools', why: 'Change case, trim, count', seed: { input: t } },
  { id: 'line-tools', why: 'Sort or de-duplicate lines', seed: { input: t, output: '' } },
  { id: 'markdown-editor', why: 'Preview it as Markdown', seed: { text: t } },
  { id: 'hash-generator', why: 'Get its checksum', seed: { input: t } },
];

const LONG_TEXT = 80;

// Returns { what, tools } or null when the text is short and unremarkable (probably a search).
// `always` skips that last rule, for when the user pressed Paste on purpose.
export function detectText(raw, { always = false } = {}) {
  const t = String(raw || '').trim();
  if (!t) return null;
  const found = specific(t);
  if (found) return found;
  if (!always && t.length < LONG_TEXT && !t.includes('\n')) return null;
  return { what: 'text', tools: plain(t) };
}

const PDF = [
  ['pdf-tools', 'Merge, split, rotate or shrink it'],
  ['pdf-sign', 'Sign it or fill it in'],
  ['document-reader', 'Pick out amounts, dates and text'],
  ['pdf-redact', 'Black out private parts'],
  ['barcode-reader', 'Read a barcode or QR code in it'],
];
const IMAGE = [
  ['image-tools', 'Resize, crop, convert or compress'],
  ['document-reader', 'Read the text in it'],
  ['scan-cleanup', 'Straighten a photo of a page'],
  ['barcode-reader', 'Read a barcode or QR code in it'],
  ['image-metadata', 'See and remove hidden location data'],
];
const SHEET = [
  ['spreadsheet-viewer', 'View and convert it'],
  ['chart-maker', 'Draw a chart from it'],
];
const ANY = [
  ['file-encryption', 'Lock it with a passphrase'],
  ['file-checksum', 'Get its checksum'],
];
// These tools take one file at a time.
const SINGLE = new Set(['pdf-sign', 'pdf-redact', 'image-metadata', 'spreadsheet-viewer', 'chart-maker', 'file-encryption', 'csv-viewer', 'mind-map', 'backup-restore']);

export function detectFiles(files) {
  const all = (re, type) => files.every((f) => re.test(f.name) || (type && f.type.startsWith(type)));
  let what = files.length > 1 ? `${files.length} files` : 'a file';
  let list = [];
  if (all(/\.pdf$/i, 'application/pdf')) [what, list] = [files.length > 1 ? `${files.length} PDFs` : 'a PDF', PDF];
  else if (all(/\.(png|jpe?g|gif|webp|bmp|heic|avif)$/i, 'image/')) [what, list] = [files.length > 1 ? `${files.length} images` : 'an image', IMAGE];
  else if (all(/\.(csv|tsv)$/i)) [what, list] = ['a table', [['csv-viewer', 'Sort and filter the rows'], ...SHEET]];
  else if (all(/\.(xlsx|xlsm|xls|ods)$/i)) [what, list] = ['a spreadsheet', SHEET];
  else if (all(/\.dxenc$/i)) return { what: 'an encrypted file', tools: [{ id: 'file-encryption', why: 'Unlock it' }, { id: 'backup-restore', why: 'Restore it, if it is a backup' }] };
  else if (all(/^(?:tool-hangar|dxjsutils)-backup.*\.json$/i)) [what, list] = ['a backup of this app', [['backup-restore', 'Restore it']]];
  const seeds = { 'chart-maker': { mode: 'file' } };
  const tools = [...list, ...ANY]
    .filter(([id]) => files.length === 1 || !SINGLE.has(id))
    .map(([id, why]) => ({ id, why, ...(seeds[id] ? { seed: seeds[id] } : {}) }));
  return { what, tools };
}

const TEXT_FILE = /\.(json|ya?ml|xml|html?|sql|md|txt|log|css|csr|eml|env|conf|ini)$/i;
const MAX_TEXT_FILE = 5 * 1024 * 1024;

// A small text file is best treated like pasted text, so a .json opens in the JSON tools.
export const isTextFile = (f) => TEXT_FILE.test(f.name) && !/^(?:tool-hangar|dxjsutils)-backup/i.test(f.name) && f.size <= MAX_TEXT_FILE;
