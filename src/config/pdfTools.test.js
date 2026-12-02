const { PDFDocument, PDFName } = require('pdf-lib');
const { parsePartGroups, splitEvery, partName } = require('../utilities/pdfTools/utils/pages');
const { labelOrigin, centeredRotatedOrigin, fitDiagonal, pageLabel } = require('../utilities/pdfTools/utils/layout');
const { itemsToText, pagesToText } = require('../utilities/pdfTools/utils/text');
const pdf = require('../utilities/pdfTools/utils/pdf');

async function samplePdf(pages = 5, { title } = {}) {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) d.addPage([595, 842]);
  if (title) d.setTitle(title);
  d.setAuthor('Jane Writer');
  return d.save();
}

test('split groups: fixed size or comma-separated parts', () => {
  expect(splitEvery(2, 5)).toEqual([[0, 1], [2, 3], [4]]);
  expect(splitEvery('3', 3)).toEqual([[0, 1, 2]]);
  expect(() => splitEvery(0, 3)).toThrow(/how many pages/);
  expect(parsePartGroups('1-2, 3, 4-', 5)).toEqual([[0, 1], [2], [3, 4]]);
  expect(parsePartGroups('1 - 2, 5', 5)).toEqual([[0, 1], [4]]);
  expect(() => parsePartGroups('1-9', 5)).toThrow(/outside/);
  expect(() => parsePartGroups(' , ', 5)).toThrow(/Enter the parts/);
  expect(partName('report', 0, 3)).toBe('report-part-01.pdf');
  expect(partName('report', 99, 120)).toBe('report-part-100.pdf');
});

test('page labels and their placement', () => {
  expect(pageLabel('pageOf', 3, 12)).toBe('Page 3 of 12');
  expect(pageLabel('slash', 3, 12)).toBe('3 / 12');
  expect(pageLabel('nope', 3, 12)).toBe('3');
  const box = { width: 600, height: 800 };
  expect(labelOrigin(box, 100, 10, 'bottom-center', 30)).toEqual({ x: 250, y: 30 });
  expect(labelOrigin(box, 100, 10, 'bottom-right', 30)).toEqual({ x: 470, y: 30 });
  expect(labelOrigin(box, 100, 10, 'top-left', 30)).toEqual({ x: 30, y: 800 - 30 - 7.2 });
});

test('rotated watermark text is centred on the page', () => {
  const box = { width: 600, height: 800 };
  const flat = centeredRotatedOrigin(box, 200, 40, 0);
  expect(flat.x).toBeCloseTo(200);
  expect(flat.y).toBeCloseTo(400 - 14);
  // Rotating about the origin, the text's centre (half width along, half cap height up) lands mid-page.
  const t = Math.PI / 4;
  const o = centeredRotatedOrigin(box, 200, 40, 45);
  const cx = o.x + 100 * Math.cos(t) - 14 * Math.sin(t);
  const cy = o.y + 100 * Math.sin(t) + 14 * Math.cos(t);
  expect(cx).toBeCloseTo(300);
  expect(cy).toBeCloseTo(400);
  expect(fitDiagonal(box, 10, 60)).toBe(60);
  expect(fitDiagonal(box, 100, 60)).toBeCloseTo(8);
});

test('text items become lines, using end-of-line marks and baseline changes', () => {
  const at = (y) => [10, 0, 0, 10, 0, y];
  expect(itemsToText([
    { str: 'Hello', transform: at(700), hasEOL: false },
    { str: ' world', transform: at(700), hasEOL: true },
    { str: 'Second line', transform: at(686), hasEOL: false },
    { str: 'Third, no EOL mark', transform: at(672), hasEOL: false },
  ])).toBe('Hello world\nSecond line\nThird, no EOL mark');
  // The pattern pdf.js 4 produces for drawn lines: text with an end-of-line mark, then an empty EOL item.
  expect(itemsToText([
    { str: 'Smoke page 1', transform: at(240), hasEOL: true },
    { str: '', transform: at(240), hasEOL: true },
    { str: 'second line', transform: at(210), hasEOL: false },
  ])).toBe('Smoke page 1\nsecond line');
  expect(itemsToText([])).toBe('');
  expect(pagesToText(['a', 'b'])).toBe('--- Page 1 ---\na\n\n--- Page 2 ---\nb');
});

test('split, page numbers and watermark produce valid PDFs', async () => {
  const src = await samplePdf(5);
  const parts = await pdf.splitPdf(src, splitEvery(2, 5));
  const counts = await Promise.all(parts.map(async (p) => (await PDFDocument.load(p)).getPageCount()));
  expect(counts).toEqual([2, 2, 1]);

  const numbered = await pdf.addPageNumbers(src, { pages: [0, 1, 2, 3, 4], format: 'pageOf' });
  expect((await PDFDocument.load(numbered)).getPageCount()).toBe(5);
  expect(numbered.length).toBeGreaterThan(src.length);

  const marked = await pdf.addWatermark(src, { pages: [0], text: 'DRAFT', opacity: 0.3 });
  expect((await PDFDocument.load(marked)).getPageCount()).toBe(5);
  await expect(pdf.addWatermark(src, { pages: [0], text: '  ' })).rejects.toThrow(/Enter the watermark/);
  await expect(pdf.addWatermark(src, { pages: [0], text: 'سري' })).rejects.toThrow(/Western European/);
});

test('properties can be read, edited and removed completely', async () => {
  const src = await samplePdf(1, { title: 'Quarterly report' });
  const m = await pdf.readMetadata(src);
  expect(m.title).toBe('Quarterly report');
  expect(m.author).toBe('Jane Writer');
  expect(m.producer).toMatch(/pdf-lib/);

  const edited = await pdf.writeMetadata(src, { ...m, title: 'Q3', author: '', keywords: 'finance, q3' });
  const e = await pdf.readMetadata(edited);
  expect(e).toMatchObject({ title: 'Q3', author: '', keywords: 'finance, q3' });
  expect(e.modified).not.toBe('');

  const stripped = await pdf.writeMetadata(src, {}, { strip: true });
  const doc = await PDFDocument.load(stripped, { updateMetadata: false });
  expect(doc.getInfoDict().keys()).toEqual([]);
  expect(doc.catalog.get(PDFName.of('Metadata'))).toBeUndefined();
  expect(await pdf.readMetadata(stripped)).toMatchObject({ title: '', author: '', producer: '', created: '' });
});

test('organise: reorder, turn, duplicate and drop pages', async () => {
  const { PDFDocument } = require('pdf-lib');
  const { organisePdf, moveItem } = require('../utilities/pdfTools/utils/pdf');
  const doc = await PDFDocument.create();
  [100, 200, 300].forEach((w) => doc.addPage([w, 50]));
  const bytes = await doc.save();
  const out = await PDFDocument.load(await organisePdf(bytes, [{ index: 2, rotate: 0 }, { index: 0, rotate: 90 }, { index: 0, rotate: 0 }]));
  expect(out.getPageCount()).toBe(3);
  expect(out.getPage(0).getWidth()).toBe(300);
  expect(out.getPage(1).getRotation().angle).toBe(90);
  expect(out.getPage(2).getRotation().angle).toBe(0);
  await expect(organisePdf(bytes, [])).rejects.toThrow(/every page/);
  expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
});
