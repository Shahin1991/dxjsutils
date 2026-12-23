import { decode, encode } from './base64';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const bin = (n, width) => n.toString(2).padStart(width, '0');
const visible = (c) => (c === ' ' ? 'space' : c === '\n' ? 'new line' : c);
const cut = (s, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);

export function base64Steps(mode, input) {
  if (!input.trim()) return null;
  return mode === 'encode' ? encodeSteps(input) : decodeSteps(input);
}

function encodeSteps(text) {
  const out = encode(text);
  const bytes = new TextEncoder().encode(text);
  const group = [...bytes.slice(0, 3)];
  const bits = group.map((b) => bin(b, 8)).join('');
  const sixes = bits.match(/.{1,6}/g);
  const left = bytes.length % 3;
  return [
    {
      title: 'Turn the text into numbers',
      text: `A computer stores text as bytes, numbers from 0 to 255. Your text becomes ${bytes.length} byte${bytes.length === 1 ? '' : 's'}. Plain English letters take one byte each; other letters and emoji take two to four.`,
      rows: [...text].slice(0, 6).map((c) => [visible(c), [...new TextEncoder().encode(c)].join(' ')]),
    },
    {
      title: 'Take three bytes at a time, as bits',
      text: `Each byte is eight bits. Three bytes make 24 bits, and that is the group Base64 works on. ${group.length === 3 ? 'Here are your first three.' : `You have only ${group.length} here.`}`,
      rows: group.map((b) => [String(b), bin(b, 8)]),
    },
    {
      title: 'Cut the same bits into sixes',
      text: 'The bits do not change, only where they are cut: 24 bits split evenly into four groups of six. Six bits can only be 0 to 63. If a group is short, it is filled with zeros.',
      value: sixes.map((s) => s.padEnd(6, '0')).join(' '),
    },
    {
      title: 'Look up a letter for each six',
      text: 'There are 64 safe characters: A–Z, a–z, 0–9, + and /. The number says which one to use. That is where the name Base64 comes from.',
      rows: sixes.map((s) => {
        const p = s.padEnd(6, '0');
        return [p, String(parseInt(p, 2)), ALPHABET[parseInt(p, 2)]];
      }),
    },
    {
      title: 'Fill the gap at the end',
      text: left === 0
        ? `Your ${bytes.length} bytes divide exactly by three, so nothing is left over and no = sign is needed.`
        : `Your ${bytes.length} bytes leave ${left} over after dividing by three, so the last group is short. ${left === 1 ? 'Two = signs mark' : 'One = sign marks'} the missing place${left === 1 ? 's' : ''}.`,
      value: out.slice(-4),
    },
    { title: 'Put it together', text: 'Repeating this for every group gives the result. Anyone can reverse it: Base64 is a way of writing data, not a way of hiding it.', value: cut(out), tone: 'ok' },
  ];
}

function decodeSteps(input) {
  const text = decode(input);
  const clean = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const chars = [...clean.slice(0, 4)].filter((c) => c !== '=');
  const pads = (clean.match(/=+$/) || [''])[0].length;
  const bits = chars.map((c) => bin(ALPHABET.indexOf(c), 6)).join('');
  const bytes = bits.match(/.{8}/g) || [];
  return [
    { title: 'Look at the characters', text: `Every character stands for a number from 0 to 63. ${pads ? `The ${pads} = at the end only fill${pads === 1 ? 's' : ''} space.` : 'There is no = at the end, so nothing was filled in.'}`, value: cut(clean) },
    { title: 'Turn each one back into six bits', text: 'Here are the first characters of yours, with their numbers and bits.', rows: chars.map((c) => [c, String(ALPHABET.indexOf(c)), bin(ALPHABET.indexOf(c), 6)]) },
    { title: 'Cut the bits into eights', text: 'Four sixes make 24 bits, which is three bytes of eight bits.', rows: bytes.map((b) => [b, String(parseInt(b, 2))]) },
    { title: 'Read the bytes as text', text: 'Doing this for every group gives all the bytes, and those bytes are read as text.', value: cut(text), tone: 'ok' },
  ];
}
