import { PDFDocument, PDFHexString, PDFName, StandardFonts, degrees, rgb } from 'pdf-lib';
import { centeredRotatedOrigin, fitDiagonal, labelOrigin, pageLabel } from './layout';

async function load(bytes, options) {
  try {
    return await PDFDocument.load(bytes, options);
  } catch (e) {
    if (/encrypt/i.test(e.message)) throw new Error('This PDF is password-protected. Remove the password first.');
    throw new Error('This file could not be read as a PDF');
  }
}

export async function pdfInfo(bytes) {
  const doc = await load(bytes);
  return { pages: doc.getPageCount(), title: doc.getTitle() || '', author: doc.getAuthor() || '' };
}

export async function mergePdfs(list) {
  const out = await PDFDocument.create();
  for (const bytes of list) {
    // eslint-disable-next-line no-await-in-loop
    const src = await load(bytes);
    // eslint-disable-next-line no-await-in-loop
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return out.save();
}

// New PDF with the given 0-based pages, in that order (so it can also reorder).
export async function extractPages(bytes, indexes) {
  const src = await load(bytes);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, indexes);
  pages.forEach((p) => out.addPage(p));
  return out.save();
}

export async function removePages(bytes, indexes) {
  const src = await load(bytes);
  const drop = new Set(indexes);
  const keep = src.getPageIndices().filter((i) => !drop.has(i));
  if (keep.length === 0) throw new Error('You cannot remove every page');
  return extractPages(bytes, keep);
}

export async function rotatePages(bytes, indexes, angle) {
  const doc = await load(bytes);
  new Set(indexes).forEach((i) => {
    const page = doc.getPage(i);
    page.setRotation(degrees((page.getRotation().angle + angle + 360) % 360));
  });
  return doc.save();
}

export async function splitPdf(bytes, groups) {
  const out = [];
  for (const g of groups) {
    // eslint-disable-next-line no-await-in-loop
    out.push(await extractPages(bytes, g));
  }
  return out;
}

// The built-in PDF fonts only cover Western European letters (WinAnsi).
function friendlyFontError(e) {
  if (/WinAnsi cannot encode/i.test(e.message)) {
    return new Error('Only Western European letters, digits and common symbols can be used here. Arabic, Cyrillic, Asian scripts and emoji are not supported yet.');
  }
  return e;
}

// opts: { pages: 0-based indexes, format, position, size, margin, start } where start is the
// number shown on the first numbered page.
export async function addPageNumbers(bytes, { pages, format = 'plain', position = 'bottom-center', size = 11, margin = 28, start = 1 }) {
  const doc = await load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const numbered = [...new Set(pages)].sort((a, b) => a - b);
  const total = numbered.length + start - 1;
  try {
    numbered.forEach((i, k) => {
      const page = doc.getPage(i);
      const text = pageLabel(format, start + k, total);
      const w = font.widthOfTextAtSize(text, size);
      const box = page.getSize();
      const { x, y } = labelOrigin(box, w, size, position, margin);
      page.drawText(text, { x, y, size, font, color: rgb(0.2, 0.2, 0.2) });
    });
  } catch (e) {
    throw friendlyFontError(e);
  }
  return doc.save();
}

// Diagonal text across the middle of each chosen page. opacity 0–1.
export async function addWatermark(bytes, { pages, text, size = 60, opacity = 0.2, angle = 45 }) {
  if (!String(text).trim()) throw new Error('Enter the watermark text');
  const doc = await load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  try {
    const widthAt1 = font.widthOfTextAtSize(text, 1);
    new Set(pages).forEach((i) => {
      const page = doc.getPage(i);
      const box = page.getSize();
      const fontSize = fitDiagonal(box, widthAt1, size);
      const { x, y } = centeredRotatedOrigin(box, widthAt1 * fontSize, fontSize, angle);
      page.drawText(text, { x, y, size: fontSize, font, color: rgb(0.5, 0.5, 0.5), opacity, rotate: degrees(angle) });
    });
  } catch (e) {
    throw friendlyFontError(e);
  }
  return doc.save();
}

export const METADATA_FIELDS = [
  ['title', 'Title'],
  ['author', 'Author'],
  ['subject', 'Subject'],
  ['keywords', 'Keywords'],
  ['creator', 'Created with'],
  ['producer', 'PDF made by'],
];

const fmtDate = (d) => (d ? d.toISOString() : '');

export async function readMetadata(bytes) {
  const doc = await load(bytes, { updateMetadata: false });
  return {
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    keywords: doc.getKeywords() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || '',
    created: fmtDate(doc.getCreationDate()),
    modified: fmtDate(doc.getModificationDate()),
    hasXmp: Boolean(doc.catalog.get(PDFName.of('Metadata'))),
  };
}

// Writes the given fields; empty ones are removed. With strip, every document-information
// entry (including dates) and the XMP metadata stream are removed. Page content is untouched.
export async function writeMetadata(bytes, fields, { strip = false } = {}) {
  const doc = await load(bytes, { updateMetadata: false });
  const info = doc.getInfoDict();
  if (strip) {
    info.keys().forEach((k) => info.delete(k));
    doc.catalog.delete(PDFName.of('Metadata'));
    return doc.save();
  }
  const names = { title: 'Title', author: 'Author', subject: 'Subject', keywords: 'Keywords', creator: 'Creator', producer: 'Producer' };
  Object.entries(names).forEach(([field, pdfName]) => {
    const v = String(fields[field] ?? '').trim();
    // Written directly (as pdf-lib's own setters do) so keywords keep the user's separators.
    if (!v) info.delete(PDFName.of(pdfName));
    else info.set(PDFName.of(pdfName), PDFHexString.fromText(v));
  });
  doc.setModificationDate(new Date());
  return doc.save();
}

// Build a PDF from a plan: [{ index, rotate }] in the new page order (0-based source page,
// extra clockwise turn in degrees). A page may appear twice (duplicate); leave one out to delete it.
export async function organisePdf(bytes, plan) {
  if (!plan.length) throw new Error('You cannot remove every page');
  const src = await load(bytes);
  const out = await PDFDocument.create();
  const copies = await out.copyPages(src, plan.map((p) => p.index));
  copies.forEach((page, i) => {
    const turn = ((plan[i].rotate || 0) % 360 + 360) % 360;
    if (turn) page.setRotation(degrees((page.getRotation().angle + turn) % 360));
    out.addPage(page);
  });
  return out.save();
}

// Move item `from` so it ends up at position `to` (both 0-based); returns a new array.
export function moveItem(list, from, to) {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
