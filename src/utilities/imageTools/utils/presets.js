// Photo sizes for forms (passport, visa, ID). Always check the size your authority asks for:
// these are common ones, not a rule book.
export const PHOTO_PRESETS = [
  { id: 'p35x45', label: 'Passport 35 × 45 mm (UK, EU, Australia, Schengen visa…)', wMm: 35, hMm: 45 },
  { id: 'us2x2', label: 'US passport & visa 2 × 2 in (51 × 51 mm)', wMm: 50.8, hMm: 50.8 },
  { id: 'cn33x48', label: 'China visa 33 × 48 mm', wMm: 33, hMm: 48 },
  { id: 'ca50x70', label: 'Canada passport 50 × 70 mm', wMm: 50, hMm: 70 },
  { id: 'custom', label: 'Custom size (mm)', wMm: 35, hMm: 45 },
];

export const mmToPx = (mm, dpi = 300) => Math.max(1, Math.round((mm / 25.4) * dpi));

// Pixel size of a preset at a resolution.
export const presetPixels = (p, dpi = 300) => ({ w: mmToPx(p.wMm, dpi), h: mmToPx(p.hMm, dpi) });

// The biggest centred crop of a picture with the given width/height ratio.
export function centeredCrop(imgW, imgH, ratio) {
  let w = imgW;
  let h = w / ratio;
  if (h > imgH) { h = imgH; w = h * ratio; }
  return { x: Math.round((imgW - w) / 2), y: Math.round((imgH - h) / 2), w: Math.round(w), h: Math.round(h) };
}

// Lay copies of a photo out on a sheet (e.g. 6 × 4 in at 300 dpi = 1800 × 1200 px), centred,
// as many as fit. Tries both photo orientations and keeps the one that fits more.
export function tileSheet(photoW, photoH, sheetW, sheetH, gap = 12) {
  const grid = (w, h, rotated) => {
    const cols = Math.floor((sheetW + gap) / (w + gap));
    const rows = Math.floor((sheetH + gap) / (h + gap));
    const left = Math.round((sheetW - (cols * w + (cols - 1) * gap)) / 2);
    const top = Math.round((sheetH - (rows * h + (rows - 1) * gap)) / 2);
    const cells = [];
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) cells.push({ x: left + c * (w + gap), y: top + r * (h + gap), w, h, rotated });
    return cells;
  };
  const a = grid(photoW, photoH, false);
  const b = grid(photoH, photoW, true);
  return b.length > a.length ? b : a;
}
