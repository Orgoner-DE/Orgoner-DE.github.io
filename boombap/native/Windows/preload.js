// Kennzeichnet die Desktop-Version (z. B. für Hinweise in der App). Keine Node-Funktionen im Seitenkontext.
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('BapDesktop', { platform: process.platform, version: '3.0.0' });
