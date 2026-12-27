const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jamakgiApp', {
  toggleLive: () => ipcRenderer.invoke('toggle-live'),
  onUpdate: (f) => ipcRenderer.on('update', (e, v) => f(v)),
});
