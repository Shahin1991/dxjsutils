import { IBAN_LENGTHS, brand, luhn, validateIban } from './validate';

export function cardSteps(raw) {
  const num = raw.replace(/[\s-]/g, '');
  if (!/^\d{2,30}$/.test(num)) return null;
  const digits = [...num].map((d, i) => {
    const doubled = (num.length - i) % 2 === 0;
    const twice = Number(d) * 2;
    return { d, doubled, twice, part: doubled ? (twice > 9 ? twice - 9 : twice) : Number(d) };
  });
  const sum = digits.reduce((s, x) => s + x.part, 0);
  const ok = luhn(num);
  return [
    { title: 'Keep only the digits', text: `Spaces and dashes are for people. Without them there are ${num.length} digits. The first few tell which network it belongs to: ${brand(num)}.`, value: num },
    {
      title: 'Double every second digit, from the right',
      text: 'The last digit is a check digit, so it stays as it is. The one before it is doubled, the next stays, and so on. If doubling gives more than 9, take away 9.',
      rows: digits.map((x) => [x.d, x.doubled ? (x.twice > 9 ? `× 2 = ${x.twice}, − 9 = ${x.part}` : `× 2 = ${x.part}`) : `stays ${x.part}`]),
    },
    { title: 'Add them all up', text: 'Add the numbers from the last step.', value: `${digits.map((x) => x.part).join(' + ')} = ${sum}` },
    {
      title: 'Does it end in 0?',
      text: ok
        ? `${sum} divides exactly by 10, so the number is well formed. This catches typing mistakes. It does not show that the card exists or has money on it.`
        : `${sum} ends in ${sum % 10}, not 0, so at least one digit is wrong. A real card number always ends in 0 here.`,
      value: `${sum} ÷ 10 leaves ${sum % 10}`,
      tone: ok ? 'ok' : 'err',
    },
  ];
}

export function ibanSteps(raw) {
  const iban = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) return null;
  const country = iban.slice(0, 2);
  const expected = IBAN_LENGTHS[country];
  const moved = iban.slice(4) + iban.slice(0, 4);
  const digits = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  const letters = [...new Set(moved.match(/[A-Z]/g))];
  let rem = 0;
  const rows = [];
  for (let i = 0; i < digits.length; i += 7) {
    const n = `${i ? rem : ''}${digits.slice(i, i + 7)}`;
    rem = Number(n) % 97;
    rows.push([`${n} ÷ 97`, `leaves ${rem}`]);
  }
  const { valid } = validateIban(raw);
  return [
    { title: 'Read the front', text: `${country} is the country, and ${iban.slice(2, 4)} are the check digits. ${expected ? `An IBAN from ${country} has ${expected} characters; yours has ${iban.length}.` : `${country} is not a country code that uses IBANs.`}`, value: iban, tone: iban.length === expected ? undefined : 'err' },
    { title: 'Move the first four to the end', text: 'The country and check digits go to the back, so the account details come first.', value: moved },
    { title: 'Swap letters for numbers', text: 'A becomes 10, B becomes 11, up to Z, which becomes 35. Now it is one very long number.', value: digits, rows: letters.map((c) => [c, String(c.charCodeAt(0) - 55)]) },
    { title: 'Divide by 97, a piece at a time', text: 'The number is too long to divide at once. Take a few digits, keep what is left over, put it in front of the next few, and carry on.', rows },
    {
      title: 'Is 1 left over?',
      text: rem !== 1 ? 'A correct IBAN always leaves 1, so something was mistyped.' : valid ? 'The check digits were chosen so that a correct IBAN always leaves 1. Yours does. This does not show that the account exists.' : 'It leaves 1, but the length or country is wrong, so it is still not valid.',
      value: `Left over: ${rem}`,
      tone: valid ? 'ok' : 'err',
    },
  ];
}
