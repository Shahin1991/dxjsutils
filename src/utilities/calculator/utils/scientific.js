// Scientific functions for the Calculator. Each takes a number (and the angle mode for trig)
// and returns a number; NaN / ±Infinity mean "Error" to the caller.

const TINY = 1e-12;
const clean = (r) => (Math.abs(r) < TINY ? 0 : r);
const toRad = (x, deg) => (deg ? (x * Math.PI) / 180 : x);
const fromRad = (x, deg) => (deg ? (x * 180) / Math.PI : x);

export function factorial(n) {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

export const UNARY = {
  sin: (x, deg) => clean(Math.sin(toRad(x, deg))),
  cos: (x, deg) => clean(Math.cos(toRad(x, deg))),
  tan: (x, deg) => {
    const a = toRad(x, deg);
    return Math.abs(Math.cos(a)) < TINY ? NaN : clean(Math.tan(a));
  },
  asin: (x, deg) => fromRad(Math.asin(x), deg),
  acos: (x, deg) => fromRad(Math.acos(x), deg),
  atan: (x, deg) => fromRad(Math.atan(x), deg),
  ln: (x) => (x > 0 ? Math.log(x) : NaN),
  log: (x) => (x > 0 ? clean(Math.log10(x)) : NaN),
  exp: (x) => Math.exp(x),
  pow10: (x) => Math.pow(10, x),
  sq: (x) => x * x,
  sqrt: (x) => (x >= 0 ? Math.sqrt(x) : NaN),
  cbrt: (x) => Math.cbrt(x),
  inv: (x) => (x === 0 ? NaN : 1 / x),
  abs: (x) => Math.abs(x),
  fact: (x) => factorial(x),
};

export const CONSTANTS = { pi: Math.PI, e: Math.E };

// Format like the standard keys: 12 significant digits, "Error" for anything non-finite.
export function fmt(r) {
  return Number.isFinite(r) ? String(parseFloat(r.toPrecision(12))) : 'Error';
}
