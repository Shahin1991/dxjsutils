// IPC handlers behind the shared save layer (src/utils/files.js). The page sends a suggested name
// and the bytes; the user picks the place in the native Save dialog. Only the path that dialog
// returned is written, never a path from the page. Dependencies are passed in so the smoke check
// can run this code with a stand-in dialog.
const fs = require('fs');
const path = require('path');
const { BrowserWindow } = require('electron');
const { safeFileName, filtersFor, uniqueName } = require('./fileNames');

function registerFileSave(handle, { dialog, shell, defaultDir }) {
  let lastSaveDir = null;
  const savedPaths = new Set();

  handle('file-save', async (event, name, bytes) => {
    if (!(bytes instanceof Uint8Array)) throw new Error('file-save expects bytes');
    const fileName = safeFileName(name);
    const win = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      defaultPath: path.join(lastSaveDir || defaultDir(), fileName),
      filters: filtersFor(fileName),
    });
    if (canceled || !filePath) return { canceled: true };
    await fs.promises.writeFile(filePath, bytes);
    lastSaveDir = path.dirname(filePath);
    savedPaths.add(filePath);
    return { path: filePath };
  });

  // Several files at once: the user picks a folder, and files already there are never
  // overwritten (a number is added to the name instead).
  handle('files-save-folder', async (event, files) => {
    if (!Array.isArray(files) || !files.length || !files.every((f) => f && f.bytes instanceof Uint8Array)) {
      throw new Error('files-save-folder expects a list of files');
    }
    const win = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: `Choose a folder for ${files.length} files`,
      buttonLabel: 'Save here',
      defaultPath: lastSaveDir || defaultDir(),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !filePaths || !filePaths[0]) return { canceled: true };
    const dir = filePaths[0];
    const used = new Set();
    const paths = [];
    for (const f of files) {
      const name = uniqueName(safeFileName(f.name), (n) => used.has(n.toLowerCase()) || fs.existsSync(path.join(dir, n)));
      used.add(name.toLowerCase());
      const filePath = path.join(dir, name);
      // eslint-disable-next-line no-await-in-loop
      await fs.promises.writeFile(filePath, f.bytes, { flag: 'wx' });
      savedPaths.add(filePath);
      paths.push(filePath);
    }
    lastSaveDir = dir;
    return { dir, paths };
  });

  // "Show in folder" works only for files saved through the dialog in this run of the app.
  handle('file-show', (_event, filePath) => {
    if (!savedPaths.has(filePath)) return false;
    shell.showItemInFolder(filePath);
    return true;
  });
}

module.exports = { registerFileSave };
