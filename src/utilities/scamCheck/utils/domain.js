import { SUFFIX_RULES } from './suffixData';

const RULES = new Set(SUFFIX_RULES.split(' '));

// How many of the host's last labels form its public suffix (the part anyone can register under).
function suffixLength(labels) {
  for (let i = 0; i < labels.length; i += 1) {
    const name = labels.slice(i).join('.');
    if (RULES.has(`!${name}`)) return labels.length - i - 1;
    if (RULES.has(name)) return labels.length - i;
    if (i + 1 < labels.length && RULES.has(`*.${labels.slice(i + 1).join('.')}`)) return labels.length - i;
  }
  return 1; // an ending the list doesn't know
}

export const labelsOf = (host) => host.toLowerCase().replace(/\.$/, '').split('.');

// The part of a hostname someone actually registered, e.g. "login.bank.co.ae" → "bank.co.ae".
// `host` is in the ASCII form the URL API gives. Returns null if there is no such part.
export function registrableDomain(host) {
  const labels = labelsOf(host);
  const length = suffixLength(labels);
  if (labels.length <= length || labels.some((l) => !l)) return null;
  return labels.slice(-(length + 1)).join('.');
}

// True if the host ends in an ending that is on the list.
export function hasKnownEnding(host) {
  const last = labelsOf(host).pop();
  return RULES.has(last) || RULES.has(`*.${last}`);
}
