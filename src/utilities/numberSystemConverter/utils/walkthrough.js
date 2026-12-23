import { DIGITS, parseBig } from './number';

const MAX_ROWS = 70;

export function numberSteps(value, base) {
  const n = parseBig(value, base);
  const size = n < 0n ? -n : n;
  const own = size.toString(base).toUpperCase();
  if (own.length > MAX_ROWS) return null;
  const target = base === 2 ? 16 : 2;
  const divisions = [];
  let left = size;
  do {
    const digit = Number(left % BigInt(target));
    divisions.push([`${left} ÷ ${target}`, `= ${left / BigInt(target)}`, `leaves ${digit}${digit > 9 ? `, written ${DIGITS[digit].toUpperCase()}` : ''}`]);
    left /= BigInt(target);
  } while (left > 0n);
  const name = target === 2 ? 'binary' : 'hexadecimal';
  const sign = n < 0n ? '-' : '';
  return [
    {
      title: 'What each place is worth',
      text: `In base ${base}, each place is worth ${base} times the one to its right, starting at 1.${n < 0n ? ' The minus sign is put aside until the end.' : ''}`,
      rows: [...own].map((d, i) => {
        const place = BigInt(base) ** BigInt(own.length - 1 - i);
        const v = DIGITS.indexOf(d.toLowerCase());
        return [d, `${v} × ${place}`, `= ${BigInt(v) * place}`];
      }),
    },
    { title: 'Add the places together', text: 'The sum is the number in ordinary decimal.', value: `${sign}${size}` },
    { title: `Divide by ${target} until nothing is left`, text: `To write it in ${name}, keep dividing by ${target} and note what is left over each time.`, rows: divisions },
    { title: 'Read the leftovers from bottom to top', text: `The last thing left over is the first digit. That is your number in ${name}. The other bases work the same way with a different divisor.`, value: `${sign}${size.toString(target).toUpperCase()}`, tone: 'ok' },
  ];
}
