// Dateien: STL und 3MF schreiben, Projekte in der Browser-Datenbank sichern, Speichern-Dialog
import { zipSync, strToU8 } from '../vendor/fflate.js';

export function stl(meshes, k = 1) {
  const n = meshes.reduce((a, m) => a + m.idx.length / 3, 0), b = new ArrayBuffer(84 + n * 50), d = new DataView(b); d.setUint32(80, n, true); let o = 84;
  for (const { pos, idx } of meshes) for (let i = 0; i < idx.length; i += 3) {
    const v = []; for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) v.push(pos[idx[i + j] * 3 + c] * k); const a = [v[3] - v[0], v[4] - v[1], v[5] - v[2]], e = [v[6] - v[0], v[7] - v[1], v[8] - v[2]], x = [a[1] * e[2] - a[2] * e[1], a[2] * e[0] - a[0] * e[2], a[0] * e[1] - a[1] * e[0]], l = Math.hypot(...x) || 1;
    for (const q of x) { d.setFloat32(o, q / l, true); o += 4; } for (const q of v) { d.setFloat32(o, q, true); o += 4; } o += 2;
  } return new Uint8Array(b);
}
/** Eckpunkte zusammenführen: 3MF verlangt ein geschlossenes, verbundenes Netz */
export function weld({ pos, idx }) { const m = new Map(), v = [], r = new Uint32Array(pos.length / 3); for (let i = 0; i < r.length; i++) { const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], k = p.map(x => Math.round(x * 1e4)).join(); let j = m.get(k); if (j === undefined) { j = v.length / 3; m.set(k, j); v.push(...p); } r[i] = j; } const t = []; for (let i = 0; i < idx.length; i += 3) { const a = r[idx[i]], b = r[idx[i + 1]], c = r[idx[i + 2]]; if (a !== b && b !== c && a !== c) t.push(a, b, c); } return { v, t }; }
/** Kanten, die nicht genau zweimal vorkommen (0 = wasserdicht) */
export function openEdges(w) { const e = new Map(); for (let i = 0; i < w.t.length; i += 3) for (let j = 0; j < 3; j++) { const a = w.t[i + j], b = w.t[i + (j + 1) % 3], k = a < b ? a + '_' + b : b + '_' + a; e.set(k, (e.get(k) || 0) + 1); } let n = 0; for (const c of e.values()) if (c !== 2) n++; return n; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function mf3(meshes, k, title) {
  const f = x => +(x * k).toFixed(5), obj = meshes.map((m, i) => { const w = weld(m), V = [], F = []; for (let j = 0; j < w.v.length; j += 3) V.push(`<vertex x="${f(w.v[j])}" y="${f(w.v[j + 1])}" z="${f(w.v[j + 2])}"/>`); for (let j = 0; j < w.t.length; j += 3) F.push(`<triangle v1="${w.t[j]}" v2="${w.t[j + 1]}" v3="${w.t[j + 2]}"/>`); return `<object id="${i + 1}" type="model" name="${esc(m.name)}"><mesh><vertices>${V.join('')}</vertices><triangles>${F.join('')}</triangles></mesh></object>`; });
  return zipSync({ '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'), '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'), '3D/3dmodel.model': strToU8(`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="de-DE" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${esc(title)}</metadata><metadata name="Application">2H4Y FormWerk</metadata><resources>${obj.join('')}</resources><build>${meshes.map((_, i) => `<item objectid="${i + 1}"/>`).join('')}</build></model>`) }, { level: 6 });
}
let dl; export const initSave = () => dl ||= (async () => { try { return await Promise.race([window.claude?.use?.('downloads') ?? null, new Promise(r => setTimeout(r, 8000, null))]); } catch { return null; } })();
export async function save(name, data, type = 'application/octet-stream') {
  const file = name.replace(/[^\wäöüÄÖÜß .\-]+/g, '_'), d = await initSave(); if (d) { await d.save({ filename: file, data: new Blob([data], { type }) }); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
/* Browser-Datenbank – fällt still auf „nur im Speicher“ zurück */
let db; const open = () => db ||= new Promise(ok => { try { const r = indexedDB.open('formwerk', 1); r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'id' }); r.result.createObjectStore('files'); }; r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch { ok(null); } });
const tx = async (st, mode, fn) => { const d = await open(); if (!d) return null; return new Promise(ok => { try { const t = d.transaction(st, mode), r = fn(t.objectStore(st)); t.oncomplete = () => ok(r?.result ?? true); t.onerror = t.onabort = () => ok(null); } catch { ok(null); } }); };
export const store = { put: d => tx('docs', 'readwrite', s => s.put(d)), all: async () => (await tx('docs', 'readonly', s => s.getAll())) || [], del: id => tx('docs', 'readwrite', s => s.delete(id)), putFile: (id, b) => tx('files', 'readwrite', s => s.put(b, id)), delFile: id => tx('files', 'readwrite', s => s.delete(id)), getFile: id => tx('files', 'readonly', s => s.get(id)) };
export const b64 = { enc: u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, dec: s => Uint8Array.from(atob(s), c => c.charCodeAt(0)) };
