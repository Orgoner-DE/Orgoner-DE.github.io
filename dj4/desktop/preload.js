'use strict';
/* Schmale Brücke Renderer ↔ Hauptprozess, nur für die Fernbedienung. */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  onRemote: cb => ipcRenderer.on('remote', (e, m) => cb(m)),
  sendRemote: m => ipcRenderer.send('remote-out', m),
  remoteInfo: () => ipcRenderer.invoke('remote-info'),
  remoteEnable: on => ipcRenderer.invoke('remote-enable', !!on),
  newPin: () => ipcRenderer.invoke('remote-newpin'),
});
