// Worker: hält den Modellkern vom Hauptthread fern. Neueste Neuaufbau-Anfrage gewinnt, veraltete werden abgebrochen.
import init from '../vendor/occt.js';
import * as K from './kernel.js';
import { boost } from './boost.js';
import { kennwerte, wandstaerke, belastung, flaeche } from './analyse.js';
let halt = 0;
let job = null, queue = [], busy = false, last = null, ready = false;
const send = (m, t) => self.postMessage(m, t || []);

async function load(m) {
  let bytes = m.wasm, mod = null;
  if (m.stream) mod = await WebAssembly.compileStreaming(fetch(m.wasmUrl)); // Windows-Programm: übersetzter Kern bleibt im Code-Zwischenspeicher
  else if (!bytes) {
    const r = await fetch(m.wasmUrl); if (!r.ok) throw new Error('Kern nicht gefunden (' + r.status + ')');
    const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; send({ t: 'load', n, of: m.size }); }
    bytes = new Uint8Array(n); let o = 0; for (const p of parts) { bytes.set(p, o); o += p.length; }
  }
  if (!mod && (bytes[0] === 0x1f || new Uint8Array(bytes)[0] === 0x1f)) bytes = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const fonts = await Promise.all(m.fonts.map(async ([n, f]) => [n, typeof f === 'string' ? await (await fetch(f)).arrayBuffer() : f]));
  await K.boot(init, async imp => mod ? { instance: await WebAssembly.instantiate(mod, imp), module: mod } : WebAssembly.instantiate(bytes, imp), fonts);
  ready = true; send({ t: 'ready' }); pump();
}
const body = id => { const b = last?.bodies.find(x => x.id === id); if (!b) throw new Error('Körper nicht gefunden'); return b; };
const ASK = {
  sig: m => K.sigOf(body(m.body), m.kind, m.i),
  measure: m => K.measure(m.l.map(q => ({ b: body(q.body), kind: q.kind, i: q.i }))),
  outline: m => last.sketches[m.id] ? K.outline(last.sketches[m.id]) : [],
  step: async m => { await K.readStep(m.id, m.buf); return true; },
  mesh: m => { const l = m.ids.map(id => { const b = body(id), x = K.meshOf(b, m.lod); return { id, name: b.name, pos: x.pos, idx: x.idx }; }); return { v: l, tr: l.flatMap(x => [x.pos.buffer, x.idx.buffer]) }; },
  kenn: m => { const B = m.ids.map(body), r = kennwerte(B.map(b => K.meshOf(b, 'fein'))); let nf = 0, ne = 0; for (const b of B) { const n = K.count(b); nf += n[0]; ne += n[1]; } return { ...r, nf, ne, nb: B.length }; },
  wand: m => { const r = wandstaerke(K.meshOf(body(m.id), 'mittel'), f => send({ t: 'tick', id: m.rid, f })); return { v: r, tr: [r.pos.buffer, r.val.buffer] }; },
  last: async m => { const b = body(m.id), x = K.meshOf(b, 'mittel'), at = l => flaeche(x, [...new Set(l.map(q => K.matchFace(b, q)))]), my = ++halt; const r = await belastung({ mesh: x, fest: at(m.fest), last: [{ tri: at(m.last), F: m.F, druck: m.druck }], stoff: m.stoff, ziel: m.ziel }, f => send({ t: 'tick', id: m.rid, f }), async () => { await K.wait(); if (job || my !== halt) throw new Error('Abgebrochen'); }); return { v: r, tr: [r.pos.buffer, r.val.buffer, r.sz.buffer, r.dsp.buffer] }; },
  stop: () => null,
  boost: m => { const l = m.ids.map(id => { const b = body(id), x = K.meshOf(b, m.lod); return { id, name: m.names?.[id] || b.name, pos: x.pos, idx: x.idx, fine: K.meshOf(b, 'fein') }; }); let n = 0; const r = boost(l, { bed: m.bed, fein: m.fein, copies: m.copies, tick: f => { if (f - n > .04) { n = f; send({ t: 'tick', id: m.rid, f }); } } }); return { v: r, tr: r.plates.flat().map(q => q.pos.buffer) }; },
  // Gewinde erscheinen vereinfacht als Zylinder (ISO 6410), die übrigen Körper unverändert
  project: async m => { let l = m.ids.map(body); if (m.doc.features.some(f => f.type === 'thread')) { const r = await K.evaluate({ params: m.doc.params, features: m.doc.features.map(f => f.type === 'thread' ? { ...f, type: 'cyl', d2: '', center: true } : f) }, m.doc.roll ?? null, () => false); if (m.ids.every(id => r.bodies.some(b => b.id === id)) && !r.features.some(f => f.err)) l = m.ids.map(id => r.bodies.find(b => b.id === id)); } const o = []; for (const v of m.views) { o.push(K.project(l, v.d, v.x, v.hid)); await K.wait(); if (job) throw new Error('Abgebrochen'); } return o; },
  exportStep: async m => { const b = await K.exportStep(m.ids.map(body)).arrayBuffer(); return { v: b, tr: [b] }; },
};
async function pump() {
  if (busy || !ready) return; busy = true;
  while (job || queue.length) { try { await turn(); } catch (e) { send({ t: 'fail', seq: turn.seq, err: K.nice(e) }); } }
  busy = false;
}
async function turn() {
  {
    if (job) {
      const m = job; job = null; turn.seq = m.seq; let r; try { r = await K.evaluate(m.doc, m.upto, () => !!job); } catch (e) { send({ t: 'fail', seq: m.seq, err: K.nice(e) }); return; }
      if (!r) return; last = r; const tr = [], have = new Set(m.have), t = performance.now();
      const bodies = r.bodies.map(b => {
        const o = { id: b.id, name: b.name, key: b.key };
        try { o.bb = K.qbox(b); if (!have.has(b.key + m.lod)) { const x = K.meshOf(b, m.lod); o.mesh = x; tr.push(x.pos.buffer, x.nor.buffer, x.idx.buffer, x.fg.buffer, x.lin.buffer, x.eg.buffer); } } catch (e) { o.err = K.nice(e); const f = r.features.findLast(f => f.id === b.id || b.v?.items?.some?.(i => i.fid === f.id)) || r.features.at(-1); if (f && !f.err) f.err = o.err; o.bb ||= [[0, 0, 0], [0, 0, 0]]; } return o;
      });
      const sketches = {}; for (const id in r.sketches) { const s = r.sketches[id]; sketches[id] = { pts: s.s.pts, ents: s.s.ents, pl: { o: s.pl.o, x: s.pl.x, y: s.pl.y, z: s.pl.z }, regions: s.regions.map(q => ({ poly: q.poly, holes: q.holePolys, area: q.area, seed: q.seed, on: q.on })) }; }
      send({ t: 'result', seq: m.seq, lod: m.lod, upto: m.upto, bodies, sketches, features: r.features, vars: r.vars, perr: r.perr, ms: r.ms, meshMs: performance.now() - t, cache: r.cache }, tr);
      await K.wait(); if (!job && m.lod !== 'grob') { const o = {}; for (const b of r.bodies) { try { o[b.id] = K.info(b); } catch { } await K.wait(); if (job) break; } if (!job) send({ t: 'info', seq: m.seq, v: o }); const none = new Map(); await new Promise(k => setTimeout(k, 350)); for (const c of r.checks) { if (job) break; none.set(c.fid, (none.get(c.fid) ?? true) && !K.idleCheck(c)); await K.wait(); } if (!job) send({ t: 'notes', seq: m.seq, v: [...none].filter(x => x[1]).map(x => x[0]) }); } // Gewicht und exakte Maße erst, wenn das Bild schon steht
    } else {
      const m = queue.shift(); try { const r = await ASK[m.t](m); r && r.tr ? send({ t: 'ans', id: m.rid, v: r.v }, r.tr) : send({ t: 'ans', id: m.rid, v: r }); } catch (e) { send({ t: 'ans', id: m.rid, err: K.nice(e) }); }
    }
  }
}
self.onmessage = e => { const m = e.data; if (m.t === 'init') load(m).catch(x => send({ t: 'dead', err: String(x.message || x) })); else { if (m.t === 'eval') job = m; else { if (m.t === 'stop') halt++; queue.push(m); } pump(); } };
