import { webcrypto } from 'crypto';
import { TextEncoder, TextDecoder } from 'util';

Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
Object.assign(globalThis, { TextEncoder, TextDecoder });

const aes = require('../utilities/textEncryption/utils/aes');

const FAST = { iterations: 1000 }; // Keeps tests quick; the format stores the count, so decrypt follows it.
const bytes = (s) => new TextEncoder().encode(s);
const text = (b) => new TextDecoder().decode(b);

test('new payloads are version 2 with 600,000 iterations in the header', async () => {
  const out = await aes.encryptBytes(bytes('x'), 'p');
  expect(out[0]).toBe(2);
  expect(new DataView(out.buffer).getUint32(1)).toBe(600000);
  expect(aes.ITERATIONS).toBe(600000);
  expect(out.length).toBe(1 + 4 + 16 + 12 + 1 + 16);
}, 30000);

test('text made by the old version 1 format still decrypts', async () => {
  // Made with the 310,000-iteration v1 code before this change.
  const v1 = 'AaTeCjkRijRt5MaBuW4+ZRHfHIbuo+zCovcLnSRGF97vB5ZKtaxhqo7Qsaw9JYV5XKukYHNeY2iujp5qjtF2gVJOBkMPgA==';
  expect(await aes.decryptText(v1, 'old passphrase')).toBe('Made by v1 ☕ مرحبا');
  await expect(aes.decryptText(v1, 'wrong')).rejects.toThrow(/Wrong passphrase, or the text was changed/);
}, 30000);

test('bytes round-trip, and any changed byte, including the header, is detected', async () => {
  const plain = bytes('Secret ☕ مرحبا');
  const out = await aes.encryptBytes(plain, 'correct horse', FAST);
  expect(text(await aes.decryptBytes(out, 'correct horse'))).toBe('Secret ☕ مرحبا');
  for (const i of [0 + 5, 21, 33, out.length - 1]) {
    const bad = out.slice();
    bad[i] ^= 1;
    // eslint-disable-next-line no-await-in-loop
    await expect(aes.decryptBytes(bad, 'correct horse')).rejects.toThrow(/Wrong passphrase/);
  }
  // The iteration count is authenticated too: lowering it gives a different key and fails.
  const lowered = out.slice();
  new DataView(lowered.buffer).setUint32(1, 999);
  await expect(aes.decryptBytes(lowered, 'correct horse')).rejects.toThrow(/Wrong passphrase/);
});

test('payloads that are not ours, or ask for absurd iteration counts, are refused before any work', async () => {
  await expect(aes.decryptBytes(bytes('hello world, not encrypted at all'), 'p')).rejects.toThrow(/does not look like/);
  const huge = new Uint8Array(1 + 4 + 16 + 12 + 16);
  huge[0] = 2;
  new DataView(huge.buffer).setUint32(1, 4000000000);
  await expect(aes.decryptBytes(huge, 'p')).rejects.toThrow(/does not look like/);
  await expect(aes.encryptBytes(bytes('x'), '')).rejects.toThrow(/passphrase/);
});

test('files keep their original name and contents', async () => {
  const content = new Uint8Array(70000).map((_, i) => i % 251);
  const out = await aes.encryptFile(content, 'Passport scan.pdf', 'p', FAST);
  expect(aes.isEncryptedFile(out)).toBe(true);
  expect(aes.isEncryptedFile(content)).toBe(false);
  expect(text(out.subarray(0, 5))).toBe('DXENC');
  const back = await aes.decryptFile(out, 'p');
  expect(back.name).toBe('Passport scan.pdf');
  expect(Array.from(back.bytes)).toEqual(Array.from(content));
  await expect(aes.decryptFile(out, 'nope')).rejects.toThrow(/Wrong passphrase, or the file was changed/);
  await expect(aes.decryptFile(content, 'p')).rejects.toThrow(/not a \.dxenc file/);
  expect((await aes.decryptFile(await aes.encryptFile(new Uint8Array(0), 'empty.txt', 'p', FAST), 'p')).bytes).toHaveLength(0);
});

test('file names for saving', () => {
  expect(aes.encryptedName('a.pdf')).toBe('a.pdf.dxenc');
  expect(aes.decryptedFallbackName('a.pdf.dxenc')).toBe('a.pdf');
  expect(aes.decryptedFallbackName('a.PDF.DXENC')).toBe('a.PDF');
  expect(aes.decryptedFallbackName('mystery')).toBe('mystery.decrypted');
});

test('text encryption still produces Base64 and rejects bad input', async () => {
  const c = await aes.encryptText('hi', 'p', FAST);
  expect(c).toMatch(/^[A-Za-z0-9+/]+=*$/);
  expect(await aes.decryptText(c, 'p')).toBe('hi');
  await expect(aes.decryptText('not base64!!', 'p')).rejects.toThrow(/not valid Base64/);
});

test('File Encryption screen: drop a file, confirm the passphrase, save, and it decrypts back', async () => {
  const React = require('react');
  const { createRoot } = require('react-dom/client');
  const { act } = require('react');
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  if (!Blob.prototype.arrayBuffer) {
    Blob.prototype.arrayBuffer = function arrayBuffer() {
      return new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsArrayBuffer(this); });
    };
  }
  const saved = [];
  window.electron = { saveFile: async (name, data) => { saved.push({ name, data }); return { path: `/tmp/${name}` }; } };
  const { FileEncryption } = require('../utilities/fileEncryption/FileEncryption');
  const el = document.createElement('div');
  document.body.appendChild(el);
  act(() => createRoot(el).render(React.createElement(FileEncryption)));

  const type = (input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const fileInput = el.querySelector('input[type=file]');
  Object.defineProperty(fileInput, 'files', { value: [new File(['top secret'], 'notes.txt', { type: 'text/plain' })], configurable: true });
  // Reading the file and deriving keys finish after act returns, so poll for each step.
  const until = async (check) => {
    for (let i = 0; i < 200 && !check(); i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    }
    expect(check()).toBe(true);
  };
  await act(async () => { fileInput.dispatchEvent(new Event('change', { bubbles: true })); });
  await until(() => el.textContent.includes('🔒 Encrypt'));

  const [pass, again] = el.querySelectorAll('input[autocomplete=new-password]');
  act(() => { type(pass, 'pw'); type(again, 'px'); });
  expect(el.textContent).toContain('do not match');
  expect(el.querySelector('button[type=submit]').disabled).toBe(true);
  act(() => type(again, 'pw'));
  await act(async () => { el.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await until(() => el.textContent.includes('Encrypted notes.txt'));

  expect(saved).toHaveLength(1);
  expect(saved[0].name).toBe('notes.txt.dxenc');
  expect(el.textContent).toContain('Encrypted notes.txt as notes.txt.dxenc');
  const back = await aes.decryptFile(saved[0].data, 'pw');
  expect(back.name).toBe('notes.txt');
  expect(text(back.bytes)).toBe('top secret');
  delete window.electron;
}, 30000);
