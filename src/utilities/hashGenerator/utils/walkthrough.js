import SHA256 from 'crypto-js/sha256';

const bits = (hex) => [...hex].map((c) => parseInt(c, 16).toString(2).padStart(4, '0')).join('');

export function hashSteps(input) {
  const bytes = new TextEncoder().encode(input);
  // Padding is one 1 bit (a whole byte here), then zeros, then an 8-byte length.
  const blocks = Math.ceil((bytes.length + 9) / 64);
  const zeros = blocks * 64 - bytes.length - 9;
  const hash = SHA256(input).toString();
  const changed = `${input}.`;
  const other = SHA256(changed).toString();
  const [a, b] = [bits(hash), bits(other)];
  const flipped = [...a].filter((x, i) => x !== b[i]).length;
  return [
    { title: 'Turn the text into bytes', text: `This follows SHA-256; the others work in a similar way. Your text is ${bytes.length} byte${bytes.length === 1 ? '' : 's'} long.`, value: [...bytes.slice(0, 32)].map((x) => x.toString(16).padStart(2, '0')).join(' ') + (bytes.length > 32 ? ' …' : '') || '(empty)' },
    { title: 'Fill it up to full blocks', text: 'SHA-256 works on blocks of 64 bytes. A marker is added after your text, then zeros, then the length of your text.', rows: [['Your text', `${bytes.length} bytes`], ['Marker', '1 byte'], ['Zeros', `${zeros} bytes`], ['Length', '8 bytes'], ['Total', `${blocks * 64} bytes = ${blocks} block${blocks === 1 ? '' : 's'}`]] },
    { title: 'Stir each block 64 times', text: `Eight starting numbers are mixed with the block over 64 rounds of shifting, adding and combining bits. For your text that is ${blocks * 64} rounds. Information is thrown away along the way, so it cannot be run backwards.` },
    { title: 'Write down the result', text: 'The eight numbers left at the end are the hash. It is always 64 characters, however long the text is.', value: hash, tone: 'ok' },
    { title: 'Change one thing', text: `Add a single full stop to your text and ${flipped} of the 256 bits change, about half. That is why a hash shows whether anything was altered.`, rows: [['Your text', hash], ['With a full stop', other]] },
  ];
}
