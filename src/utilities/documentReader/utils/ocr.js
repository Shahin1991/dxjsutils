// Offline text recognition with tesseract.js. Everything it needs is part of the app: the worker and
// the WebAssembly core are bundled, and the language data is served from public/ocr (copied there by
// scripts/copy-ocr-data.js). By default the library downloads all of it from a CDN, which would break
// offline use and send a request outside the app.
// Imported on demand: the screen loads this only when text is read, and Jest cannot load import.meta.
import { createWorker, OEM } from 'tesseract.js';

const WORKER_URL = new URL('tesseract.js/dist/worker.min.js', import.meta.url).href;
const CORE_URL = new URL('tesseract.js-core/tesseract-core-simd-lstm.wasm.js', import.meta.url).href;
// Relative to the page, so it works from the dev server and from the packaged app's file: URL.
const LANG_PATH = new URL('ocr/', document.baseURI).href;

const STARTUP_MS = 60000;

export const LANGUAGES = [
  { id: 'eng', label: 'English', codes: ['eng'] },
  { id: 'ara+eng', label: 'Arabic and English', codes: ['ara', 'eng'] },
];

// Reads one image (a Blob or canvas) and returns { text, confidence }. onProgress(0..1).
// The worker is created and closed per call so no memory is held while the screen is idle.
export async function recognise(image, languageId, onProgress) {
  const lang = LANGUAGES.find((l) => l.id === languageId) || LANGUAGES[0];
  // If the library fails while starting it never settles, so give up after a while instead of waiting forever.
  let timer;
  const gaveUp = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Text recognition could not start. Restart the app and try again.')), STARTUP_MS);
  });
  const starting = createWorker(lang.codes, OEM.LSTM_ONLY, {
    workerPath: WORKER_URL,
    corePath: CORE_URL,
    langPath: LANG_PATH,
    workerBlobURL: false,
    cacheMethod: 'none', // do not keep language data in IndexedDB; it is already part of the app
    logger: (m) => onProgress && m.status === 'recognizing text' && onProgress(m.progress),
  });
  let worker;
  try {
    worker = await Promise.race([starting, gaveUp]);
  } catch (e) {
    starting.then((w) => w.terminate()).catch(() => {});
    throw e;
  } finally {
    clearTimeout(timer);
  }
  try {
    const { data } = await worker.recognize(image);
    return { text: data.text.replace(/\r/g, '').trim(), confidence: Math.round(data.confidence) };
  } finally {
    await worker.terminate();
  }
}
