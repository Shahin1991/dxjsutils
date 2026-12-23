// AES-256-GCM with a key derived from the passphrase by PBKDF2-SHA256, using the Web Crypto API only.
//
// Payload formats (text is the Base64 of a payload):
//   v1 (read only): [1 | salt 16 | iv 12 | ciphertext+tag], 310,000 PBKDF2 iterations.
//   v2:             [2 | iterations uint32 big-endian | salt 16 | iv 12 | ciphertext+tag].
//                   The 33-byte header is authenticated as GCM additional data, so changing it
//                   makes decryption fail. New payloads use 600,000 iterations, OWASP's current
//                   PBKDF2-HMAC-SHA256 figure (Password Storage Cheat Sheet).
// Encrypted files are "DXENC" + a payload whose plaintext is [name length uint16 | name UTF-8 | file bytes],
// so decrypting restores the original file name.

export const ITERATIONS = 600000;
const V1_ITERATIONS = 310000;
// Decrypting a payload makes PBKDF2 run its stated iteration count; refuse absurd values that
// would freeze the app.
const MAX_ITERATIONS = 10000000;
const V1_HEADER = 1 + 16 + 12;
const V2_HEADER = 1 + 4 + 16 + 12;
const TAG = 16;
export const FILE_MAGIC = [0x44, 0x58, 0x45, 0x4e, 0x43]; // "DXENC"
export const FILE_EXTENSION = '.dxenc';
// The file, its plaintext copy and its ciphertext are all held in memory at once.
export const MAX_FILE_BYTES = 512 * 1024 ** 2;

const enc = new TextEncoder();

async function deriveKey(passphrase, salt, iterations, usage) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

function needPassphrase(passphrase) {
  if (!passphrase) throw new Error('Enter a passphrase');
}

// iterations is only for tests; real callers use the default.
export async function encryptBytes(plain, passphrase, { iterations = ITERATIONS } = {}) {
  needPassphrase(passphrase);
  const header = new Uint8Array(V2_HEADER);
  header[0] = 2;
  new DataView(header.buffer).setUint32(1, iterations);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  header.set(salt, 5);
  header.set(iv, 21);
  const key = await deriveKey(passphrase, salt, iterations, 'encrypt');
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header }, key, plain));
  const out = new Uint8Array(V2_HEADER + ct.length);
  out.set(header);
  out.set(ct, V2_HEADER);
  return out;
}

// Takes a payload apart. Everything here is readable without the passphrase. Returns null if the data
// was not made by this app, or asks for an absurd iteration count.
export function readPayload(data) {
  if (data[0] === 1 && data.length >= V1_HEADER + TAG) {
    return { version: 1, iterations: V1_ITERATIONS, salt: data.subarray(1, 17), iv: data.subarray(17, 29), body: data.subarray(V1_HEADER) };
  }
  if (data[0] === 2 && data.length >= V2_HEADER + TAG) {
    const iterations = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(1);
    if (iterations < 1 || iterations > MAX_ITERATIONS) return null;
    return { version: 2, iterations, salt: data.subarray(5, 21), iv: data.subarray(21, 33), body: data.subarray(V2_HEADER), additionalData: data.subarray(0, V2_HEADER) };
  }
  return null;
}

export async function decryptBytes(data, passphrase, what = 'data') {
  needPassphrase(passphrase);
  const payload = readPayload(data);
  if (!payload) throw new Error(`This does not look like ${what} encrypted by this app`);
  const { salt, iv, body, iterations, additionalData } = payload;
  const key = await deriveKey(passphrase, salt, iterations, 'decrypt');
  try {
    const params = additionalData ? { name: 'AES-GCM', iv, additionalData } : { name: 'AES-GCM', iv };
    return new Uint8Array(await crypto.subtle.decrypt(params, key, body));
  } catch (e) {
    throw new Error(`Wrong passphrase, or the ${what} was changed`);
  }
}

/* ---------------- Text ---------------- */

function toB64(bytes) {
  // Chunk to avoid call-stack limits on String.fromCharCode(...bigArray).
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3 * 8192) b64 += btoa(String.fromCharCode(...bytes.subarray(i, i + 3 * 8192)));
  return b64;
}

export function fromB64(s) {
  const bin = atob(s.replace(/\s+/g, ''));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function encryptText(plain, passphrase, options) {
  return toB64(await encryptBytes(enc.encode(plain), passphrase, options));
}

export async function decryptText(b64, passphrase) {
  needPassphrase(passphrase);
  let data;
  try {
    data = fromB64(b64.trim());
  } catch (e) {
    throw new Error('The encrypted text is not valid Base64');
  }
  return new TextDecoder().decode(await decryptBytes(data, passphrase, 'text'));
}

/* ---------------- Files ---------------- */

export function isEncryptedFile(bytes) {
  return bytes.length > FILE_MAGIC.length && FILE_MAGIC.every((b, i) => bytes[i] === b);
}

export async function encryptFile(bytes, name, passphrase, options) {
  if (bytes.length > MAX_FILE_BYTES) throw new Error('Files over 512 MB are not supported');
  const nameBytes = enc.encode(String(name).slice(0, 255));
  const plain = new Uint8Array(2 + nameBytes.length + bytes.length);
  new DataView(plain.buffer).setUint16(0, nameBytes.length);
  plain.set(nameBytes, 2);
  plain.set(bytes, 2 + nameBytes.length);
  const payload = await encryptBytes(plain, passphrase, options);
  const out = new Uint8Array(FILE_MAGIC.length + payload.length);
  out.set(FILE_MAGIC);
  out.set(payload, FILE_MAGIC.length);
  return out;
}

// Resolves to { name, bytes } with the original file name.
export async function decryptFile(bytes, passphrase) {
  if (!isEncryptedFile(bytes)) throw new Error(`This is not a ${FILE_EXTENSION} file made by this app`);
  if (bytes.length > MAX_FILE_BYTES + 1024) throw new Error('Files over 512 MB are not supported');
  const plain = await decryptBytes(bytes.subarray(FILE_MAGIC.length), passphrase, 'file');
  const nameLength = new DataView(plain.buffer, plain.byteOffset, plain.byteLength).getUint16(0);
  const name = new TextDecoder().decode(plain.subarray(2, 2 + nameLength));
  return { name, bytes: plain.subarray(2 + nameLength) };
}

// The name to save an encrypted file under, and a fallback name for decrypting one.
export function encryptedName(name) {
  return `${name}${FILE_EXTENSION}`;
}

export function decryptedFallbackName(name) {
  return name.toLowerCase().endsWith(FILE_EXTENSION) ? name.slice(0, -FILE_EXTENSION.length) : `${name}.decrypted`;
}
