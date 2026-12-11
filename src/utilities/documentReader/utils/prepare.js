// Gets a photo ready for text recognition: upright, not huge, and with the contrast stretched so
// grey paper and shadows do not hide the ink. Needs a DOM, so it is not unit-tested.

const MAX_SIDE = 2800; // larger gains no accuracy and is slow
const MIN_SIDE = 1200; // a small screenshot reads better when enlarged

function loadBitmap(blob) {
  // imageOrientation 'from-image' applies the EXIF rotation phone photos carry.
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}

// Returns a canvas. enhance: grey-scale and stretch contrast between the 2nd and 98th brightness percentile.
export async function prepareImage(blob, { enhance = true } = {}) {
  const bmp = await loadBitmap(blob);
  const long = Math.max(bmp.width, bmp.height);
  const scale = long > MAX_SIDE ? MAX_SIDE / long : long < MIN_SIDE ? Math.min(2, MIN_SIDE / long) : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  if (enhance) stretchContrast(ctx, canvas.width, canvas.height);
  return canvas;
}

function stretchContrast(ctx, w, h) {
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const g = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
    px[i] = g;
    hist[g | 0] += 1;
  }
  const total = w * h;
  let lo = 0;
  let hi = 255;
  for (let sum = 0; lo < 255; lo += 1) { sum += hist[lo]; if (sum > total * 0.02) break; }
  for (let sum = 0; hi > 0; hi -= 1) { sum += hist[hi]; if (sum > total * 0.02) break; }
  if (hi - lo < 40) { // already flat or nearly blank: stretching would only add noise
    ctx.putImageData(img, 0, 0);
    return;
  }
  const range = hi - lo;
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((px[i] - lo) * 255) / range));
    px[i] = v; px[i + 1] = v; px[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
}

export function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.92) {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be made'))), type, quality));
}
