// zxing-wasm reader, served from the app itself. By default the library downloads its
// WebAssembly file from a CDN, which would break offline use and send a request outside the app.
// Imported on demand: the 0.9 MB WebAssembly file loads only when the reader is used, and Jest
// cannot load import.meta.
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

const WASM_URL = new URL('zxing-wasm/reader/zxing_reader.wasm', import.meta.url).href;

prepareZXingModule({
  overrides: {
    locateFile: (path, prefix) => (path.endsWith('.wasm') ? WASM_URL : prefix + path),
  },
});

// Every supported format, trying harder (rotated, inverted, small codes); up to 32 codes per image.
export async function scanImage(blob) {
  const results = await readBarcodes(blob, { tryHarder: true, tryRotate: true, tryInvert: true, maxNumberOfSymbols: 32 });
  return results.filter((r) => r.isValid).map((r) => ({ format: r.format, text: r.text, bytes: r.bytes }));
}
