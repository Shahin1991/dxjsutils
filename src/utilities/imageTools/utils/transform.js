// Image Tools pipeline maths, kept free of the DOM so it can be tested:
// crop (in source pixels) → rotate / flip → resize → draw on a canvas.
// Sizes are whole pixels, at least 1.

export const ASPECTS = { free: null, '1:1': 1, '4:3': 4 / 3, '3:2': 3 / 2, '16:9': 16 / 9 };
export const MAX_SIDE = 16384; // Chromium's canvas side limit
const px = (n) => Math.max(1, Math.round(n));

// Keep a crop rectangle inside the image, with a size of at least 1×1.
export function clampCrop({ x, y, w, h }, imgW, imgH) {
  const cx = Math.min(Math.max(0, Math.round(x)), imgW - 1);
  const cy = Math.min(Math.max(0, Math.round(y)), imgH - 1);
  return { x: cx, y: cy, w: Math.min(px(w), imgW - cx), h: Math.min(px(h), imgH - cy) };
}

// The rectangle dragged from a to b (source pixels), optionally locked to an aspect ratio
// (width / height), kept inside the image.
export function cropFromDrag(a, b, aspect, imgW, imgH) {
  let w = Math.abs(b.x - a.x);
  let h = Math.abs(b.y - a.y);
  if (aspect) {
    // Grow the shorter side to match the ratio, then shrink if that leaves the image.
    if (w / Math.max(h, 1e-9) > aspect) h = w / aspect;
    else w = h * aspect;
    const roomW = b.x >= a.x ? imgW - a.x : a.x;
    const roomH = b.y >= a.y ? imgH - a.y : a.y;
    const scale = Math.min(1, roomW / Math.max(w, 1e-9), roomH / Math.max(h, 1e-9));
    w *= scale;
    h *= scale;
  }
  const x = b.x >= a.x ? a.x : a.x - w;
  const y = b.y >= a.y ? a.y : a.y - h;
  return clampCrop({ x, y, w, h }, imgW, imgH);
}

// Size after a quarter-turn rotation.
export function rotatedSize(w, h, rotate) {
  return rotate % 180 === 0 ? { w, h } : { w: h, h: w };
}

// Final size for a resize option, given the size after crop and rotation.
// resize: { mode: 'none' } | { mode: 'exact', w, h } | { mode: 'fit', maxW, maxH, enlarge } | { mode: 'percent', percent }
export function resizedSize(w, h, resize = { mode: 'none' }) {
  let scale = 1;
  if (resize.mode === 'exact') {
    const w = Math.round(Number(resize.w));
    const h = Math.round(Number(resize.h));
    if (!(w >= 1 && h >= 1)) throw new Error('Enter a width and a height');
    if (w > MAX_SIDE || h > MAX_SIDE) throw new Error(`The largest side allowed is ${MAX_SIDE}`);
    return { w, h };
  }
  if (resize.mode === 'percent') {
    scale = Number(resize.percent) / 100;
    if (!(scale > 0)) throw new Error('Enter a percentage above 0');
  } else if (resize.mode === 'fit') {
    const maxW = Number(resize.maxW) || Infinity;
    const maxH = Number(resize.maxH) || Infinity;
    if (maxW === Infinity && maxH === Infinity) throw new Error('Enter a width or a height');
    scale = Math.min(maxW / w, maxH / h);
    if (!resize.enlarge) scale = Math.min(scale, 1);
  }
  const out = { w: px(w * scale), h: px(h * scale) };
  if (out.w > MAX_SIDE || out.h > MAX_SIDE) throw new Error(`The result would be ${out.w}×${out.h} pixels; the largest side allowed is ${MAX_SIDE}`);
  return out;
}

// Everything a canvas needs to draw the result: the canvas size, then
//   translate(canvas.w / 2, canvas.h / 2); scale(scaleX, scaleY); rotate(angle in degrees);
//   drawImage(img, source.x, source.y, source.w, source.h, -draw.w / 2, -draw.h / 2, draw.w, draw.h).
// Scaling before rotating makes the flips mirror the finished (rotated) image, which is what
// "flip horizontally" means to the person looking at it.
export function drawPlan(imgW, imgH, { crop, rotate = 0, flipH = false, flipV = false, resize, scale } = {}) {
  const c = crop ? clampCrop(crop, imgW, imgH) : { x: 0, y: 0, w: imgW, h: imgH };
  const turned = rotatedSize(c.w, c.h, rotate);
  let out = resizedSize(turned.w, turned.h, resize);
  // Extra shrink on top of the resize (used when fitting under a size limit).
  if (scale > 0 && scale < 1) out = { w: px(out.w * scale), h: px(out.h * scale) };
  // Draw size before rotation: the output size turned back.
  const draw = rotatedSize(out.w, out.h, rotate);
  return {
    canvas: out,
    source: c,
    angle: ((rotate % 360) + 360) % 360,
    scaleX: flipH ? -1 : 1,
    scaleY: flipV ? -1 : 1,
    draw: { w: draw.w, h: draw.h },
  };
}
