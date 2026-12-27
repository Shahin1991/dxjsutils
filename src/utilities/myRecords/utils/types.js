// Record types: the user-defined schemas. The rest of the tool knows nothing about any particular
// document. It only knows the field kinds below, so a new kind of record never needs new code.
import { isDate } from '../../dueDates/utils/schedule';

export const FIELD_KINDS = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
  choice: 'Choice',
  yesno: 'Yes / No',
  notes: 'Notes',
};
export const MAX_FIELDS = 40;
export const MAX_OPTIONS = 40;
export const MAX_REMIND_DAYS = 730;
const MAX_LABEL = 60;
const MAX_FORMAT = 40;
const MAX_VALUE = 2000;

const TYPE_ID = /^rt-[a-z0-9-]{4,40}$/;
const FIELD_ID = /^f-[a-z0-9-]{1,40}$/;

let counter = 0;
export function newId(prefix) {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---- Formats ----
// A format is a picture of the value: A is a letter, 9 is a digit, * is either, anything else is itself.
// People can write one without knowing regular expressions, and it can also tidy what they type.

const CLASS = { A: /[a-z]/i, 9: /\d/, '*': /[a-z0-9]/i };
const SEPARATOR = /[\s\-/.]/;

// Returns the value tidied to the format (missing dashes added, letters in capitals), or null if it does not fit.
export function applyFormat(format, value) {
  const raw = [...value.trim()];
  let i = 0;
  let out = '';
  for (const f of format) {
    const wanted = CLASS[f];
    if (wanted) {
      while (i < raw.length && SEPARATOR.test(raw[i])) i += 1;
      if (i >= raw.length || !wanted.test(raw[i])) return null;
      out += raw[i].toUpperCase();
      i += 1;
    } else {
      if (i < raw.length && raw[i].toUpperCase() === f.toUpperCase()) i += 1;
      else if (!SEPARATOR.test(f)) return null; // only separators may be left out
      out += f;
    }
  }
  return raw.slice(i).every((c) => SEPARATOR.test(c)) ? out : null;
}

// ---- Fields and types ----

const f = (id, label, kind, extra = {}) => ({ id: `f-${id}`, label, kind, required: false, secret: false, remind: null, ...extra });
const EMIRATES = ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'];

// Starting points. Using one copies it into the user's own types, where every part can be changed.
export const TEMPLATES = [
  { key: 'uae-driving-licence', name: 'UAE Driving Licence', icon: '🚗', fields: [
    f('number', 'Licence number', 'text', { required: true, secret: true }),
    f('traffic', 'Traffic code number', 'text'),
    f('place', 'Place of issue', 'choice', { options: EMIRATES }),
    f('class', 'Vehicle class', 'choice', { options: ['Light vehicle', 'Motorcycle', 'Heavy vehicle', 'Light bus', 'Heavy bus', 'Other'] }),
    f('issued', 'Issue date', 'date'),
    f('expires', 'Expiry date', 'date', { required: true, remind: 30 }),
  ] },
  { key: 'passport', name: 'Passport', icon: '🛂', fields: [
    f('number', 'Passport number', 'text', { required: true, secret: true }),
    f('nationality', 'Nationality', 'text'),
    f('place', 'Place of issue', 'text'),
    f('issued', 'Issue date', 'date'),
    f('expires', 'Expiry date', 'date', { required: true, remind: 180 }),
  ] },
  { key: 'emirates-id', name: 'Emirates ID', icon: '🪪', fields: [
    f('number', 'ID number', 'text', { required: true, secret: true, format: '999-9999-9999999-9' }),
    f('card', 'Card number', 'text', { secret: true }),
    f('expires', 'Expiry date', 'date', { required: true, remind: 30 }),
  ] },
  { key: 'vehicle-registration', name: 'Vehicle Registration', icon: '🚙', fields: [
    f('plate', 'Plate number', 'text', { required: true }),
    f('place', 'Registered in', 'choice', { options: EMIRATES }),
    f('model', 'Make and model', 'text'),
    f('chassis', 'Chassis number', 'text', { secret: true }),
    f('expires', 'Registration expiry', 'date', { required: true, remind: 30 }),
    f('insurance', 'Insurance expiry', 'date', { remind: 30 }),
  ] },
  { key: 'insurance-policy', name: 'Insurance Policy', icon: '🛡️', fields: [
    f('kind', 'What it covers', 'choice', { options: ['Health', 'Car', 'Home', 'Life', 'Travel', 'Other'] }),
    f('insurer', 'Insurer', 'text', { required: true }),
    f('number', 'Policy number', 'text', { required: true, secret: true }),
    f('helpline', 'Claims phone number', 'text'),
    f('starts', 'Start date', 'date'),
    f('expires', 'End date', 'date', { required: true, remind: 30 }),
  ] },
  { key: 'indian-pan-card', name: 'Indian PAN Card', icon: '💳', fields: [
    f('number', 'PAN', 'text', { required: true, secret: true, format: 'AAAAA9999A' }),
    f('name', 'Name on card', 'text'),
    f('born', 'Date of birth', 'date'),
  ] },
];

export const blankField = () => ({ id: newId('f'), label: '', kind: 'text', required: false, secret: false, remind: null });
export const blankType = () => ({ id: newId('rt'), name: '', icon: '📄', fields: [blankField()] });

const copyFields = (fields) => fields.map((x) => ({ ...x, ...(x.options ? { options: [...x.options] } : {}) }));

export const typeFromTemplate = (t) => ({ id: newId('rt'), name: t.name, icon: t.icon, template: t.key, fields: copyFields(t.fields) });
export const duplicateType = (t) => ({ id: newId('rt'), name: `${t.name} (copy)`.slice(0, MAX_LABEL), icon: t.icon, fields: copyFields(t.fields.filter((x) => !x.removed)) });

// Removed fields stay in the type so their saved values can be brought back.
export const visibleFields = (type) => type.fields.filter((x) => !x.removed);

const isText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

function fieldProblem(x) {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !FIELD_ID.test(x.id)) return 'a field has a bad id';
  if (!isText(x.label, MAX_LABEL)) return `every field needs a name of up to ${MAX_LABEL} characters`;
  if (!Object.prototype.hasOwnProperty.call(FIELD_KINDS, x.kind)) return `"${x.label}" has an unknown kind`;
  if (typeof x.required !== 'boolean' || typeof x.secret !== 'boolean') return `"${x.label}" is damaged`;
  if (!(x.remind === null || (x.kind === 'date' && Number.isInteger(x.remind) && x.remind >= 0 && x.remind <= MAX_REMIND_DAYS))) return `the reminder for "${x.label}" must be 0 to ${MAX_REMIND_DAYS} days before`;
  if (x.kind === 'choice') {
    if (!Array.isArray(x.options) || !x.options.length || x.options.length > MAX_OPTIONS || !x.options.every((o) => isText(o, MAX_LABEL))) return `"${x.label}" needs 1 to ${MAX_OPTIONS} choices`;
    if (new Set(x.options).size !== x.options.length) return `"${x.label}" lists the same choice twice`;
  }
  if (x.format !== undefined && (x.kind !== 'text' || !isText(x.format, MAX_FORMAT))) return `the format of "${x.label}" is not valid`;
  return null;
}

