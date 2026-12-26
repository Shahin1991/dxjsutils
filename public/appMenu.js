// The application menu. Items that act on the app send a command name to the page
// (see onMenuCommand in preload.js); the page already knows how to do each one.
// Shortcuts the page handles itself (Ctrl/Cmd+K, F1, the Edit keys) are shown with
// registerAccelerator:false, so they appear in the menu without firing twice.
function buildMenuTemplate({ isDev = false, isMac = false, appName = 'Tool Hangar', send = () => {} } = {}) {
  const cmd = (command) => () => send(command);
  const shown = (accelerator) => ({ accelerator, registerAccelerator: false });

  return [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Home', accelerator: 'CmdOrCtrl+Shift+H', click: cmd('home') },
        { label: 'Back up my data', accelerator: 'CmdOrCtrl+Shift+B', click: cmd('backup') },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo', ...shown('CmdOrCtrl+Z') },
        { role: 'redo', ...shown(isMac ? 'Shift+Cmd+Z' : 'Ctrl+Y') },
        { type: 'separator' },
        { role: 'cut', ...shown('CmdOrCtrl+X') },
        { role: 'copy', ...shown('CmdOrCtrl+C') },
        { role: 'paste', ...shown('CmdOrCtrl+V') },
        { role: 'selectAll', ...shown('CmdOrCtrl+A') },
      ],
    },
    {
      label: 'View',
      submenu: [
        { label: 'Search tools…', click: cmd('palette'), ...shown('CmdOrCtrl+K') },
        { label: 'Reset this tool', accelerator: 'CmdOrCtrl+Alt+R', click: cmd('reset') },
        { label: 'Switch light/dark theme', accelerator: 'CmdOrCtrl+Shift+L', click: cmd('theme') },
        { type: 'separator' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { role: 'resetZoom' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(isDev ? [{ type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }] : []),
      ],
    },
    {
      label: 'Help',
      submenu: [
        { label: 'Help for this tool', click: cmd('tool-help'), ...shown('F1') },
        { label: 'Help Center', click: cmd('help-center') },
        { type: 'separator' },
        { label: `About ${appName}`, role: 'about' },
      ],
    },
  ];
}

module.exports = { buildMenuTemplate };
