// Records and what they mean for reminders. All functions are pure and return new data.
import { isDate } from '../../dueDates/utils/schedule';
import { MAX_REMIND_DAYS, checkValue, newId, typeProblem, visibleFields } from './types';

export const VERSION = 1;
const RECORD_ID = /^rec-[a-z0-9-]{4,40}$/;
const MAX_TITLE = 120;

export const emptyData = () => ({ types: [], records: [] });

export const blankRecord = (type) => ({ id: null, typeId: type.id, title: '', values: {} });

// Returns { record } or { errors: { fieldId: message } }. Values of removed fields are kept.
export function finishRecord(form, type, now = new Date()) {
  const errors = {};
  const values = { ...form.values };
  const title = form.title.trim();
  if (!title) errors.title = 'Give this record a name, like "Sara\'s licence".';
  else if (title.length > MAX_TITLE) errors.title = `Keep the name under ${MAX_TITLE} characters.`;
  visibleFields(type).forEach((field) => {
    const res = checkValue(field, values[field.id]);
    if (res.error) errors[field.id] = res.error;
    else if (res.value) values[field.id] = res.value;
    else delete values[field.id];
  });
  if (Object.keys(errors).length) return { errors };
  return { record: { id: form.id || newId('rec'), typeId: type.id, title, values, updated: now.toISOString() } };
}

const put = (list, item) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);

export const saveType = (data, type) => ({ ...data, types: put(data.types, type) });
// Saving a record made from a template adds the template's type too.
export const saveRecord = (data, record, type) => ({ types: put(data.types, type), records: put(data.records, record) });
export const removeRecord = (data, id) => ({ ...data, records: data.records.filter((r) => r.id !== id) });
export const recordsOf = (data, typeId) => data.records.filter((r) => r.typeId === typeId);

// Records would be unreadable without their type, so a type in use stays.
export const removeType = (data, id) => (recordsOf(data, id).length ? data : { ...data, types: data.types.filter((t) => t.id !== id) });

// Field ids that hold a value in any record, so the editor knows which kinds can still change.
export function usedFields(data, typeId) {
  return new Set(recordsOf(data, typeId).flatMap((r) => Object.keys(r.values)));
}

// ---- Reminders ----

// One per dated field that asks for one. Holds only the record's name, the field's name and the date:
// this list stays readable while the records are locked.
export function remindersOf(data) {
  return data.records.flatMap((r) => {
    const type = data.types.find((t) => t.id === r.typeId);
    return visibleFields(type)
      .filter((x) => x.kind === 'date' && x.remind !== null && r.values[x.id])
      .map((x) => ({ recordId: r.id, fieldId: x.id, name: r.title, label: x.label, date: r.values[x.id], leadDays: x.remind }));
  });
}

// A reminder in the shape Due Dates uses. `source` marks it as belonging to a record, so it is changed there.
export function dueDatesItem(r) {
  return {
    id: `${r.recordId}-${r.fieldId}`,
    source: { tool: 'my-records', recordId: r.recordId },
    name: r.name,
    label: r.label,
    kind: 'renewal',
    amount: null,
    currency: 'AED',
    schedule: { start: r.date, unit: 'once', every: 1, end: null },
    leadDays: r.leadDays,
    category: 'Documents',
    notes: '',
    paidThrough: null,
    history: [],
    archived: false,
    lastNotified: null,
  };
}

// ---- Checking stored data ----

export function dataProblem(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.types) || !Array.isArray(d.records)) return 'The records are damaged.';
  for (const t of d.types) {
    const problem = typeProblem(t);
    if (problem) return `The record type "${t?.name ?? '?'}" is damaged: ${problem}.`;
  }
  const typeIds = new Set(d.types.map((t) => t.id));
  if (typeIds.size !== d.types.length) return 'Two record types share an id.';
  const ids = new Set();
  for (const r of d.records) {
    const ok = r && typeof r === 'object' && RECORD_ID.test(r.id) && !ids.has(r.id) && typeIds.has(r.typeId)
      && typeof r.title === 'string' && r.title.trim() && typeof r.updated === 'string'
      && r.values && typeof r.values === 'object' && !Array.isArray(r.values) && Object.values(r.values).every((v) => typeof v === 'string');
    if (!ok) return `The record "${r?.title ?? '?'}" is damaged.`;
    const type = d.types.find((t) => t.id === r.typeId);
    if (type.fields.some((x) => x.kind === 'date' && r.values[x.id] && !isDate(r.values[x.id]))) return `The record "${r.title}" has a bad date.`;
    ids.add(r.id);
  }
  return null;
}

const reminderOk = (r) => r && RECORD_ID.test(r.recordId) && typeof r.fieldId === 'string' && typeof r.name === 'string' && typeof r.label === 'string'
  && isDate(r.date) && Number.isInteger(r.leadDays) && r.leadDays >= 0 && r.leadDays <= MAX_REMIND_DAYS;

// What is stored: { version, reminders, data } or, when locked, { version, reminders, locked: encrypted data }.
export function validateStored(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'This is not My Records data.';
  if (s.version !== VERSION) return 'This comes from a different version of My Records.';
  if (!Array.isArray(s.reminders) || !s.reminders.every(reminderOk)) return 'The reminders are damaged.';
  if (typeof s.locked === 'string') return s.locked && s.data === undefined ? null : 'The locked records are damaged.';
  return dataProblem(s.data);
}