export function typeProblem(t) {
  if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !TYPE_ID.test(t.id)) return 'it has a bad id';
  if (!isText(t.name, MAX_LABEL)) return `it needs a name of up to ${MAX_LABEL} characters`;
  if (typeof t.icon !== 'string' || t.icon.length > 16) return 'its icon is not valid';
  if (!Array.isArray(t.fields) || t.fields.length > MAX_FIELDS * 3) return 'its fields are damaged';
  for (const x of t.fields) {
    const problem = fieldProblem(x);
    if (problem) return problem;
  }
  if (new Set(t.fields.map((x) => x.id)).size !== t.fields.length) return 'two fields share an id';
  const shown = visibleFields(t);
  if (!shown.length || shown.length > MAX_FIELDS) return `it needs 1 to ${MAX_FIELDS} fields`;
  const names = shown.map((x) => x.label.trim().toLowerCase());
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) return `two fields are called "${twice}"`;
  return null;
}

// Tidies what the editor holds. Returns { type } or { error }.
export function finishType(draft) {
  const type = {
    ...draft,
    name: draft.name.trim(),
    icon: draft.icon.trim() || '📄',
    fields: draft.fields.map(({ options, format, ...x }) => ({
      ...x,
      label: x.label.trim(),
      remind: x.kind === 'date' ? x.remind : null,
      ...(x.kind === 'choice' ? { options: (options || []).map((o) => o.trim()).filter(Boolean) } : {}),
      ...(x.kind === 'text' && format?.trim() ? { format: format.trim() } : {}),
    })),
  };
  const problem = typeProblem(type);
  return problem ? { error: `This record type can't be saved: ${problem}.` } : { type };
}

// ---- Sharing a type (never the records) ----

export function exportType(type) {
  const fields = visibleFields(type);
  return JSON.stringify({ app: 'dxjsutils', kind: 'record-type', format: 1, type: { name: type.name, icon: type.icon, fields } }, null, 2);
}

export const typeFileName = (type) => `${type.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'record'}.record-type.json`;

export function importType(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { error: 'This file is not a record type (it is not JSON).' };
  }
  if (data?.app !== 'dxjsutils' || data.kind !== 'record-type' || !data.type) return { error: 'This file is not a record type from this app.' };
  if (data.format !== 1) return { error: 'This record type was made by a newer version of the app.' };
  const { name, icon, fields } = data.type;
  // Copy known properties only, so nothing unexpected from a stranger's file is stored.
  const type = {
    id: newId('rt'),
    name,
    icon,
    fields: Array.isArray(fields)
      ? fields.map((x) => ({
        id: x?.id, label: x?.label, kind: x?.kind, required: x?.required, secret: x?.secret, remind: x?.remind ?? null,
        ...(x?.options !== undefined ? { options: x.options } : {}),
        ...(x?.format !== undefined ? { format: x.format } : {}),
      }))
      : null,
  };
  const problem = typeProblem(type);
  return problem ? { error: `This record type can't be used: ${problem}.` } : { type };
}

// ---- Values ----

// Checks one typed value. Returns { value } (tidied, '' when empty) or { error }.
export function checkValue(field, input) {
  const text = String(input ?? '').trim();
  if (!text) return field.required ? { error: `Enter ${field.label}.` } : { value: '' };
  if (text.length > MAX_VALUE) return { error: `${field.label} is too long.` };
  if (field.kind === 'date' && !isDate(text)) return { error: `Enter a valid date for ${field.label}.` };
  if (field.kind === 'number' && !/^-?\d+([.,]\d+)?$/.test(text.replace(/[\s,](?=\d{3}(\D|$))/g, ''))) return { error: `${field.label} must be a number.` };
  if (field.kind === 'text' && field.format) {
    const value = applyFormat(field.format, text);
    return value ? { value } : { error: `${field.label} should look like ${field.format} (A is a letter, 9 is a digit${field.format.includes('*') ? ', * is either' : ''}).` };
  }
  return { value: text };
}
