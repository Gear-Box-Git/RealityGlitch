// Thin desktop shell: one window showing the same self-contained page as the browser build.
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');

if (!app.requestSingleInstanceLock()) app.quit();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let win;
app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 640, minHeight: 360, useContentSize: true,
    backgroundColor: '#000000', title: 'The Reality Glitch', autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.removeMenu();
  win.once('ready-to-show', () => win.show());
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11' || (i.alt && i.key === 'Enter')) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  // The game never navigates; anything else opens in the real browser or not at all.
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
ipcMain.on('quit', () => app.quit());
ipcMain.on('fullscreen', () => win?.setFullScreen(!win.isFullScreen()));
