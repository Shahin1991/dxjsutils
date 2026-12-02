// Document-scan maths on plain pixel buffers ({ data: RGBA, width, height }), so it is testable
// without a canvas: straighten a photographed page (perspective), then clean it up.

// Solve A·x = b for a small dense system (Gaussian elimination with pivoting).
function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c += 1) {
    let p = c;
    for (let r = c + 1; r < n; r += 1) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) throw new Error('The four corners must form a proper four-sided shape');
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r += 1) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k += 1) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r -= 1) {
    let sum = M[r][n];
    for (let k = r + 1; k < n; k += 1) sum -= M[r][k] * x[k];
    x[r] = sum / M[r][r];
  }
  return x;
}

// Homography mapping the rectangle (0,0)-(W,0)-(W,H)-(0,H) onto quad [tl, tr, br, bl].
export function rectToQuad(quad, W, H) {
  const dst = [[0, 0], [W, 0], [W, H], [0, H]];
  const A = [];
  const b = [];
  dst.forEach(([u, v], i) => {
    const [x, y] = quad[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  });
  const h = solve(A, b);
  return [...h, 1];
}

const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

// Size of the straightened page: the longer of each pair of opposite edges, capped on the long side.
export function outputSize(quad, maxSide = 2480) {
  let w = Math.max(dist(quad[0], quad[1]), dist(quad[3], quad[2]));
  let h = Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
  const big = Math.max(w, h);
  if (big > maxSide) { w *= maxSide / big; h *= maxSide / big; }
  return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
}

// Is the quad a simple convex four-sided shape (so the warp makes sense)?
export function isConvexQuad(q) {
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const c = q[(i + 2) % 4];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-9) return false;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

// Straighten: output pixel (u, v) is read from the matching spot inside the quad (bilinear).
export function warp(src, quad, W, H) {
  if (!isConvexQuad(quad)) throw new Error('The four corners must form a proper four-sided shape');
  const h = rectToQuad(quad, W, H);
  const out = new Uint8ClampedArray(W * H * 4);
  const { data, width, height } = src;
  for (let v = 0; v < H; v += 1) {
    for (let u = 0; u < W; u += 1) {
      const px = u + 0.5;
      const py = v + 0.5;
      const d = h[6] * px + h[7] * py + 1;
      const x = (h[0] * px + h[1] * py + h[2]) / d - 0.5;
      const y = (h[3] * px + h[4] * py + h[5]) / d - 0.5;
      const x0 = Math.min(width - 1, Math.max(0, Math.floor(x)));
      const y0 = Math.min(height - 1, Math.max(0, Math.floor(y)));
      const x1 = Math.min(width - 1, x0 + 1);
      const y1 = Math.min(height - 1, y0 + 1);
      const fx = Math.min(1, Math.max(0, x - x0));
      const fy = Math.min(1, Math.max(0, y - y0));
      const o = (v * W + u) * 4;
      for (let c = 0; c < 4; c += 1) {
        const top = data[(y0 * width + x0) * 4 + c] * (1 - fx) + data[(y0 * width + x1) * 4 + c] * fx;
        const bot = data[(y1 * width + x0) * 4 + c] * (1 - fx) + data[(y1 * width + x1) * 4 + c] * fx;
        out[o + c] = top * (1 - fy) + bot * fy;
      }
    }
  }
  return { data: out, width: W, height: H };
}

const luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

export const ENHANCE_MODES = {
  original: 'Original',
  color: 'Brighten (colour)',
  gray: 'Greyscale',
  bw: 'Black & white (text)',
};

// Percentile of the brightness histogram (0–255).
function percentile(d, p) {
  const hist = new Array(256).fill(0);
  const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) hist[Math.round(luma(d, i))] += 1;
  let acc = 0;
  for (let v = 0; v < 256; v += 1) { acc += hist[v]; if (acc >= n * p) return v; }
  return 255;
}

// Clean up a scan in place and return it.
//  color: stretch brightness so the paper becomes white and the darkest ink stays dark.
//  gray:  the same, in greyscale.
//  bw:    adaptive threshold: a pixel is ink if it is clearly darker than its surroundings, so
//         shadows and uneven light do not turn the page grey.
export function enhance(img, mode) {
  const { data, width, height } = img;
  if (mode === 'original') return img;
  if (mode === 'bw') {
    const gray = new Float32Array(width * height);
    for (let i = 0; i < gray.length; i += 1) gray[i] = luma(data, i * 4);
    // Integral image for fast window means.
    const W1 = width + 1;
    const sum = new Float64Array(W1 * (height + 1));
    for (let y = 0; y < height; y += 1) {
      let row = 0;
      for (let x = 0; x < width; x += 1) {
        row += gray[y * width + x];
        sum[(y + 1) * W1 + x + 1] = sum[y * W1 + x + 1] + row;
      }
    }
    const r = Math.max(7, Math.round(Math.min(width, height) / 24));
    for (let y = 0; y < height; y += 1) {
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(height, y + r + 1);
      for (let x = 0; x < width; x += 1) {
        const x0 = Math.max(0, x - r);
        const x1 = Math.min(width, x + r + 1);
        const area = (x1 - x0) * (y1 - y0);
        const mean = (sum[y1 * W1 + x1] - sum[y0 * W1 + x1] - sum[y1 * W1 + x0] + sum[y0 * W1 + x0]) / area;
        const v = gray[y * width + x] < mean * 0.88 ? 0 : 255;
        const o = (y * width + x) * 4;
        data[o] = v; data[o + 1] = v; data[o + 2] = v; data[o + 3] = 255;
      }
    }
    return img;
  }
  // The paper is the bright majority: a high percentile is "white". Black is the darkest ink,
  // but never above half of white, so a page that is nearly all paper still maps to white.
  const hi = Math.max(32, percentile(data, 0.85));
  const lo = Math.min(percentile(data, 0.01), Math.round(hi * 0.5));
  const k = 255 / (hi - lo);
  for (let i = 0; i < data.length; i += 4) {
    if (mode === 'gray') {
      const v = Math.min(255, Math.max(0, (luma(data, i) - lo) * k));
      data[i] = v; data[i + 1] = v; data[i + 2] = v;
    } else {
      for (let c = 0; c < 3; c += 1) data[i + c] = Math.min(255, Math.max(0, (data[i + c] - lo) * k));
    }
    data[i + 3] = 255;
  }
  return img;
}

// Corners as fractions of the picture, inset a little from the edges, in the order tl, tr, br, bl.
export const defaultQuad = (inset = 0.06) => [[inset, inset], [1 - inset, inset], [1 - inset, 1 - inset], [inset, 1 - inset]];

// Page sizes in PDF points; 'fit' uses the scan's own shape.
export const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] };

// Where a scan of w×h pixels goes on a page: as large as fits, centred, page turned to match the scan.
export function placeOnPage(w, h, size) {
  if (size === 'fit') return { pageW: w * 0.75, pageH: h * 0.75, x: 0, y: 0, width: w * 0.75, height: h * 0.75 };
  let [pw, ph] = PAGE_SIZES[size];
  if (w > h) [pw, ph] = [ph, pw];
  const s = Math.min(pw / w, ph / h);
  return { pageW: pw, pageH: ph, x: (pw - w * s) / 2, y: (ph - h * s) / 2, width: w * s, height: h * s };
}
