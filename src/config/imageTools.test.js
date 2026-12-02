const { clampCrop, cropFromDrag, rotatedSize, resizedSize, drawPlan } = require('../utilities/imageTools/utils/transform');

test('crop rectangles stay inside the image', () => {
  expect(clampCrop({ x: -10, y: 5, w: 500, h: 50 }, 400, 300)).toEqual({ x: 0, y: 5, w: 400, h: 50 });
  expect(clampCrop({ x: 390, y: 290, w: 0, h: 0 }, 400, 300)).toEqual({ x: 390, y: 290, w: 1, h: 1 });
  expect(clampCrop({ x: 999, y: 999, w: 10, h: 10 }, 400, 300)).toEqual({ x: 399, y: 299, w: 1, h: 1 });
});

test('dragging gives a rectangle in any direction, optionally locked to a shape', () => {
  expect(cropFromDrag({ x: 10, y: 20 }, { x: 110, y: 70 }, null, 400, 300)).toEqual({ x: 10, y: 20, w: 100, h: 50 });
  expect(cropFromDrag({ x: 110, y: 70 }, { x: 10, y: 20 }, null, 400, 300)).toEqual({ x: 10, y: 20, w: 100, h: 50 });
  // Square: the shorter side grows to match.
  expect(cropFromDrag({ x: 10, y: 20 }, { x: 110, y: 70 }, 1, 400, 300)).toEqual({ x: 10, y: 20, w: 100, h: 100 });
  // 16:9 near the bottom edge shrinks to fit rather than spilling out.
  const r = cropFromDrag({ x: 0, y: 250 }, { x: 400, y: 300 }, 16 / 9, 400, 300);
  expect(r.y + r.h).toBeLessThanOrEqual(300);
  expect(r.w / r.h).toBeCloseTo(16 / 9, 1);
});

test('resize: fit inside a box, by percentage, never enlarging unless asked', () => {
  expect(resizedSize(4000, 3000, { mode: 'fit', maxW: 1920, maxH: 1080 })).toEqual({ w: 1440, h: 1080 });
  expect(resizedSize(800, 600, { mode: 'fit', maxW: 1920, maxH: 1080 })).toEqual({ w: 800, h: 600 });
  expect(resizedSize(800, 600, { mode: 'fit', maxW: 1920, maxH: 1080, enlarge: true })).toEqual({ w: 1440, h: 1080 });
  expect(resizedSize(800, 600, { mode: 'fit', maxW: 400, maxH: '' })).toEqual({ w: 400, h: 300 });
  expect(resizedSize(801, 601, { mode: 'percent', percent: 50 })).toEqual({ w: 401, h: 301 });
  expect(resizedSize(10, 10, { mode: 'none' })).toEqual({ w: 10, h: 10 });
  expect(() => resizedSize(10, 10, { mode: 'fit', maxW: '', maxH: '' })).toThrow(/width or a height/);
  expect(() => resizedSize(10, 10, { mode: 'percent', percent: 0 })).toThrow(/above 0/);
  expect(() => resizedSize(10000, 10000, { mode: 'percent', percent: 200 })).toThrow(/largest side/);
});

test('draw plan: crop, then turn, then resize the turned picture', () => {
  expect(rotatedSize(400, 300, 90)).toEqual({ w: 300, h: 400 });
  expect(rotatedSize(400, 300, 180)).toEqual({ w: 400, h: 300 });

  const plain = drawPlan(400, 300);
  expect(plain).toEqual({ canvas: { w: 400, h: 300 }, source: { x: 0, y: 0, w: 400, h: 300 }, angle: 0, scaleX: 1, scaleY: 1, draw: { w: 400, h: 300 } });

  // Crop 200×100, turn right (now 100×200), fit inside 50×50 → 25×50 canvas, drawn as 50×25 before turning.
  const p = drawPlan(400, 300, { crop: { x: 10, y: 10, w: 200, h: 100 }, rotate: 90, flipH: true, resize: { mode: 'fit', maxW: 50, maxH: 50 } });
  expect(p.canvas).toEqual({ w: 25, h: 50 });
  expect(p.source).toEqual({ x: 10, y: 10, w: 200, h: 100 });
  expect(p.draw).toEqual({ w: 50, h: 25 });
  expect(p).toMatchObject({ angle: 90, scaleX: -1, scaleY: 1 });
  expect(drawPlan(10, 10, { rotate: -90 }).angle).toBe(270);
});

