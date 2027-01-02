// Foto-Worker: lädt OpenCV erst, wenn jemand Fotos öffnet. Bilder bleiben im Arbeitsspeicher dieses Geräts.
import { check, reconstruct, useSheet } from './photobuild.js';
let cv = null; const imgs = new Map();
const ready = (async () => { let c = globalThis.cv || (await import('../vendor/opencv.js')).default; if (c instanceof Promise) c = await c; if (!c.Mat) await new Promise(r => c.onRuntimeInitialized = r); cv = c; postMessage({ t: 'ready' }); })().catch(e => postMessage({ t: 'dead', err: String(e?.message || e) }));
let chain = ready; onmessage = ({ data: d }) => { chain = chain.then(() => work(d)); };
function work(d) {
  if (!cv) return; if (d.t === 'drop') { imgs.delete(d.id); return; }
  if (d.t === 'add') { const i = { width: d.w, height: d.h, data: new Uint8ClampedArray(d.buf), f35: d.f35 }; try { i.found = check(cv, i, d.size); } catch { i.found = { m: [], w: d.w, h: d.h }; } imgs.set(d.id, i); tell(d.id); return; }
  if (d.t === 'ecken') { const i = imgs.get(d.id); if (i) { i.ecken = d.c; i.found = { m: [], w: i.width, h: i.height, ecken: d.c }; useSheet(cv, i, i.found, d.size); tell(d.id); } return; }
  if (d.t === 'size') { for (const [id, i] of imgs) if (i.found.ecken) { i.found.m = []; useSheet(cv, i, i.found, d.size); tell(id); } return; }
  if (d.t === 'run') {
    const ids = d.ids.filter(i => imgs.has(i)); try { let at = 0; const p = reconstruct(cv, ids.map(i => imgs.get(i)), { ...d.opt, say: (text, f) => { const n = performance.now(); if (n - at > 60) { at = n; postMessage({ t: 'say', run: d.run, text, f }); } } }); for (const v of p.views || []) v.id = ids[v.i]; if (p.overlay) p.overlay.id = ids[p.overlay.view]; postMessage({ t: 'done', run: d.run, plan: p }, p.mesh ? [p.mesh.pos.buffer, p.mesh.idx.buffer] : []); } catch (e) { postMessage({ t: 'done', run: d.run, plan: { views: [], error: 'Die Auswertung ist fehlgeschlagen: ' + (e?.message || e) } }); }
  }
}
function tell(id) { const f = imgs.get(id).found; postMessage({ t: 'added', id, markers: f.blatt ? 4 : f.m.length, blatt: !!f.blatt, ecken: f.ecken && f.ecken.map(p => [p[0] / f.w, p[1] / f.h]) }); }
