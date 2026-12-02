// Page images and text, using pdf.js. Imported on demand by the PDF Tools screen: pdf.js is large
// and cannot load under Jest (import.meta), so the testable parts live in text.js and pages.js.
import { openPdf } from '../../pdfSign/utils/render';
import { itemsToText } from './text';

// Very large pages at high DPI can exceed what a canvas can hold; cap the pixel count.
const MAX_PIXELS = 40e6;

async function open(bytes) {
  try {
    return await openPdf(bytes);
  } catch (e) {
    if (e?.name === 'PasswordException') throw new Error('This PDF is password-protected. Remove the password first.');
    throw new Error('This file could not be read as a PDF');
  }
}

// Renders the chosen 0-based pages to PNG or JPEG blobs. onProgress(done, total) after each page.
export async function renderPages(bytes, indexes, { format = 'png', dpi = 150, quality = 0.9 } = {}, onProgress) {
  const doc = await open(bytes);
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const out = [];
  try {
    for (const [k, i] of indexes.entries()) {
      // eslint-disable-next-line no-await-in-loop
      const page = await doc.getPage(i + 1);
      let viewport = page.getViewport({ scale: dpi / 72 });
      const pixels = viewport.width * viewport.height;
      if (pixels > MAX_PIXELS) viewport = page.getViewport({ scale: (dpi / 72) * Math.sqrt(MAX_PIXELS / pixels) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; // PDF pages are white unless they paint a background; JPEG has no transparency.
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // eslint-disable-next-line no-await-in-loop
      await page.render({ canvasContext: ctx, viewport }).promise;
      // eslint-disable-next-line no-await-in-loop
      const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The page image could not be made'))), mime, quality));
      out.push({ index: i, blob, width: canvas.width, height: canvas.height });
      page.cleanup();
      canvas.width = 0;
      canvas.height = 0;
      if (onProgress) onProgress(k + 1, indexes.length);
    }
  } finally {
    doc.destroy();
  }
  return out;
}

// Text of every page, in order. Scanned pages have no text layer and come back empty.
export async function extractText(bytes, onProgress) {
  const doc = await open(bytes);
  const pages = [];
  try {
    for (let n = 1; n <= doc.numPages; n += 1) {
      // eslint-disable-next-line no-await-in-loop
      const page = await doc.getPage(n);
      // eslint-disable-next-line no-await-in-loop
      const content = await page.getTextContent();
      pages.push(itemsToText(content.items));
      page.cleanup();
      if (onProgress) onProgress(n, doc.numPages);
    }
  } finally {
    doc.destroy();
  }
  return pages;
}

// Small pictures of every page, in order, for the page organiser. onThumb(index, blobUrl) is called
// as each is ready; the caller owns (and must revoke) the URLs. Stops early if isCancelled() is true.
export async function renderThumbs(bytes, onThumb, isCancelled = () => false, width = 180) {
  const doc = await open(bytes);
  try {
    for (let n = 1; n <= doc.numPages && !isCancelled(); n += 1) {
      // eslint-disable-next-line no-await-in-loop
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: width / base.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // eslint-disable-next-line no-await-in-loop
      await page.render({ canvasContext: ctx, viewport }).promise;
      // eslint-disable-next-line no-await-in-loop
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.8));
      if (blob && !isCancelled()) onThumb(n - 1, URL.createObjectURL(blob), canvas.width / canvas.height);
      page.cleanup();
    }
  } finally {
    doc.destroy();
  }
}
