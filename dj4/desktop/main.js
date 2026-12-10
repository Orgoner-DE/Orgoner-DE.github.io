'use strict';
/* 1312er Brett – Windows-Desktop-Hülle (Electron). Lädt die App über app:// (sicherer Kontext für
   AudioWorklet, IndexedDB, Web-MIDI und WebHID/Traktor S3). Kein Node-Zugriff im Renderer.
   Fernbedienung: WebSocket-Server im lokalen Netz (PIN-geschützt), UDP-Beacon zum automatischen Finden,
   die Fernbedienungs-Seite wird unter http://<PC-IP>:13120/ auch für Browser (z. B. iPhone) ausgeliefert. */
const { app, BrowserWindow, protocol, net, session, shell, Menu, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const dgram = require('dgram');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { WebSocketServer } = require('ws');

const WEB = path.join(__dirname, 'web');
const NI_VENDOR = 0x17cc, S3_PRODUCT = 0x1900;
const REMOTE_PORT = 13120, BEACON_PORT = 13121;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
function toRenderer(msg) { if (win && !win.isDestroyed()) win.webContents.send('remote', msg); }

/* ---------------- Fernbedienung ---------------- */
const remote = { server: null, wss: null, beacon: null, timer: null, clients: new Set(), pin: String(crypto.randomInt(1000, 10000)), fails: new Map(), error: '' };
function lanIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i && i.family === 'IPv4' && !i.internal) out.push({ ip: i.address, mask: i.netmask });
  return out;
}
function broadcastAddr(ip, mask) { const a = ip.split('.').map(Number), m = mask.split('.').map(Number); return a.map((x, k) => (x & m[k]) | (~m[k] & 255)).join('.'); }
function remoteInfo() { return { enabled: !!remote.wss, port: REMOTE_PORT, pin: remote.pin, ips: lanIPs().map(x => x.ip), clients: remote.clients.size, error: remote.error }; }
function startRemote() {
  if (remote.wss) return;
  remote.error = '';
  remote.server = http.createServer((req, res) => {
    const u = (req.url || '/').split('?')[0];
    if (u === '/' || u === '/remote.html') {
      fs.readFile(path.join(WEB, 'remote.html'), (err, data) => {
        if (err) { res.writeHead(404); res.end('Nicht gefunden'); return; }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(data);
      });
    } else { res.writeHead(404); res.end(); }
  });
  remote.wss = new WebSocketServer({ server: remote.server, maxPayload: 64 * 1024 });
  remote.wss.on('connection', (sock, req) => {
    const addr = req.socket.remoteAddress || '?';
    sock.authed = false;
    const kill = setTimeout(() => { if (!sock.authed) sock.terminate(); }, 15000);
    sock.on('message', raw => {
      let m; try { m = JSON.parse(String(raw)); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      if (!sock.authed) {
        const f = remote.fails.get(addr) || { n: 0, until: 0 };
        if (Date.now() < f.until) { sock.send(JSON.stringify({ t: 'denied', why: 'gesperrt' })); sock.close(); return; }
        if (m.t === 'hello' && String(m.pin) === remote.pin) {
          sock.authed = true; clearTimeout(kill); remote.fails.delete(addr); remote.clients.add(sock);
          sock.send(JSON.stringify({ t: 'welcome', name: os.hostname() }));
          toRenderer({ t: 'join', name: String(m.name || 'Fernbedienung').slice(0, 40) });
        } else {
          f.n++; if (f.n >= 5) { f.until = Date.now() + 60000; f.n = 0; } remote.fails.set(addr, f);
          sock.send(JSON.stringify({ t: 'denied', why: 'pin' })); sock.close();
        }
        return;
      }
      toRenderer(m);
    });
    sock.on('close', () => { clearTimeout(kill); if (remote.clients.delete(sock)) toRenderer({ t: 'leave' }); });
    sock.on('error', () => {});
  });
  remote.server.on('error', e => { remote.error = e.code === 'EADDRINUSE' ? 'Port 13120 ist belegt' : e.message; toRenderer({ t: 'info' }); stopRemote(); });
  remote.server.listen(REMOTE_PORT, '0.0.0.0');
  remote.beacon = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  remote.beacon.on('error', () => {});
  remote.beacon.bind(() => {
    try { remote.beacon.setBroadcast(true); } catch (e) {}
    const send = () => {
      const ips = lanIPs();
      const msg = Buffer.from(JSON.stringify({ app: '1312er-brett', name: os.hostname(), port: REMOTE_PORT, ips: ips.map(x => x.ip) }));
      const targets = new Set(['255.255.255.255', ...ips.map(x => broadcastAddr(x.ip, x.mask))]);
      for (const t of targets) remote.beacon.send(msg, BEACON_PORT, t, () => {});
    };
    send(); remote.timer = setInterval(send, 2000);
  });
}
function stopRemote() {
  if (remote.timer) clearInterval(remote.timer); remote.timer = null;
  if (remote.beacon) { try { remote.beacon.close(); } catch (e) {} remote.beacon = null; }
  for (const c of remote.clients) { try { c.close(); } catch (e) {} } remote.clients.clear();
  if (remote.wss) { try { remote.wss.close(); } catch (e) {} remote.wss = null; }
  if (remote.server) { try { remote.server.close(); } catch (e) {} remote.server = null; }
}
ipcMain.on('remote-out', (e, msg) => {
  if (!remote.clients.size) return;
  const s = JSON.stringify(msg);
  for (const c of remote.clients) if (c.readyState === 1 && c.bufferedAmount < 2 * 1024 * 1024) c.send(s);
});
ipcMain.handle('remote-info', () => remoteInfo());
ipcMain.handle('remote-enable', (e, on) => { if (on) startRemote(); else stopRemote(); return remoteInfo(); });
ipcMain.handle('remote-newpin', () => { remote.pin = String(crypto.randomInt(1000, 10000)); for (const c of remote.clients) { try { c.close(); } catch (e) {} } return remoteInfo(); });

/* ---------------- Fenster ---------------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1024, minHeight: 640, backgroundColor: '#0a0c10', title: '1312er Brett',
    icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false, preload: path.join(__dirname, 'preload.js') },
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
app.on('window-all-closed', () => { stopRemote(); app.quit(); });
