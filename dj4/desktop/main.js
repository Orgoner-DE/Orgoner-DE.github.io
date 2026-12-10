'use strict';
/* 1312er Brett – Windows-Desktop-Hülle (Electron). Lädt die App über app:// (sicherer Kontext für
   AudioWorklet, IndexedDB, Web-MIDI und WebHID/Traktor S3). Kein Node-Zugriff im Renderer. */
const { app, BrowserWindow, protocol, net, session, shell, Menu } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const WEB = path.join(__dirname, 'web');
const NI_VENDOR = 0x17cc, S3_PRODUCT = 0x1900;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1024, minHeight: 640, backgroundColor: '#0a0c10', title: '1312er Brett',
    icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://local/')) e.preventDefault(); });
  win.loadURL('app://local/index.html');
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', req => {
    const u = new URL(req.url);
    const file = path.normalize(path.join(WEB, decodeURIComponent(u.pathname)));
    if (u.host !== 'local' || !file.startsWith(WEB)) return new Response('Nicht gefunden', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  const ses = session.defaultSession;
  const allowed = new Set(['midi', 'hid', 'fullscreen', 'speaker-selection', 'media', 'clipboard-sanitized-write']);
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(allowed.has(perm)));
  ses.setPermissionCheckHandler((wc, perm) => allowed.has(perm));
  ses.setDevicePermissionHandler(d => d.deviceType === 'hid' && d.device && d.device.vendorId === NI_VENDOR);
  ses.on('select-hid-device', (event, details, cb) => {
    event.preventDefault();
    const d = details.deviceList.find(x => x.vendorId === NI_VENDOR && x.productId === S3_PRODUCT);
    cb(d ? d.deviceId : '');
  });
  createWindow();
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