test('draw plan: an extra scale shrinks the result', () => {
  expect(drawPlan(400, 300, { scale: 0.5 }).canvas).toEqual({ w: 200, h: 150 });
  expect(drawPlan(400, 300, { scale: 1 }).canvas).toEqual({ w: 400, h: 300 });
});

describe('fitToSize', () => {
  const { fitToSize } = require('../utilities/imageTools/utils/targetSize');
  // Fake encoder: size grows with quality and with pixel area.
  const enc = (base) => async (q, s) => ({ size: base * q * s * s });

  test('returns the highest quality that fits, without shrinking', async () => {
    const r = await fitToSize(enc(1000), 500);
    expect(r.met).toBe(true);
    expect(r.scale).toBe(1);
    expect(r.result.size).toBeLessThanOrEqual(500);
    expect(r.quality).toBeGreaterThan(0.49);
  });
  test('already small enough keeps full quality', async () => {
    const r = await fitToSize(enc(100), 500);
    expect(r).toMatchObject({ met: true, quality: 1, scale: 1 });
  });
  test('shrinks only when the lowest quality is still too big', async () => {
    const r = await fitToSize(enc(1000), 20);
    expect(r.met).toBe(true);
    expect(r.scale).toBeLessThan(1);
    expect(r.result.size).toBeLessThanOrEqual(20);
  });
  test('lossless formats can only shrink', async () => {
    const r = await fitToSize(async (q, s) => ({ size: 1000 * s * s }), 300, { lossy: false });
    expect(r.met).toBe(true);
    expect(r.quality).toBe(1);
    expect(r.scale).toBeLessThan(1);
  });
  test('reports the smallest attempt when nothing fits', async () => {
    const r = await fitToSize(enc(1000), 0.0001);
    expect(r.met).toBe(false);
    expect(r.scale).toBeLessThan(0.2);
  });
  test('rejects a missing limit', async () => {
    await expect(fitToSize(enc(1), 0)).rejects.toThrow(/above 0/);
  });
});

describe('hiding parts of a picture', () => {
  const { cleanRegion, effectStrength } = require('../utilities/imageTools/utils/redact');
  test('regions are normalised and kept inside the image', () => {
    expect(cleanRegion({ x: 110, y: 70, w: -100, h: -50 }, 400, 300)).toEqual({ x: 10, y: 20, w: 100, h: 50, mode: 'box' });
    expect(cleanRegion({ x: 350, y: 250, w: 200, h: 200, mode: 'blur' }, 400, 300)).toEqual({ x: 350, y: 250, w: 50, h: 50, mode: 'blur' });
    expect(cleanRegion({ x: 10, y: 10, w: 1, h: 40 }, 400, 300)).toBeNull();
  });
  test('blur and pixelate strength scale with the region and never go weak', () => {
    expect(effectStrength({ w: 30, h: 30 })).toEqual({ cell: 8, blur: 8 });
    expect(effectStrength({ w: 600, h: 300 })).toEqual({ cell: 50, blur: 60 });
  });
});

describe('photo presets', () => {
  const { presetPixels, mmToPx, centeredCrop, tileSheet, PHOTO_PRESETS } = require('../utilities/imageTools/utils/presets');
  test('sizes in millimetres become pixels at a resolution', () => {
    expect(mmToPx(25.4, 300)).toBe(300);
    expect(presetPixels(PHOTO_PRESETS[0], 300)).toEqual({ w: 413, h: 531 });
    expect(presetPixels(PHOTO_PRESETS[1], 300)).toEqual({ w: 600, h: 600 });
  });
  test('exact resize gives exactly the asked size', () => {
    expect(resizedSize(4000, 3000, { mode: 'exact', w: 413, h: 531 })).toEqual({ w: 413, h: 531 });
    expect(() => resizedSize(10, 10, { mode: 'exact', w: 0, h: 5 })).toThrow(/width and a height/);
  });
  test('a centred crop has the right shape and stays inside', () => {
    expect(centeredCrop(4000, 3000, 35 / 45)).toEqual({ x: 833, y: 0, w: 2333, h: 3000 });
    expect(centeredCrop(300, 600, 1)).toEqual({ x: 0, y: 150, w: 300, h: 300 });
  });
  test('copies tile onto a sheet, using whichever way round fits more', () => {
    const cells = tileSheet(413, 531, 1800, 1200);
    expect(cells.length).toBeGreaterThanOrEqual(6);
    cells.forEach((c) => {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(1800);
      expect(c.y + c.h).toBeLessThanOrEqual(1200);
    });
    expect(tileSheet(2000, 2000, 1800, 1200)).toEqual([]);
  });
});
