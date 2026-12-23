import SHA256 from 'crypto-js/sha256';
import Hex from 'crypto-js/enc-hex';
import Utf8 from 'crypto-js/enc-utf8';

const BLOCK = 64;
const xor = (hex, byte) => hex.match(/../g).map((h) => (parseInt(h, 16) ^ byte).toString(16).padStart(2, '0')).join('');
const short = (hex) => `${hex.slice(0, 32)}…`;

// Works HMAC-SHA256 out by hand, from the plain hash. The tests compare it with the library's answer.
export function hmacSteps(message, key, keyHex) {
  const typed = keyHex ? key.replace(/\s+/g, '').toLowerCase() : Hex.stringify(Utf8.parse(key));
  if (keyHex && !/^([0-9a-f]{2})*$/.test(typed)) return null;
  const long = typed.length / 2 > BLOCK;
  const block = (long ? SHA256(Hex.parse(typed)).toString() : typed).padEnd(BLOCK * 2, '0');
  const inner = SHA256(Hex.parse(xor(block, 0x36)).concat(Utf8.parse(message))).toString();
  const result = SHA256(Hex.parse(xor(block, 0x5c) + inner)).toString();
  return [
    { title: 'Make the key 64 bytes long', text: `This follows HMAC-SHA256. ${long ? 'Your key is longer than 64 bytes, so it is hashed first and then filled up with zeros.' : `Your key is ${typed.length / 2} bytes, so zeros are added to reach 64.`}`, value: short(block) },
    { title: 'Make two different keys from it', text: 'Every byte is combined (XOR) with one fixed number to make an inner key, and with another to make an outer key.', rows: [['Inner, with 36', short(xor(block, 0x36))], ['Outer, with 5c', short(xor(block, 0x5c))]] },
    { title: 'Hash the inner key and the message', text: 'The inner key goes in front of your message, and the two are hashed together.', value: inner },
    { title: 'Hash again with the outer key', text: 'The outer key goes in front of that hash, and it is hashed once more. This second pass stops anyone from adding to the message without the key.', value: result, tone: 'ok' },
    { title: 'What the receiver does', text: 'They have the same key and repeat these steps on the message they got. If the result is the same, the message was not changed and came from someone with the key.' },
  ];
}
