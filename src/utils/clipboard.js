import { saveFile } from './files';

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }
}

// Kept under its old name so every tool's export button uses the shared save layer. Returns the
// saveFile result: check result.ok before telling the user a file was saved.
export function downloadFile(filename, content, mime = 'text/plain') {
  return saveFile(filename, content, mime);
}
