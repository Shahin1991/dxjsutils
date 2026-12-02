// Page → picture with the black-out boxes painted in. Loaded on demand (pdf.js needs import.meta).
import { openPdf } from '../../pdfSign/utils/render';
import { boxesToPixels } from './redactPdf';

const MAX_PIXELS = 40e6;

export async function openForRedaction(bytes) {
  const doc = await openPdf(bytes);
  const rasterize = async (index, boxes, { dpi = 200, quality = 0.92 } = {}) => {
    const page = await doc.getPage(index + 1);
    let viewport = page.getViewport({ scale: dpi / 72 });
    const pixels = viewport.width * viewport.height;
    if (pixels > MAX_PIXELS) viewport = page.getViewport({ scale: (dpi / 72) * Math.sqrt(MAX_PIXELS / pixels) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    ctx.fillStyle = '#000';
    boxesToPixels(boxes, canvas.width, canvas.height).forEach((b) => ctx.fillRect(b.x, b.y, b.w, b.h));
    const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('The page image could not be made'))), 'image/jpeg', quality));
    page.cleanup();
    canvas.width = 0;
    canvas.height = 0;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: 'jpeg' };
  };
  return { doc, rasterize };
}
