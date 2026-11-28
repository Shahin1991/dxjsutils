// One way to save a file from any tool.
// - Desktop app: the native Save dialog (main process writes the file; see public/electron.js).
// - Browser with the File System Access API: the browser's own Save dialog.
// - Any other browser: an ordinary download.
// Resolves to { ok, status, name, path? }. status is 'saved', 'downloaded', 'canceled' or 'error';
// ok is true for 'saved' and 'downloaded'. It never rejects, so callers that ignore the result are safe.
// Each outcome except a cancel is announced with a "dx:file-saved" window event for the save notice.

export const FILE_SAVED_EVENT = 'dx:file-saved';

function toBlob(content, mime) {
  if (content instanceof Blob) return content;
  return new Blob([content], { type: mime });
}

function announce(detail) {
  window.dispatchEvent(new CustomEvent(FILE_SAVED_EVENT, { detail }));
}

function baseName(p) {
  return String(p).split(/[\\/]/).pop();
}

// File-type hint for the browser's Save dialog. An invalid hint makes the dialog throw, and the
// download fallback covers that.
function pickerTypes(filename, mime) {
  const ext = /\.([a-z0-9]{1,10})$/i.exec(filename);
  if (!ext) return undefined;
  const type = /^[a-z]+\/[a-z0-9.+-]+$/i.test(mime) ? mime.split(';')[0] : 'application/octet-stream';
  return [{ description: `${ext[1].toUpperCase()} file`, accept: { [type]: [`.${ext[1].toLowerCase()}`] } }];
}

export function triggerDownload(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveFile(filename, content, mime = 'text/plain') {
  const blob = toBlob(content, mime);
  const electron = typeof window !== 'undefined' ? window.electron : undefined;

  if (electron?.saveFile) {
    try {
      const res = await electron.saveFile(filename, new Uint8Array(await blob.arrayBuffer()));
      if (!res || res.canceled) return { ok: false, status: 'canceled', name: filename };
      const result = { ok: true, status: 'saved', name: baseName(res.path), path: res.path };
      announce(result);
      return result;
    } catch (e) {
      const result = { ok: false, status: 'error', name: filename, message: e.message };
      announce(result);
      return result;
    }
  }

  if (typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: filename, types: pickerTypes(filename, blob.type) });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      const result = { ok: true, status: 'saved', name: handle.name };
      announce(result);
      return result;
    } catch (e) {
      if (e?.name === 'AbortError') return { ok: false, status: 'canceled', name: filename };
      // Not allowed here (no user gesture, unsupported type, policy): use a download instead.
    }
  }

  triggerDownload(filename, blob);
  return { ok: true, status: 'downloaded', name: filename };
}

// Desktop only: reveal a file saved in this run of the app in Finder or Explorer.
export function showSavedFile(path) {
  return window.electron?.showSavedFile ? window.electron.showSavedFile(path) : Promise.resolve(false);
}
