export const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

export function parseBig(str, base) {
  let s = str.trim().toLowerCase().replace(/[\s_]/g, '');
  if (!s) throw new Error('Enter a number');
  let neg = false;
  if (s.startsWith('-')) {
    neg = true;
    s = s.slice(1);
  }
  if (base === 16) s = s.replace(/^0x/, '');
  if (base === 2) s = s.replace(/^0b/, '');
  if (base === 8) s = s.replace(/^0o/, '');
  if (!s) throw new Error('Enter a number');
  let v = 0n;
  const b = BigInt(base);
  for (const ch of s) {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= base) throw new Error(`"${ch}" is not a valid base-${base} digit`);
    v = v * b + BigInt(d);
  }
  return neg ? -v : v;
}
