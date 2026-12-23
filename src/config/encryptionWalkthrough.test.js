import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { webcrypto } from 'crypto';
import { TextDecoder, TextEncoder } from 'util';

Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
Object.assign(globalThis, { TextEncoder, TextDecoder });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Loaded after the lines above, because aes.js needs TextEncoder as soon as it loads.
const { TextEncryption } = require('../utilities/textEncryption/TextEncryption');
const { FileEncryption } = require('../utilities/fileEncryption/FileEncryption');
const { encryptBytes, encryptFile } = require('../utilities/textEncryption/utils/aes');
const { decryptSteps, describePayload, encryptSteps } = require('../utilities/textEncryption/utils/walkthrough');

const PASS = 'violet-harbour-93';
const SECRET = 'meet at the north gate';
const V1 = 'AaTeCjkRijRt5MaBuW4+ZRHfHIbuo+zCovcLnSRGF97vB5ZKtaxhqo7Qsaw9JYV5XKukYHNeY2iujp5qjtF2gVJOBkMPgA=='; // from encryption.test.js
const hex = (b) => Buffer.from(b).toString('hex');

const mount = (Tool) => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  act(() => createRoot(el).render(React.createElement(Tool)));
  return el;
};
const type = (node, value) => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), 'value').set.call(node, value);
  node.dispatchEvent(new Event('input', { bubbles: true }));
});
const button = (el, text) => [...el.querySelectorAll('button')].filter((b) => b.textContent.includes(text)).pop();
const until = async (check) => {
  for (let i = 0; i < 200 && !check(); i += 1) await act(() => new Promise((r) => setTimeout(r, 50))); // eslint-disable-line no-await-in-loop
  expect(check()).toBeTruthy();
};
const showAll = (el) => {
  act(() => el.querySelector('.walk-open').click());
  if (button(el, 'Show all')) act(() => button(el, 'Show all').click());
  return el.querySelector('.walk-panel');
};

test('the steps show the real salt, nonce, seal and sizes from the payload', async () => {
  const out = await encryptBytes(new TextEncoder().encode(SECRET), PASS, { iterations: 1000 });
  const d = describePayload(out);
  expect([d.salt, d.nonce, d.seal]).toEqual([hex(out.slice(5, 21)), hex(out.slice(21, 33)), hex(out.slice(-16))]);
  expect([d.iterations, d.size, d.total]).toEqual([1000, SECRET.length, out.length]);
  const sizes = encryptSteps(d)[5].rows.map((r) => parseInt(r[1], 10));
  expect(sizes.reduce((a, b) => a + b, 0)).toBe(out.length); // the layout accounts for every byte
});

test('the file layout accounts for every byte too', async () => {
  const out = await encryptFile(new Uint8Array(10), 'a.txt', PASS, { iterations: 1000 });
  const sizes = encryptSteps(describePayload(out.subarray(5)), true)[5].rows.map((r) => parseInt(r[1], 10));
  expect(sizes.reduce((a, b) => a + b, 0)).toBe(out.length);
});

test('an old version 1 payload does not claim to store its rounds', () => {
  const d = describePayload(Uint8Array.from(Buffer.from(V1, 'base64')));
  expect(d.iterations).toBe(310000);
  expect(decryptSteps(d)[0].rows.map((r) => r[0])).not.toContain('Rounds');
});

test('data from elsewhere has no steps', () => {
  expect(describePayload(new TextEncoder().encode('not encrypted by this app, just text here'))).toBeNull();
  expect(encryptSteps(null)).toBeNull();
});

test('Text Encryption: steps appear after encrypting, never show the secret, and go when the text changes', async () => {
  const el = mount(TextEncryption);
  const panel = showAll(el);
  expect(panel.textContent).toContain('Encrypt something first');
  type(el.querySelector('textarea'), SECRET);
  type(el.querySelector('input[type=password]'), PASS);
  act(() => [...el.querySelectorAll('.tl-btn')].find((b) => b.textContent === 'Encrypt').click());
  await until(() => el.querySelector('.tl-out'));
  act(() => button(panel, 'Show all').click());
  expect(panel.querySelectorAll('.walk-step')).toHaveLength(6);
  expect(panel.textContent).toContain('600,000');
  expect(panel.textContent).not.toContain(PASS);
  expect(panel.textContent).not.toContain(SECRET);
  type(el.querySelector('textarea'), `${SECRET}!`);
  expect(el.querySelector('.tl-out')).toBeNull();
  expect(panel.textContent).toContain('Encrypt something first');
}, 30000);

test('Text Encryption: decrypting explains a wrong passphrase, then a right one', async () => {
  const el = mount(TextEncryption);
  act(() => button(el, 'Decrypt').click());
  act(() => [...el.querySelectorAll('.tl-btn')].find((b) => b.textContent.includes('🔓')).click());
  type(el.querySelector('textarea'), V1);
  const panel = showAll(el);
  expect(panel.textContent).toContain('to see whether it fits');
  const run = () => act(() => [...el.querySelectorAll('.tl-btn')].find((b) => b.textContent === 'Decrypt').click());
  type(el.querySelector('input[type=password]'), 'wrong');
  run();
  await until(() => panel.textContent.includes('The seal does not fit'));
  expect(panel.textContent).not.toContain('Unscramble it');
  type(el.querySelector('input[type=password]'), 'old passphrase');
  run();
  await until(() => panel.textContent.includes('The seal fits'));
  expect(panel.textContent).not.toContain('Made by v1');
}, 30000);

test('File Encryption: a locked file is explained before any passphrase is typed', async () => {
  const locked = await encryptFile(new TextEncoder().encode(SECRET), 'plan.txt', PASS, { iterations: 1000 });
  const file = new File([locked], 'plan.txt.dxenc');
  file.arrayBuffer = async () => locked.buffer.slice(locked.byteOffset, locked.byteOffset + locked.byteLength); // jsdom has none
  const el = mount(FileEncryption);
  const drop = new Event('drop', { bubbles: true });
  drop.dataTransfer = { files: [file] };
  await act(async () => { el.querySelector('.file-drop').dispatchEvent(drop); });
  await until(() => el.querySelector('form'));
  const panel = showAll(el);
  expect(panel.textContent).toContain('DXENC');
  expect(panel.textContent).toContain(hex(locked.slice(10, 26)));
  expect(panel.textContent).not.toContain('plan.txt'); // the name is encrypted, so it is not known yet
});
