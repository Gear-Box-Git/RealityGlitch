const { contextBridge, ipcRenderer } = require('electron');
let full = false;
ipcRenderer.on('fullscreen-is', (_, on) => { full = !!on; });
contextBridge.exposeInMainWorld('desktop', {
  quit: () => ipcRenderer.send('quit'),
  toggleFullscreen: () => ipcRenderer.send('fullscreen'),
  isFullscreen: () => full,
});
