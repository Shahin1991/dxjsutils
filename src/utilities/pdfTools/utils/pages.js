// Parse "1-3, 5, 8-" style page lists into 0-based indexes (order kept, duplicates allowed).
export function parsePageRanges(text, pageCount) {
  const t = String(text).trim();
  if (!t) throw new Error('Enter the pages, e.g. 1-3, 5');
  const out = [];
  t.split(/[,\s]+/).filter(Boolean).forEach((part) => {
    const m = part.match(/^(\d+)?(-)?(\d+)?$/);
    if (!m || (!m[1] && !m[3])) throw new Error(`"${part}" is not a page or range`);
    const start = m[1] ? Number(m[1]) : 1;
    const end = m[2] ? (m[3] ? Number(m[3]) : pageCount) : start;
    if (start < 1 || end < 1 || start > pageCount || end > pageCount) throw new Error(`Page ${start > pageCount || start < 1 ? start : end} is outside 1–${pageCount}`);
    const step = start <= end ? 1 : -1;
    for (let p = start; p !== end + step; p += step) out.push(p - 1);
  });
  return out;
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}

// Split: each comma-separated item is one part. "1-3, 4-6, 7-" gives three files.
export function parsePartGroups(text, pageCount) {
  const parts = String(text).split(',').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) throw new Error('Enter the parts, e.g. 1-3, 4-6, 7-');
  return parts.map((p) => parsePageRanges(p.replace(/\s+/g, ''), pageCount));
}

// Split: consecutive parts of n pages; the last part may be shorter.
export function splitEvery(n, pageCount) {
  const size = Math.floor(Number(n));
  if (!(size >= 1)) throw new Error('Enter how many pages each part should have');
  const groups = [];
  for (let start = 0; start < pageCount; start += size) {
    groups.push(Array.from({ length: Math.min(size, pageCount - start) }, (_, i) => start + i));
  }
  return groups;
}

// "report-part-01.pdf", padded so the files sort in order.
export function partName(base, i, total, ext = 'pdf') {
  const width = String(total).length < 2 ? 2 : String(total).length;
  return `${base}-part-${String(i + 1).padStart(width, '0')}.${ext}`;
}
