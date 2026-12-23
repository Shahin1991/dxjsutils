import { readPayload } from './aes';

const SAMPLE = 32;
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

// The public parts of an encrypted payload, small enough to keep for a large file. The passphrase, the key
// and the original content are never part of it. Returns null if the data was not made by this app.
export function describePayload(data) {
  const p = readPayload(data);
  if (!p) return null;
  const size = p.body.length - 16;
  return {
    version: p.version,
    iterations: p.iterations,
    salt: hex(p.salt),
    nonce: hex(p.iv),
    size,
    sample: hex(p.body.subarray(0, Math.min(SAMPLE, size))) + (size > SAMPLE ? '…' : ''),
    seal: hex(p.body.subarray(size)),
    total: data.length,
  };
}

const layout = (d, isFile) => [
  ...(isFile ? [['Marker', '5 bytes', 'The letters DXENC, so the app knows its own files']] : []),
  ['Version', '1 byte', String(d.version)],
  ...(d.version >= 2 ? [['Rounds', '4 bytes', d.iterations.toLocaleString('en-US')]] : []),
  ['Salt', '16 bytes', d.salt],
  ['Nonce', '12 bytes', d.nonce],
  ['Scrambled content', count(d.size, 'byte'), d.sample || '(empty)'],
  ['Seal', '16 bytes', d.seal],
];

const rounds = (d) => d.iterations.toLocaleString('en-US');

export function encryptSteps(d, isFile = false) {
  if (!d) return null;
  const thing = isFile ? 'file' : 'text';
  return [
    { title: 'Pick a random salt', text: 'The salt is 16 random bytes, new every time. Because of it, the same passphrase gives a different key each time, so nobody can prepare guesses in advance. It is not a secret.', value: d.salt },
    { title: 'Stretch the passphrase into a key', text: `Your passphrase and the salt go through a hash ${rounds(d)} times (PBKDF2 with SHA-256). You wait a moment once. Someone guessing passphrases has to do all of it again for every single guess.`, value: `passphrase + salt → ${rounds(d)} rounds → 256-bit key` },
    { title: 'Keep the key out of sight', text: 'The key is not shown here because this page cannot see it either. Your browser made it and was told never to hand it back. It is not saved anywhere.' },
    {
      title: `Scramble the ${thing}`,
      text: `A second random number, the nonce, starts AES off. AES then produces a stream of random-looking bytes, and each byte of your ${thing} is combined with one of them. The size does not change, so the length is not hidden.${isFile ? ' The file’s name is put in front first, so the name is scrambled too.' : ''}`,
      rows: [['Nonce', d.nonce], ['Scrambled', d.sample || '(empty)'], ['Size', count(d.size, 'byte')]],
    },
    { title: 'Put a seal on it', text: 'AES-GCM also works out a 16-byte seal from the scrambled content, the settings and the key. If anything is altered later, the seal no longer fits.', value: d.seal },
    {
      title: 'Pack it together',
      text: `Everything needed to unlock it, except the passphrase, travels with the result. ${isFile ? 'This is what is inside the saved file.' : 'It is then written as Base64 so that it survives being pasted into a message.'} Its strength rests on your passphrase, so make it long.`,
      rows: layout(d, isFile),
    },
  ];
}

// outcome: undefined (not tried yet), 'ok' or 'failed'.
export function decryptSteps(d, outcome, isFile = false) {
  if (!d) return null;
  const thing = isFile ? 'file' : 'text';
  const unpack = {
    title: 'Unpack it',
    text: `Each part has a fixed place, so it can be taken apart without the passphrase. None of these parts gives away the ${thing}.`,
    rows: layout(d, isFile),
  };
  const key = {
    title: 'Make the same key again',
    text: `Your passphrase and the salt go through the same ${rounds(d)} rounds. The right passphrase gives exactly the key that locked it. Any other gives a completely different key.`,
    value: `passphrase + salt → ${rounds(d)} rounds → 256-bit key`,
  };
  const seal = {
    title: 'Check the seal first',
    text: {
      ok: `The seal fits. That means the passphrase is right and the ${thing} has not been altered.`,
      failed: `The seal does not fit, so nothing is shown. Either the passphrase is wrong or the ${thing} was altered. The two look the same from here, and that is deliberate: it gives a guesser no hints.`,
    }[outcome] || `The seal is worked out again with your key and compared with this one. Enter the passphrase and press Decrypt${isFile ? ' and save' : ''} to see whether it fits.`,
    value: d.seal,
    tone: { ok: 'ok', failed: 'err' }[outcome],
  };
  if (outcome === 'failed') return [unpack, key, seal];
  return [
    unpack,
    key,
    seal,
    { title: 'Unscramble it', text: `The key and the nonce produce the same stream of bytes as before. Combining it with the scrambled content a second time cancels it out and leaves the ${thing}.${isFile ? ' The original file name comes out with it.' : ''}`, value: `${count(d.size, 'byte')} in, ${count(d.size, 'byte')} out` },
  ];
}
