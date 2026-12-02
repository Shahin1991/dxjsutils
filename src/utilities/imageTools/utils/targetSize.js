// "Make it fit under N KB": find the best quality (and, only if needed, the smallest shrink)
// whose encoded size is within a limit. Pure: the caller supplies the encoder.
//
//   encode(quality, scale) → Promise<{ size: number, ... }>   (any extra fields are passed back)
//
// Lossy formats: binary-search quality at full size first, because losing a little quality
// hurts less than losing pixels. If even the lowest quality is too big, shrink by `step` and
// search again. Lossless formats (PNG) can only shrink.
// Returns { result, quality, scale, met }; when nothing fits, result is the smallest attempt.
export async function fitToSize(encode, target, { lossy = true, minQuality = 0.1, maxQuality = 1, rounds = 7, step = 0.85, minScale = 0.1 } = {}) {
  if (!(target > 0)) throw new Error('Enter a size limit above 0');
  let smallest = null;
  const note = (result, quality, scale) => {
    if (!smallest || result.size < smallest.result.size) smallest = { result, quality, scale, met: false };
    return result.size <= target;
  };

  for (let scale = 1; scale >= minScale - 1e-9; scale *= step) {
    const s = Math.round(scale * 1000) / 1000;
    if (!lossy) {
      const r = await encode(1, s);
      if (note(r, 1, s)) return { result: r, quality: 1, scale: s, met: true };
      continue;
    }
    const top = await encode(maxQuality, s);
    if (note(top, maxQuality, s)) return { result: top, quality: maxQuality, scale: s, met: true };
    const bottom = await encode(minQuality, s);
    if (!note(bottom, minQuality, s)) continue;
    // bottom fits, top doesn't: find the highest quality that still fits.
    let lo = minQuality;
    let hi = maxQuality;
    let best = { result: bottom, quality: minQuality };
    for (let i = 0; i < rounds; i += 1) {
      const q = (lo + hi) / 2;
      const r = await encode(q, s);
      if (r.size <= target) { best = { result: r, quality: q }; lo = q; } else hi = q;
    }
    return { ...best, scale: s, met: true };
  }
  return smallest;
}
