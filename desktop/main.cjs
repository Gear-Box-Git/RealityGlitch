// Thin desktop shell: one window showing the same self-contained page as the browser build.
// The game is offline: no updates, no telemetry, and any request that is not the page itself is refused.
const { app, BrowserWindow, ipcMain, powerSaveBlocker, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const page = path.join(__dirname, '..', 'dist', 'index.html'), pageUrl = pathToFileURL(page).href;
const check = process.argv.find((a) => a.startsWith('--self-check='))?.slice(13);
let win = null;
const toggle = () => win?.setFullScreen(!win.isFullScreen());

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
for (const s of ['disable-background-networking', 'disable-component-update', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(s);

function open() {
  const ses = session.defaultSession;
  ses.webRequest.onBeforeRequest((d, done) => done({ cancel: d.url.split(/[?#]/)[0] !== pageUrl }));
  // Even a request that slipped past would have nowhere to go.
  void ses.setProxy({ proxyRules: 'http=127.0.0.1:9;https=127.0.0.1:9', proxyBypassRules: '<-loopback>' });
  const allowed = new Set(['fullscreen', 'keyboardLock']);
  ses.setPermissionRequestHandler((_, name, done) => done(allowed.has(name)));
  ses.setPermissionCheckHandler((_, name) => allowed.has(name));

  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 640, minHeight: 360, useContentSize: true,
    backgroundColor: '#000000', title: 'The Reality Glitch', autoHideMenuBar: true, show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      webviewTag: false, spellcheck: false, devTools: !app.isPackaged,
    },
  });
  win.removeMenu();
  win.once('ready-to-show', () => win.show());
  const wc = win.webContents;
  wc.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || !(i.key === 'F11' || (i.alt && i.key === 'Enter'))) return;
    e.preventDefault();
    if (!i.isAutoRepeat) toggle();
  });
  for (const on of [true, false]) win.on(on ? 'enter-full-screen' : 'leave-full-screen', () => wc.send('fullscreen-is', on));
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('closed', () => { win = null; });

  // Controllers do not count as activity, so keep the display awake while the game is in front.
  let awake = null;
  win.on('focus', () => { awake ??= powerSaveBlocker.start('prevent-display-sleep'); });
  win.on('blur', () => { if (awake !== null) powerSaveBlocker.stop(awake); awake = null; });
  void win.loadFile(page, check ? { search: 'play=1&level=yard&chars=vex&bots=3&seed=1' } : undefined);
  if (check) void selfCheck(wc);
}

/** `--self-check=<picture.png>`: wait for a match to be under way, save a picture and exit 0; exit 1 after a minute. Used by CI. */
async function selfCheck(wc) {
  const notes = [];
  for (let n = 0; n < 60; n++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const at = await wc.executeJavaScript('window.__game ? [window.__game.screen, window.__game.world?.time ?? -1] : null');
      notes.push(JSON.stringify(at));
      if (at?.[0] === 'match' && at[1] > 4) { fs.writeFileSync(check, (await wc.capturePage()).toPNG()); app.exit(0); return; }
    } catch (e) { notes.push(String(e)); }
  }
  fs.writeFileSync(`${check}.txt`, notes.join('\n'));
  app.exit(1);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  ipcMain.on('quit', () => app.quit());
  ipcMain.on('fullscreen', toggle);
  void app.whenReady().then(open);
}
