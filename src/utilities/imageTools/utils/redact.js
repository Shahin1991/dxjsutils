// Hiding parts of a picture. Regions are in the image's own pixels. Effects are drawn onto a
// copy of the full-size image BEFORE crop / turn / resize, so what is hidden stays hidden
// whatever happens afterwards.

export const REDACT_MODES = { box: 'Black box', pixelate: 'Pixelate', blur: 'Blur' };

// Strength scales with the region (and never goes weak on big photos), so text inside
// stays unreadable: pixelate cells are ~1/6 of the short side, blur radius ~1/5.
export function effectStrength(region) {
  const short = Math.min(region.w, region.h);
  return { cell: Math.max(8, Math.round(short / 6)), blur: Math.max(8, Math.round(short / 5)) };
}

// Normalise a region to whole pixels inside the image; null when it is too small to matter.
export function cleanRegion(r, imgW, imgH) {
  const x = Math.min(Math.max(0, Math.round(Math.min(r.x, r.x + r.w))), imgW - 1);
  const y = Math.min(Math.max(0, Math.round(Math.min(r.y, r.y + r.h))), imgH - 1);
  const w = Math.min(Math.round(Math.abs(r.w)), imgW - x);
  const h = Math.min(Math.round(Math.abs(r.h)), imgH - y);
  return w >= 2 && h >= 2 ? { x, y, w, h, mode: r.mode || 'box' } : null;
}

// Returns a canvas (same size as the image) with every region hidden; the canvas carries
// naturalWidth / naturalHeight so it can stand in for an <img>.
export function applyRedactions(img, regions) {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  // Read from an untouched copy so overlapping regions don't smear each other.
  const original = document.createElement('canvas');
  original.width = W;
  original.height = H;
  original.getContext('2d').drawImage(img, 0, 0);

  for (const r of regions) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    if (r.mode === 'pixelate') {
      const { cell } = effectStrength(r);
      const tw = Math.max(1, Math.ceil(r.w / cell));
      const th = Math.max(1, Math.ceil(r.h / cell));
      const tiny = document.createElement('canvas');
      tiny.width = tw;
      tiny.height = th;
      tiny.getContext('2d').drawImage(original, r.x, r.y, r.w, r.h, 0, 0, tw, th);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tiny, 0, 0, tw, th, r.x, r.y, tw * cell, th * cell);
    } else if (r.mode === 'blur') {
      const { blur } = effectStrength(r);
      ctx.fillStyle = '#888';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.filter = `blur(${blur}px)`;
      // Draw a margin-extended source so the edges blur inwards instead of fading to grey.
      ctx.drawImage(original, 0, 0);
    } else {
      ctx.fillStyle = '#000';
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    ctx.restore();
  }
  canvas.naturalWidth = W;
  canvas.naturalHeight = H;
  return canvas;
}
