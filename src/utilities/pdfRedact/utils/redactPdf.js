import { PDFDocument } from 'pdf-lib';
import { displaySize } from '../../pdfSign/utils/place';

// Real redaction: a page with black-out boxes is replaced by a picture of itself with the boxes
// painted in, so the covered text, images and form data no longer exist anywhere in the file.
// (Drawing a black rectangle over a PDF page does NOT do this: the text underneath stays.)
// Pages with no boxes are copied unchanged, so they keep their text and stay sharp.
//
// boxes: { [pageIndex]: [{ x, y, w, h }] } as fractions of the displayed page.
// rasterize(pageIndex, boxes) → Promise<{ bytes: Uint8Array, kind: 'jpeg' | 'png' }>
export async function buildRedactedPdf(bytes, boxes, rasterize) {
  let src;
  try {
    src = await PDFDocument.load(bytes);
  } catch (e) {
    if (/encrypt/i.test(e.message)) throw new Error('This PDF is password-protected. Remove the password first.');
    throw new Error('This file could not be read as a PDF');
  }
  const out = await PDFDocument.create();
  const count = src.getPageCount();
  for (let i = 0; i < count; i += 1) {
    const list = boxes[i] || [];
    if (!list.length) {
      // eslint-disable-next-line no-await-in-loop
      const [copy] = await out.copyPages(src, [i]);
      out.addPage(copy);
    } else {
      const page = src.getPage(i);
      const { width, height } = page.getCropBox();
      const { width: w, height: h } = displaySize({ W: width, H: height, rotation: page.getRotation().angle });
      // eslint-disable-next-line no-await-in-loop
      const img = await rasterize(i, list);
      // eslint-disable-next-line no-await-in-loop
      const image = img.kind === 'png' ? await out.embedPng(img.bytes) : await out.embedJpg(img.bytes);
      out.addPage([w, h]).drawImage(image, { x: 0, y: 0, width: w, height: h });
    }
  }
  return out.save();
}

// Black-out boxes in canvas pixels, from fractions of the page; kept inside the canvas.
export function boxesToPixels(list, width, height) {
  return list.map((b) => {
    const x = Math.max(0, Math.floor(b.x * width));
    const y = Math.max(0, Math.floor(b.y * height));
    return { x, y, w: Math.min(width - x, Math.ceil(b.w * width) + 1), h: Math.min(height - y, Math.ceil(b.h * height) + 1) };
  });
}

// A drag from a to b (fractions of the page, any direction) as a box; null if too small to matter.
export function boxFromDrag(a, b, minSize = 0.004) {
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const x = clamp(Math.min(a.x, b.x));
  const y = clamp(Math.min(a.y, b.y));
  const w = clamp(Math.max(a.x, b.x)) - x;
  const h = clamp(Math.max(a.y, b.y)) - y;
  return w >= minSize && h >= minSize ? { x, y, w, h } : null;
}
