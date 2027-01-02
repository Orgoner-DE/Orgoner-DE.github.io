// Der Modellkern: wertet die Zeitleiste aus. Läuft nur im Worker.
// Leistung kommt hier aus einem inhaltsadressierten Zwischenspeicher: jede teure Operation (Körper, Boolesche Verknüpfung,
// Rundung, Netz) hat einen Schlüssel aus genau den Eingaben, von denen sie abhängt. Was gleich bleibt, wird nie neu gerechnet –
// auch nicht nach Rückgängig oder wenn ein früherer, unabhängiger Schritt geändert wurde.
import * as R from '../vendor/replicad.js';
import { evalExpr, resolveParams } from './expr.js';
import { solve, regions, chain, loosePoints, radius, arcSweep, inPoly } from './sketch.js';
import { byId as SHAPE, arc3, rest, faces as hullFaces } from './shapes.js';
import { HOLES } from './features.js';

const V = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]), cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
V.norm = a => V.mul(a, 1 / (V.len(a) || 1));
const tup = v => { const t = v.toTuple(); v.delete(); return t; };
const free = l => { for (const x of l) x.delete?.(); };

/* ---------- Zwischenspeicher ---------- */
function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(36) + (a >>> 0).toString(36); }
import { projectMesh } from './sicht.js';
const cache = new Map(); export const stat = { hit: 0, miss: 0 }; let CAP = 600, tick = 0;
/** Führt fn nur aus, wenn der Schlüssel neu ist. Fehler werden ebenfalls gemerkt. */
function memo(key, fn) {
  const c = cache.get(key); if (c) { stat.hit++; c.t = tick; cache.delete(key); cache.set(key, c); if (c.err) throw new Error(c.err); return c.v; }
  stat.miss++; let v; try { v = fn(); } catch (e) { const m = nice(e); cache.set(key, { err: m, t: tick }); throw new Error(m); }
  cache.set(key, { v, t: tick }); return v;
}
function trim() { if (cache.size <= CAP) return; for (const [k, c] of cache) { if (cache.size <= CAP * 0.8) break; if (tick - c.t < 2) continue; cache.delete(k); for (const x of [c.v, c.v?.s, ...(c.v?.parts || [])]) if (x && x._wrapped) try { x.delete(); } catch { } } }
export function nice(e) {
  const m = typeof e === 'number' || !e ? '' : String(e.message || e);
  if (!m || /BRep|Standard_|StdFail|abort|unreachable|memory access|exception|null function/i.test(m)) return 'Diese Geometrie kann der Kern so nicht berechnen';
  return { 'Could not fuse as a 3d shape': 'Vereinigung ergibt keinen Körper', 'Could not cut as a 3d shape': 'Vom Körper bleibt nichts übrig', 'Could not intersect as a 3d shape': 'Kein gemeinsames Volumen', 'Failed to load STEP file': 'STEP-Datei ist nicht lesbar', 'Could not shell as a 3d shape': 'Wandstärke passt nicht zu dieser Form', 'Could not fillet as a 3d shape': 'Radius ist zu groß für diese Kanten', 'No edges selected': 'Keine Kante gewählt' }[m] || m;
}
/** Körper: Schlüssel plus Form. Die Form darf aufgeschoben sein (Sammelschnitt) und entsteht erst beim ersten Zugriff. */
class B {
  constructor(key, v) { this.key = key; this.v = v; }
  get shape() { return this.v.s ||= this.v.run(); }
  get open() { return !this.v.s && !!this.v.base; } // aufgeschobene Schnitte, noch nicht gerechnet
}
const S = (key, shape) => new B(key, { s: shape });
const named = (id, name, t) => Object.assign(Object.create(B.prototype), { id, name }, { key: t.key, v: t.v });
const setBody = (b, t) => { b.key = t.key; b.v = t.v; };
/** Eine Verknüpfung mit vielen Werkzeugen auf einmal – ein Rechengang statt einem je Werkzeug, Werkzeuge dürfen sich überlappen */
function multi(op, a, tools) {
  const oc = R.getOC(), x = new oc[op === 'cut' ? 'BRepAlgoAPI_Cut' : 'BRepAlgoAPI_Fuse'](), A = new oc.NCollection_List_TopoDS_Shape(), T = new oc.NCollection_List_TopoDS_Shape();
  try { A.Append(a.wrapped); for (const t of tools) T.Append(t.wrapped); x.SetArguments(A); x.SetTools(T); x.Build(); if (x.HasErrors()) throw new Error('Verknüpfung fehlgeschlagen'); x.SimplifyResult(true, true, 0.001); const r = R.castAndDelete(x.Shape()); if (!R.isShape3D(r)) throw new Error('Verknüpfung fehlgeschlagen'); return r; } finally { x.delete(); A.delete(); T.delete(); }
}

/* ---------- Eigenschaften, je Körper nur einmal bestimmt ---------- */
const bbox = b => memo('bb|' + b.key, () => { const x = b.shape.boundingBox, v = x.bounds; x.delete(); return v; });
/** Grobe Hülle (rund 30-mal schneller) – reicht, um Überlappung auszuschließen */
export const qbox = b => memo('qb|' + b.key, () => { const x = new R.BoundingBox(); R.getOC().BRepBndLib.Add(b.shape.wrapped, x.wrapped, false); const v = x.bounds; x.delete(); return v; });
const nFaces = b => memo('nf|' + b.key, () => { const l = b.shape.faces, n = l.length; free(l); return n; });
const volume = b => memo('vol|' + b.key, () => R.measureVolume(b.shape));
const overlap = (a, b, e = 1e-4) => [0, 1, 2].every(i => a[0][i] <= b[1][i] + e && b[0][i] <= a[1][i] + e);
const rel = (p, bb) => [0, 1, 2].map(i => { const w = bb[1][i] - bb[0][i]; return w > 1e-9 ? (p[i] - bb[0][i]) / w : 0; });

/** Merkmale aller Kanten: damit findet eine Rundung ihre Kante nach einer Maßänderung wieder. */
const edgeSigs = b => memo('es|' + b.key, () => { const bb = bbox(b), l = b.shape.edges; const o = l.map(e => { const p = tup(e.pointAt(0.5)), t = e.geomType; let d = [0, 0, 0]; try { d = V.norm(tup(e.tangentAt(0.5))); } catch { } let c = null; if (t === 'CIRCLE') { const q = [0, 1 / 3, 2 / 3].map(u => tup(e.pointAt(u))); c = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3); } return { t, p, u: rel(p, bb), d, l: e.length, c, cu: c && rel(c, bb) }; }); free(l); return o; });
const faceSigs = b => memo('fs|' + b.key, () => { const bb = bbox(b), l = b.shape.faces; const o = l.map(f => { const p = tup(f.center), t = f.geomType; let n = [0, 0, 0]; try { n = V.norm(tup(f.normalAt(p))); } catch { } return { t, p, u: rel(p, bb), n, a: R.measureArea(f) }; }); free(l); return o; });
const diag = bb => V.len(V.sub(bb[1], bb[0])) || 1;
function matchEdge(b, ref) {
  const D = diag(bbox(b)); let best = -1, bs = 1e9;
  edgeSigs(b).forEach((s, i) => {
    const close = !s.c || !ref.c || (s.l > 0 && Math.abs(s.l - ref.l) > 1e-6); let k = Math.min(V.len(V.sub(s.u, ref.u)), V.len(V.sub(s.p, ref.p)) / D);
    if (s.c && ref.c) k = Math.min(k, Math.min(V.len(V.sub(s.cu, ref.cu)), V.len(V.sub(s.c, ref.c)) / D) + (close ? 0.02 : 0));
    k += (s.t !== ref.t ? 0.5 : 0) + 0.1 * Math.min(2, Math.abs(Math.log((s.l + 1e-6) / (ref.l + 1e-6)))) + (s.t === 'LINE' ? 0.6 * (1 - Math.abs(V.dot(s.d, ref.d))) : 0); if (k < bs) { bs = k; best = i; }
  });
  if (best < 0 || bs > 0.45) throw new Error('Gewählte Kante gibt es nicht mehr – bitte neu wählen'); return best;
}
export function matchFace(b, ref) {
  const D = diag(bbox(b)); let best = -1, bs = 1e9;
  faceSigs(b).forEach((s, i) => { let k = Math.min(V.len(V.sub(s.u, ref.u)), V.len(V.sub(s.p, ref.p)) / D) + (s.t !== ref.t ? 0.6 : 0) + (s.t === 'PLANE' ? 1.5 * (1 - V.dot(s.n, ref.n)) : 0) + 0.04 * Math.min(3, Math.abs(Math.log((s.a + 1e-6) / (ref.a + 1e-6)))); if (k < bs) { bs = k; best = i; } });
  if (best < 0 || bs > 0.5) throw new Error('Gewählte Fläche gibt es nicht mehr – bitte neu wählen'); return best;
}

/* ---------- Ebenen ---------- */
const BASE = { XY: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, XZ: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] }, YZ: { o: [0, 0, 0], x: [0, 1, 0], y: [0, 0, 1], z: [1, 0, 0] } };
const at = (pl, x, y, z = 0) => [0, 1, 2].map(i => pl.o[i] + pl.x[i] * x + pl.y[i] * y + pl.z[i] * z);
function planeOf(def, st, num) {
  let p, face = null; const off = def.off !== undefined && def.off !== '' ? num(def.off) : 0;
  if (def.ref) {
    const b = st.bodies.find(q => q.id === def.body); if (!b) throw new Error('Körper der Skizzenfläche fehlt');
    const i = matchFace(b, def.ref), s = faceSigs(b)[i]; if (s.t !== 'PLANE') throw new Error('Die Fläche muss eben sein');
    const z = s.n, x = Math.abs(z[2]) > 0.999 ? [1, 0, 0] : V.norm(V.cross([0, 0, 1], z)); p = { o: V.mul(z, V.dot(s.p, z)), x, y: V.cross(z, x), z }; face = { b, i };
  } else p = BASE[def.p || 'XY'];
  return { o: V.add(p.o, V.mul(p.z, off)), x: p.x, y: p.y, z: p.z, face };
}
const R6 = v => Math.round(v * 1e7) / 1e7;
const pkey = p => [...p.o, ...p.x, ...p.z].map(R6).join();

/* ---------- Skizze -> Drähte und Flächen ---------- */
function segEdges(s, segs, pl) {
  return segs.map(({ e }) => {
    if (e.t === 'line') return R.makeLine(at(pl, ...s.pts[e.a]), at(pl, ...s.pts[e.b]));
    const c = s.pts[e.c], r = radius(s, e); if (e.t === 'circle') return R.makeCircle(r, at(pl, ...c), pl.z);
    const [a, w] = arcSweep(s, e), m = a + w / 2; return R.makeThreePointArc(at(pl, ...s.pts[e.a]), at(pl, c[0] + r * Math.cos(m), c[1] + r * Math.sin(m)), at(pl, ...s.pts[e.b]));
  });
}
const wireOf = (s, segs, pl) => { const e = segEdges(s, segs, pl), w = R.assembleWire(e); free(e); return w; };
const segKey = (s, segs) => segs.map(({ e }) => e.t === 'circle' ? 'c' + [...s.pts[e.c], e.r].map(R6) : e.t === 'line' ? 'l' + [...s.pts[e.a], ...s.pts[e.b]].map(R6) : 'a' + [...s.pts[e.c], ...s.pts[e.a], ...s.pts[e.b]].map(R6)).join(';');
function chosen(sk, regs) {
  const all = sk.regions; if (!all.length) throw new Error('Skizze hat keine geschlossene Kontur');
  if (!regs || !regs.length) return all.filter(r => r.on);
  const hit = new Set(); for (const p of regs) { let b = null; for (const r of all) if (inPoly(p, r.poly) && !r.holePolys.some(h => inPoly(p, h)) && (!b || r.area < b.area)) b = r; if (b) hit.add(b); }
  if (!hit.size) throw new Error('Gewählte Bereiche gibt es nicht mehr'); return [...hit];
}
const regKey = (sk, r) => segKey(sk.regions.sk, r.outer) + '/' + r.holes.map(h => segKey(sk.regions.sk, h)).join('/');
/** Baut aus Bereichen einen Körper: fn(face, outerWire, holeWires) je Bereich, danach vereint */
function fromRegions(kind, sk, regs, pl, param, fn) {
  const rs = chosen(sk, regs), key = hash(kind + '|' + pkey(pl) + '|' + param + '|' + rs.map(r => regKey(sk, r)).join('#'));
  return S(key, memo('t|' + key, () => {
    const parts = rs.map(r => { const w = wireOf(sk.regions.sk, r.outer, pl), h = r.holes.map(x => wireOf(sk.regions.sk, x, pl)); const f = R.makeFace(w, h.map(x => x)); const g = fixFace(f); const o = fn(g, w, h, r); free([w, ...h, g]); return o; });
    return join(parts, rs.length > 1 && touching(rs));
  }));
}
// Löcher brauchen die Gegenrichtung zum Außenrand; ShapeFix richtet das zuverlässig aus.
function fixFace(f) { const oc = R.getOC(); const x = new oc.ShapeFix_Face(f.wrapped); x.FixOrientation(); const g = new R.Face(x.Face()); x.delete(); f.delete(); return g; }
const touching = rs => { const seen = new Set(); for (const r of rs) for (const g of [r.outer, ...r.holes].flat()) { if (seen.has(g.e.id)) return true; seen.add(g.e.id); } return false; };
/** Körper zusammenfassen: getrennte als Verbund (schnell), berührende per Vereinigung */
function join(parts, fuse) { if (parts.length === 1) return parts[0]; if (!fuse) { const c = R.makeCompound(parts); return c; } return treeFuse(parts); }
function treeFuse(l) { l = l.slice(); while (l.length > 1) { const n = []; for (let i = 0; i < l.length; i += 2) n.push(i + 1 < l.length ? l[i].fuse(l[i + 1], { simplify: l.length <= 2 }) : l[i]); l = n; } return l[0]; }

/* ---------- Boolesche Verknüpfung ---------- */
const solidCount = s => { const l = s.solids, n = l.length; free(l); return n; };
function bool(op, a, b) {
  const key = hash(op + '|' + a.key + '|' + b.key);
  return S(key, memo('b|' + key, () => { const l = b.v.parts; const r = l && op !== 'int' ? multi(op, a.shape, l) : op === 'add' ? a.shape.fuse(b.shape) : op === 'cut' ? a.shape.cut(b.shape) : a.shape.intersect(b.shape); if (!solidCount(r)) throw new Error(op === 'cut' ? 'Vom Körper bleibt nichts übrig' : 'Kein gemeinsames Volumen'); return r; }));
}
/** Hängt einen Schnitt an, ohne ihn zu rechnen. Aufeinanderfolgende Schnitte laufen später zusammen durch den Kern. */
function later(b, tool, fid) {
  const key = hash('cut|' + b.key + '|' + tool.key); if (cache.has('b|' + key)) return bool('cut', b, tool); const open = b.open, base = open ? b.v.base : new B(b.key, b.v), items = [...(open ? b.v.items : []), { fid, tool }], v = { s: null, base, items, fail: null };
  v.run = () => memo('b|' + key, () => {
    if (items.length > 1) try { const r = multi('cut', base.shape, items.flatMap(q => q.tool.v.parts || [q.tool.shape])); if (solidCount(r)) return r; } catch { }
    let cur = base; const fail = {}; for (const q of items) try { cur = bool('cut', cur, q.tool); } catch (e) { fail[q.fid] = nice(e); } memo('bf|' + key, () => fail); return cur.shape === base.shape ? base.shape.clone() : cur.shape.clone();
  }); return new B(key, v);
}
const failsOf = b => cache.get('bf|' + b.key)?.v;
function apply(st, f, op, tool, target) {
  st.tools[f.id] = { op, tool, target };
  if (op === 'new') { st.bodies.push(named(f.id, f.name, tool)); return; }
  const tb = qbox(tool); let hit = target ? st.bodies.filter(b => b.id === target) : st.bodies.filter(b => overlap(qbox(b.open ? b.v.base : b), tb));
  if (op === 'add' && !target) hit = hit.slice(0, 1);
  if (!hit.length) { if (op === 'add') { st.bodies.push(named(f.id, f.name, tool)); return; } throw new Error('Trifft keinen Körper'); }
  for (const b of hit) { if (op === 'cut') { st.checks.push({ fid: f.id, base: b.open ? b.v.base : named(b.id, b.name, b), tool }); setBody(b, later(b, tool, f.id)); } else setBody(b, bool(op, b, tool)); }
}
/** Kopien eines Werkzeugs: getrennte Kopien gehen in einem einzigen Schritt durch den Kern */
function copies(tool, list, tag, op) {
  const key = hash('cp|' + tool.key + '|' + tag), c = memo('t|' + key, () => {
    const l = list.map(fn => fn(tool.shape.clone())), bb = l.map(s => { const x = new R.BoundingBox(); R.getOC().BRepBndLib.Add(s.wrapped, x.wrapped, false); const v = x.bounds; x.delete(); return v; }); let hit = false;
    for (let i = 0; i < l.length && !hit; i++) for (let j = i + 1; j < l.length; j++) if (overlap(bb[i], bb[j], -1e-6)) { hit = true; break; }
    return hit ? { parts: l } : { s: join(l, false) };
  }); return new B(key, c.parts ? { s: null, parts: c.parts, run: () => memo('tf|' + key, () => treeFuse(c.parts.map(x => x.clone()))) } : { s: c.s });
}

/* ---------- Grundkörper ---------- */
const place = (key, make, pl, x, y, rot) => { const k = hash('pl|' + key + '|' + pkey(pl) + '|' + [x, y, rot].map(R6)); return S(k, memo('t|' + k, () => toPlane(memo('p|' + key, make).clone(), pl, x, y, rot))); };
function toPlane(s, pl, x, y, rot) {
  if (rot) s = s.rotate(rot, [0, 0, 0], [0, 0, 1]);
  const z = pl.z, zx = V.cross([0, 0, 1], z), c = z[2]; let bx = [1, 0, 0]; // Z auf die Normale drehen, danach X ausrichten
  if (c < -0.999999) { s = s.rotate(180, [0, 0, 0], [1, 0, 0]); }
  else if (c < 0.999999) { const ax = V.norm(zx), a = Math.acos(c); s = s.rotate(a * 180 / Math.PI, [0, 0, 0], ax); bx = V.add(V.add(V.mul(bx, Math.cos(a)), V.mul(V.cross(ax, bx), Math.sin(a))), V.mul(ax, V.dot(ax, bx) * (1 - Math.cos(a)))); }
  const w = Math.atan2(V.dot(V.cross(bx, pl.x), z), V.dot(bx, pl.x)) * 180 / Math.PI; if (Math.abs(w) > 1e-9) s = s.rotate(w, [0, 0, 0], z);
  const p = at(pl, x, y); return V.len(p) > 1e-12 ? s.translate(p) : s;
}
function prism(poly, h, z0 = 0) { const e = poly.map((p, i) => R.makeLine([...p, z0], [...poly[(i + 1) % poly.length], z0])), w = R.assembleWire(e), f = R.makeFace(w), v = new R.Vector([0, 0, h]), s = R.basicFaceExtrusion(f, v); free([...e, w, f, v]); return s; }
const cone = (r1, r2, h, z = 0) => { const p = r2 > 1e-9 ? [[0, 0, z], [r1, 0, z], [r2, 0, z + h], [0, 0, z + h]] : [[0, 0, z], [r1, 0, z], [0, 0, z + h]], e = p.map((q, i) => R.makeLine(q, p[(i + 1) % p.length])), w = R.assembleWire(e), f = R.makeFace(w), s = R.revolution(f, [0, 0, 0], [0, 0, 1], 360); free([...e, w, f]); return s; };
function gear(m, z, h, pa, bore, helix) { // Evolventenverzahnung
  const rp = m * z / 2, ra = rp + m, rf = Math.max(rp - 1.25 * m, 0.2 * m), a = pa * Math.PI / 180, rb = rp * Math.cos(a), inv = t => Math.tan(t) - t, half = Math.PI / (2 * z) + inv(a), P = (r, t) => [r * Math.cos(t), r * Math.sin(t)], ed = [], v3 = p => [...p, 0], r0 = Math.max(rb, rf);
  const tipA = Math.max(half - inv(Math.acos(Math.min(1, rb / ra))), 0.002), n = 7, side = []; for (let i = 0; i <= n; i++) { const r = r0 + (ra - r0) * i / n; side.push([r, i === n ? tipA : half - inv(Math.acos(Math.min(1, rb / r)))]); }
  for (let k = 0; k < z; k++) {
    const c = k * 2 * Math.PI / z, R1 = side.map(([r, t]) => v3(P(r, c - t))), L1 = side.map(([r, t]) => v3(P(r, c + t))).reverse(), nx = c + 2 * Math.PI / z, a0 = c + side[0][1], a1 = nx - side[0][1];
    if (r0 > rf + 1e-6) ed.push(R.makeLine(v3(P(rf, c - side[0][1])), R1[0])); ed.push(R.makeBSplineApproximation(R1, { tolerance: 1e-3 }), R.makeThreePointArc(R1[n], v3(P(ra, c)), L1[0]), R.makeBSplineApproximation(L1, { tolerance: 1e-3 }));
    if (r0 > rf + 1e-6) ed.push(R.makeLine(L1[n], v3(P(rf, a0)))); ed.push(R.makeThreePointArc(v3(P(rf, a0)), v3(P(rf, (a0 + a1) / 2)), v3(P(rf, a1))));
  }
  const w = R.assembleWire(ed); let s; if (Math.abs(helix) > 0.01) { const tw = h * Math.tan(helix * Math.PI / 180) / rp * 180 / Math.PI; s = R.twistExtrude(w, tw, [0, 0, 0], [0, 0, h]); } else { const f = R.makeFace(w), v = new R.Vector([0, 0, h]); s = R.basicFaceExtrusion(f, v); free([f, v]); } free([...ed, w]);
  if (bore > 0) { if (bore / 2 >= rf) throw new Error('Bohrung ist größer als der Zahngrund'); const c = R.makeCylinder(bore / 2, h + 2, [0, 0, -1]); const q = s.cut(c); free([c, s]); s = q; } return s;
}
function threadRod(d, p, h, lh) { // ISO-Profil als gewendelte Rippe auf dem Kern
  const H = p * 0.866025, r = d / 2, r1 = r - 0.61343 * p, turns = h / p; if (turns > 60) throw new Error('Mehr als 60 Gewindegänge – bitte kürzer oder gröber'); const e = 0.02 * p;
  const pts = [[r1 - e, -p * 0.4375], [r, -p / 16], [r, p / 16], [r1 - e, p * 0.4375]], z0 = -p / 2, hh = h + p; const sp = R.makeHelix(p, hh, r1, [0, 0, z0], [0, 0, 1], lh);
  const ed = pts.map((q, i) => { const n = pts[(i + 1) % 4]; return R.makeLine([q[0], 0, q[1] + z0], [n[0], 0, n[1] + z0]); }), w = R.assembleWire(ed); const rib = R.genericSweep(w, sp, { frenet: true }), core = R.makeCylinder(r1, h + 4 * p, [0, 0, -2 * p]); const all = core.fuse(rib, { simplify: false }), box = R.makeCylinder(d, h, [0, 0, 0]); const s = all.intersect(box, { simplify: false }); free([...ed, w, sp, rib, core, all, box]); return s;
}
function textShape(t, font, size, h) { const bp = R.textBlueprints(t, { fontSize: size, fontFamily: font }); if (!t.trim()) throw new Error('Text fehlt'); const pl = new R.Plane([0, 0, 0], [1, 0, 0], [0, 0, 1]); const sk = bp.sketchOnPlane(pl); return sk.extrude(h); }

/* ---------- Formenbibliothek ---------- */
const P3 = (p, up) => up ? [p[0], 0, p[1]] : [p[0], p[1], 0];
/** Lange Kurven stückweise: Volumen und Netz werden sonst ungenau */
const spline = (q, v) => { const o = [], n = Math.max(1, Math.round((q.length - 1) / 11)); for (let i = 0; i < n; i++) o.push(R.makeBSplineApproximation(q.slice(Math.round(i * (q.length - 1) / n), Math.round((i + 1) * (q.length - 1) / n) + 1).map(v), { tolerance: 1e-3 })); return o; };
function loopWire(l, up) {
  const ed = [], v = p => P3(p, up), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-7; if (l.circle) { const [x, y, r] = l.circle; ed.push(R.makeCircle(r, v([x, y]), up ? [0, -1, 0] : [0, 0, 1])); }
  else if (l.smooth) { const q = l.smooth; ed.push(...spline([...q, q[0]], v)); }
  else { const first = l.find(Array.isArray); let p = null; for (const q of [...l, first]) { if (Array.isArray(q)) { if (p && !near(p, q)) ed.push(R.makeLine(v(p), v(q))); p = q; } else if (q.s) { ed.push(...spline(q.s, v)); p = q.s.at(-1); } else { const k = arc3(p, q.a, q.to); ed.push(k ? R.makeThreePointArc(v(p), v(q.a), v(q.to)) : R.makeLine(v(p), v(q.to))); p = q.to; } } }
  const w = R.assembleWire(ed); free(ed); return w;
}
function plate(loops, h) { const w = loops.map(l => loopWire(l)), f = fixFace(R.makeFace(w[0], w.slice(1))), v = new R.Vector([0, 0, h]), s = R.basicFaceExtrusion(f, v); free([...w, f, v]); return s; }
/** Baut eine Form aus der Bibliothek */
function shape(s) {
  let o; switch (s.t) {
    case 'flat': if (!(s.h > 0)) throw new Error('Höhe muss größer als 0 sein'); o = plate(s.loops, s.h); break;
    case 'rev': { const w = loopWire(s.prof, true), f = R.makeFace(w); o = R.revolution(f, [0, 0, 0], [0, 0, 1], Math.max(.1, Math.min(360, s.ang))); if (s.ang < 359.9) { const q = o.rotate(-s.ang / 2, [0, 0, 0], [0, 0, 1]); o = q; } free([w, f]); break; }
    case 'hull': { const v = s.face ? rest(s.v) : s.v, F = hullFaces(v).map(f => R.makePolygon(f.p)); o = R.makeSolid(F); free(F); break; }
    case 'rbox': { const b = plate([[[-s.b[0] / 2, -s.b[1] / 2], [s.b[0] / 2, -s.b[1] / 2], [s.b[0] / 2, s.b[1] / 2], [-s.b[0] / 2, s.b[1] / 2]]], s.b[2]); o = s.r > 0 ? b.fillet(s.r) : b; break; }
    case 'ell': o = R.makeEllipsoid(...s.r).translate([0, 0, s.r[2]]); break; case 'cyl': o = R.makeCylinder(s.d / 2, s.h); break;
    case 'twist': { const w = loopWire(s.loop); o = Math.abs(s.w) < 1e-6 ? plate([s.loop], s.h) : R.twistExtrude(w, s.w, [0, 0, 0], [0, 0, s.h]); free([w]); break; }
    case 'sweep': { let sp, p, d; if (s.helix) { const [pitch, h, r] = s.helix; sp = R.makeHelix(pitch, h, r, [0, 0, 0], [0, 0, 1]); p = [r, 0, 0]; d = [0, 1, pitch / (2 * Math.PI * r)]; } else { const q = s.closed, e = R.makeBSplineApproximation([...q, q[0]], { tolerance: 1e-2 }); sp = R.assembleWire([e]); p = tup(e.pointAt(0)); d = tup(e.tangentAt(0)); } const c = R.makeCircle(s.r, p, d), w = R.assembleWire([c]); o = R.genericSweep(w, sp, { frenet: !!s.helix }); if (s.helix) o = o.translate([0, 0, s.r]); free([c, w, sp]); break; }
    case 'all': { const l = s.p.map(shape); o = l[0]; for (const q of l.slice(1)) o = o.fuse(q); break; }
    case 'minus': { const a = shape(s.a), t = s.p.map(shape); o = multi('cut', a, t); break; }
    default: throw new Error('Unbekannte Form');
  }
  if (s.up) o = o.rotate(90, [0, 0, 0], [1, 0, 0]).translate([0, s.h / 2, 0]); if (s.rot) o = o.rotate(s.rot[1], [0, 0, 0], s.rot[0] === 'y' ? [0, 1, 0] : s.rot[0] === 'x' ? [1, 0, 0] : [0, 0, 1]); if (s.at && V.len(s.at)) o = o.translate(s.at); return o;
}
function library(f, st, c) { const d = SHAPE.get(f.type.slice(2)); if (!d) throw new Error('Diese Form gibt es hier nicht'); const p = {}; for (const q of d.f) p[q.k] = q.o ? f[q.k] ?? q.d : q.u === '' ? c.num(f[q.k]) : c.num(f[q.k]); for (const q of d.f) if (!q.o && !(p[q.k] > 0) && !/^(s|f|r|e|w|m|q)$/.test(q.k)) throw new Error(q.l + ' muss größer als 0 sein'); const spec = d.make(p); if (/NaN|null/.test(JSON.stringify(spec).replace(/"rot":null/g, ''))) throw new Error('Mit diesen Maßen geht die Form nicht auf'); prim(f, st, c, `lib|${d.id}|${JSON.stringify(p)}`, () => { const s = shape(spec); if (!(R.measureVolume(s) > 1e-9)) throw new Error('Mit diesen Maßen geht die Form nicht auf'); return s; }); }

/* ---------- Ein Schritt der Zeitleiste ---------- */
const GROSS = 'Zu groß: höchstens 10 000 mm';
const opOf = f => f.op || 'new';
const STEP = {
  sketch(f, st, c) {
    const pl = planeOf(f.plane, st, c.num), s = structuredClone(f.sk), k = 'sk|' + hash(JSON.stringify(s) + JSON.stringify(s.cons.length ? c.vars : 0));
    const r = memo(k, () => { const q = structuredClone(f.sk), res = solve(q, c.vars, { force: true }); return { s: q, res, regions: regions(q) }; });
    if (r.s.ents.some(e => e.r > 2e4) || Object.values(r.s.pts).some(p => !(Math.abs(p[0]) < 5e4 && Math.abs(p[1]) < 5e4))) throw new Error(GROSS);
    const sk = st.sketches[f.id] = { ...r, pl }; const er = Object.values(r.res.errs)[0]; if (er) throw new Error(er); if (!r.res.ok) throw new Error('Bedingungen widersprechen sich'); return sk;
  },
  extrude(f, st, c) {
    const sk = c.sk(f.sk1), pl = sk.pl; let d = f.ext === 'all' ? 0 : c.num(f.d), a = 0, b; const op = opOf(f);
    if (f.ext === 'all') { const all = st.bodies.map(qbox); if (!all.length) throw new Error('Durch alles braucht einen Körper'); let lo = 0, hi = 0; for (const q of all) for (let i = 0; i < 8; i++) { const v = V.dot(V.sub([q[i & 1][0], q[i >> 1 & 1][1], q[i >> 2 & 1][2]], pl.o), pl.z); lo = Math.min(lo, v); hi = Math.max(hi, v); } a = Math.floor(lo - 1); b = Math.ceil(hi + 1); }
    else if (f.ext === 'sym') { a = -d / 2; b = d / 2; } else { b = f.flip ? -d : d; if (f.d2) { a = -(f.flip ? -1 : 1) * c.num(f.d2); } }
    if (Math.abs(b - a) < 1e-6) throw new Error('Höhe darf nicht 0 sein'); if (f.ext !== 'all') { const q = chosen(sk, f.regs)[0].seed, k = f.flip && f.ext !== 'sym' ? -1 : 1; st.handle = { k: 'd', o: at(pl, ...q), n: V.mul(pl.z, k), v: d, f: f.ext === 'sym' ? 0.5 : 1 }; } const tw = f.tw ? c.num(f.tw) : 0, dr = f.dr ? c.num(f.dr) : 0;
    const p0 = { ...pl, o: at(pl, 0, 0, a) }, H = b - a;
    const t = fromRegions('ex', sk, f.regs, p0, [H, tw, dr].map(R6), (face, w, h, r) => {
      const v = V.mul(pl.z, H); if (Math.abs(tw) < 1e-6 && !dr) { const q = new R.Vector(v), s = R.basicFaceExtrusion(face, q); q.delete(); return s; }
      let one; if (dr) { const k = -Math.tan(dr * Math.PI / 180) * Math.abs(H); one = (x, sg) => { const f1 = R.makeFace(x), y = x.clone().offset2D(k * sg); const w2 = y.translate(v); f1.delete(); const s = R.loft([x, w2], { ruled: true }); w2.delete(); return s; }; } else one = x => R.twistExtrude(x, tw, p0.o, v);
      let s = one(w, 1); for (const x of h) { const q = one(x, -1), n = s.cut(q); free([q, s]); s = n; } return s;
    });
    apply(st, f, op, t, f.target);
  },
  revolve(f, st, c) {
    const sk = c.sk(f.sk1), pl = sk.pl, w = c.num(f.a); let o, d;
    if (f.ax === 'X' || f.ax === 'Y' || !f.ax) { o = pl.o; d = f.ax === 'X' ? pl.x : pl.y; } else { const e = sk.s.ents.find(q => q.id === f.ax); if (!e) throw new Error('Drehachse fehlt'); o = at(pl, ...sk.s.pts[e.a]); d = V.norm(V.sub(at(pl, ...sk.s.pts[e.b]), o)); }
    if (Math.abs(w) < 1e-6) throw new Error('Winkel darf nicht 0 sein'); apply(st, f, opOf(f), fromRegions('rv', sk, f.regs, pl, [...o, ...d, w].map(R6), face => R.revolution(face, o, d, Math.max(-360, Math.min(360, w)))), f.target);
  },
  loft(f, st, c) {
    const l = [f.sk1, f.sk2, f.sk3].filter(Boolean).map(c.sk); if (l.length < 2) throw new Error('Zwei Skizzen wählen'); const rs = l.map(s => chosen(s)[0]);
    const key = hash('lo|' + f.ruled + l.map((s, i) => pkey(s.pl) + regKey(s, rs[i])).join('#')); apply(st, f, opOf(f), S(key, memo('t|' + key, () => { const mk = q => R.loft(q, { ruled: !!f.ruled }), w = l.map((s, i) => wireOf(s.regions.sk, rs[i].outer, s.pl)); let b = mk(w); const n = Math.min(...rs.map(r => r.holes.length)); for (let i = 0; i < n; i++) { const t = mk(l.map((s, j) => wireOf(s.regions.sk, rs[j].holes[i], s.pl))); b = b.cut(t); } return b; })), f.target);
  },
  sweep(f, st, c) {
    const a = c.sk(f.sk1), b = c.sk(f.sk2), ch = chain(b.s); if (!ch?.length) throw new Error('Pfad-Skizze ist leer');
    apply(st, f, opOf(f), fromRegions('sw', a, null, a.pl, pkey(b.pl) + segKey(b.s, ch), (face, w, h) => { const sp = wireOf(b.s, ch, b.pl), one = x => R.genericSweep(x, sp, { transitionMode: 'round', forceProfileSpineOthogonality: true }); let s = one(w); for (const x of h) s = s.cut(one(x)); sp.delete(); return s; }), f.target);
  },
  box(f, st, c) { const [x, y, z] = [f.x, f.y, f.z].map(c.pos); prim(f, st, c, `box|${x}|${y}|${z}`, () => R.makeBaseBox(x, y, z)); },
  cyl(f, st, c) { const d = c.pos(f.d), h = c.pos(f.h), d2 = f.d2 === '' || f.d2 == null ? d : c.num(f.d2); prim(f, st, c, `cyl|${d}|${d2}|${h}`, () => d === d2 ? R.makeCylinder(d / 2, h) : cone(d / 2, d2 / 2, h)); },
  sphere(f, st, c) { const d = c.pos(f.d); prim(f, st, c, `sph|${d}`, () => R.makeSphere(d / 2)); },
  poly(f, st, c) { const n = Math.round(c.num(f.n)), sw = c.pos(f.sw), h = c.pos(f.h); if (n < 3 || n > 64) throw new Error('3 bis 64 Ecken'); prim(f, st, c, `pol|${n}|${sw}|${h}`, () => { const r = n % 2 ? sw / 2 : sw / 2 / Math.cos(Math.PI / n); return prism([...Array(n)].map((_, i) => { const a = (i + 0.5) * 2 * Math.PI / n; return [r * Math.cos(a), r * Math.sin(a)]; }), h); }); },
  gear(f, st, c) { const m = c.pos(f.m), z = Math.round(c.num(f.n)), h = c.pos(f.h), b = f.bore ? c.num(f.bore) : 0, hx = f.hx ? c.num(f.hx) : 0, pa = f.pa ? c.num(f.pa) : 20; if (z < 6 || z > 200) throw new Error('6 bis 200 Zähne'); prim(f, st, c, `ge|${m}|${z}|${h}|${b}|${hx}|${pa}`, () => gear(m, z, h, pa, b, hx)); },
  thread(f, st, c) { const d = c.pos(f.d), p = c.pos(f.p), h = c.pos(f.h), t = f.tol ? c.num(f.tol) : 0, D = d + t; if (p > d / 3) throw new Error('Steigung zu groß für den Durchmesser'); prim(f, st, c, `th|${D}|${p}|${h}|${f.lh}`, () => threadRod(D, p, h, !!f.lh)); },
  text(f, st, c) { const z = c.pos(f.size), h = c.pos(f.h); prim(f, st, c, `tx|${f.txt}|${f.font}|${z}|${h}`, () => textShape(String(f.txt || ''), f.font || 'Orbitron', z, h), t => f.center === false ? t : centre2(t)); },
  hole(f, st, c) {
    const H = HOLES[f.m], pick = (k, v) => f.m === 'frei' ? c.num(f[k]) : v; const kind = f.kind || 'durch', d = kind === 'kern' ? pick('d', H?.kern) : kind === 'heat' ? pick('d', H?.heat) : pick('d', H?.durch);
    if (!(d > 0)) throw new Error('Durchmesser fehlt'); const thru = f.thru !== false, all = st.bodies.map(qbox); if (!all.length) throw new Error('Bohrung braucht einen Körper');
    const deep = thru ? Math.ceil(Math.max(...all.map(diag)) * 2) : c.pos(f.t), dk = kind === 'senk' ? pick('dk', H?.senk) : kind === 'zyl' ? pick('dk', H?.kopf) : 0, tk = kind === 'zyl' ? pick('tk', H?.kopfh) : 0;
    let pl, pts; if (f.sk1) { const sk = c.sk(f.sk1); pl = sk.pl; pts = loosePoints(sk.s); if (!pts.length) throw new Error('Die Skizze enthält keine freien Punkte'); } else { pl = planeOf(f.plane || {}, st, c.num); pts = [[c.num(f.px || 0), c.num(f.py || 0)]]; }
    const key = `ho|${kind}|${d}|${deep}|${dk}|${tk}`; const one = S(hash(key), memo('p|' + key, () => { let s = R.makeCylinder(d / 2, deep + 0.01, [0, 0, -deep]); if (!thru && f.tip !== false) { const k = cone(0.0001, d / 2, d / 2 * 0.6, -deep - d / 2 * 0.6); s = s.fuse(k); } if (dk > d) { const k = kind === 'senk' ? cone(d / 2, dk / 2 + 0.01, (dk - d) / 2 + 0.01, -(dk - d) / 2) : R.makeCylinder(dk / 2, tk + 0.01, [0, 0, -tk]); s = s.fuse(k); } return s; }));
    const base = place(key, () => one.shape.clone(), pl, 0, 0, 0); const tool = copies(base, pts.map(p => s => s.translate(V.add(V.mul(pl.x, p[0]), V.mul(pl.y, p[1])))), pts.flat().map(R6).join() + pkey(pl)); apply(st, f, 'cut', tool, f.target);
  },
  fillet: (f, st, c) => blend(f, st, c, 'fillet'), chamfer: (f, st, c) => blend(f, st, c, 'chamfer'),
  shell(f, st, c) { const b = c.body(f.body), t = c.pos(f.t), ix = (f.faces || []).map(r => matchFace(b, r)).sort((x, y) => x - y); const key = hash('sh|' + b.key + '|' + t + '|' + ix + f.out); setBody(b, S(key, memo('b|' + key, () => { const fs = b.shape.faces, sel = ix.map(i => fs[i]); if (!sel.length) throw new Error('Mindestens eine offene Fläche wählen'); const r = b.shape.shell(f.out ? -t : t, q => q.when(({ element }) => sel.some(s => s.isSame(element)))); free(fs); if (!(R.measureVolume(r) > 0)) throw new Error('Wandstärke passt nicht zu dieser Form'); return r; }))); },
  linpat(f, st, c) { const n = c.cnt(f.n), m = f.n2 ? c.cnt(f.n2) : 1, d = c.num(f.d), e = m > 1 ? c.num(f.e) : 0, D = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, u = D[f.ax || 'X'], v = D[f.ax2 || 'Y'], l = []; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (i || j) l.push(V.add(V.mul(u, d * i), V.mul(v, e * j))); if (l.length > 400) throw new Error('Höchstens 400 Kopien'); pattern(f, st, c, l.map(q => s => s.translate(q)), 'l' + l.flat().map(R6)); },
  circpat(f, st, c) { const n = c.cnt(f.n), w = c.num(f.a), full = Math.abs(Math.abs(w) - 360) < 1e-6, D = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }[f.ax || 'Z'], o = [c.num(f.cx || 0), c.num(f.cy || 0), c.num(f.cz || 0)], l = []; for (let i = 1; i < n; i++) l.push(w * i / (full ? n : n - 1)); pattern(f, st, c, l.map(a => s => s.rotate(a, o, D)), 'c' + [...l, ...o].map(R6) + f.ax); },
  mirror(f, st, c) { const p = f.p || 'YZ', o = c.num(f.off || 0), n = BASE[p].z.map(Math.abs), q = V.mul(n, o); pattern(f, st, c, [s => s.mirror(p, q)], 'm' + p + R6(o)); },
  move(f, st, c) { const b = c.body(f.body), d = [f.x, f.y, f.z].map(v => c.num(v || 0)), r = [f.rx, f.ry, f.rz].map(v => c.num(v || 0)), k = f.s ? c.pos(f.s) : 1, bb = bbox(b), m = V.mul(V.add(bb[0], bb[1]), 0.5); const key = hash('mv|' + b.key + [...d, ...r, k]); const t = S(key, memo('t|' + key, () => { let s = b.shape.clone(); if (k !== 1) s = s.scale(k, [m[0], m[1], bb[0][2]]); r.forEach((a, i) => { if (a) s = s.rotate(a, m, [[1, 0, 0], [0, 1, 0], [0, 0, 1]][i]); }); return V.len(d) ? s.translate(d) : s; })); if (f.copy) st.bodies.push(named(f.id, f.name, t)); else setBody(b, t); },
  combine(f, st, c) { const a = c.body(f.body), b = c.body(f.body2); if (a === b) throw new Error('Zwei verschiedene Körper wählen'); const r = bool(f.op || 'add', a, b); setBody(a, r); if (!f.keep) st.bodies.splice(st.bodies.indexOf(b), 1); },
  split(f, st, c) { const b = c.body(f.body), p = f.p || 'XY', o = c.num(f.off || 0), side = k => { const key = hash('sp|' + b.key + p + R6(o) + k); return S(key, memo('b|' + key, () => { const n = BASE[p].z.map(Math.abs); const pl = new R.Plane(V.mul(n, o), null, n); const r = b.shape.cutPlane(pl, 0, k); if (!r) throw new Error('Die Ebene trifft den Körper nicht'); return r; })); }; const hi = f.keep === 'neg' ? null : side('positive'), lo = f.keep === 'pos' ? null : side('negative'); setBody(b, hi || lo); if (hi && lo) st.bodies.push(named(f.id, f.name, lo)); },
  import(f, st, c) { const s = c.files.get(f.file); if (!s) throw new Error('Importdatei fehlt'); st.bodies.push(named(f.id, f.name, S('im|' + f.file, s))); },
};
const centre2 = s => { const x = s.boundingBox, [a, b] = x.bounds; x.delete(); return s.translate([-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2, 0]); };
function prim(f, st, c, key, make, post) { const pl = planeOf(f.plane || {}, st, c.num), op = opOf(f); if (post) key += '|' + (f.center !== false); const flip = !!f.flip !== (op === 'cut' && !!f.plane?.ref); const hk = f.type === 'box' ? 'z' : 'h'; if (f[hk] !== undefined) st.handle = { k: hk, o: at(pl, c.num(f.px || 0), c.num(f.py || 0)), n: V.mul(pl.z, flip ? -1 : 1), v: c.num(f[hk]), f: 1 };
  const solid = post ? () => post(make()) : make; /* Abziehen auf einer Fläche geht ins Material hinein */ apply(st, f, op, place(key + (flip ? '|um' : ''), flip ? () => solid().mirror('XY') : solid, pl, c.num(f.px || 0), c.num(f.py || 0), c.num(f.rot || 0)), f.target); }
function blend(f, st, c, kind) {
  const b = c.body(f.body), r = c.pos(f.r); if (!f.edges?.length && !f.all) throw new Error('Mindestens eine Kante wählen'); const ix = f.all ? 'all' : [...new Set(f.edges.map(e => matchEdge(b, e)))].sort((x, y) => x - y);
  const key = hash(kind + '|' + b.key + '|' + r + '|' + ix); setBody(b, S(key, memo('b|' + key, () => { const es = b.shape.edges, sel = ix === 'all' ? es : ix.map(i => es[i]); let q; try { q = b.shape[kind](e => sel.some(s => s.isSame(e)) ? r : 0); } catch { throw new Error((kind === 'fillet' ? 'Radius' : 'Fase') + ' ist zu groß für diese Kanten'); } finally { free(es); } if (!(R.measureVolume(q) > 0)) { throw new Error('Radius ist zu groß für diese Kanten'); } return q; })));
}
function pattern(f, st, c, list, tag) {
  if (!list.length) throw new Error('Mindestens 2 Stück'); const src = st.tools[f.src];
  if (src && !f.whole) { const t = copies(src.tool, list, tag), op = src.op === 'new' ? 'add' : src.op; let target = src.target; if (src.op === 'new') target = f.src; apply(st, f, op, t, st.bodies.some(b => b.id === target) ? target : undefined); return; }
  const b = c.body(f.src); if (f.sep) list.forEach((fn, i) => { const k = hash('cp1|' + b.key + tag + i); st.bodies.push(named(f.id + '_' + (i + 1), `${b.name} ${i + 2}`, S(k, memo('t|' + k, () => fn(b.shape.clone()))))); }); else setBody(b, bool('add', b, copies(b, list, tag)));
}

/* ---------- Auswertung ---------- */
export const files = new Map();
export const wait = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
/** Wertet das Dokument aus; stale() bricht ab, sobald eine neuere Anfrage wartet. */
export async function evaluate(doc, upto, stale) {
  tick++; const t0 = performance.now(), { vars, errs } = resolveParams(doc.params), st = { bodies: [], sketches: {}, tools: {}, checks: [], note: null }, out = []; let last = t0;
  const num = v => { const n = evalExpr(v, vars); if (!(Math.abs(n) <= 1e4)) throw new Error(GROSS); return n; }, pos = v => { const n = num(v); if (!(n > 0)) throw new Error('Wert muss größer als 0 sein'); return n; };
  const c = { vars, num, pos, files, cnt: v => { const n = Math.round(num(v)); if (n < 1) throw new Error('Anzahl muss mindestens 1 sein'); return n; }, sk: id => { const s = st.sketches[id]; if (!s) throw new Error('Skizze wählen'); return s; }, body: id => { const b = st.bodies.find(x => x.id === id) || (!id && st.bodies[0]); if (!b) throw new Error('Körper wählen'); return b; } };
  const n = upto == null ? doc.features.length : upto;
  for (let i = 0; i < n; i++) {
    const f = doc.features[i]; if (f.sup) { out.push({ id: f.id, sup: 1 }); continue; }
    const t = performance.now(), m = stat.miss, snap = st.bodies.map(b => named(b.id, b.name, b)); st.note = null; st.handle = null; let err = null;
    try { (STEP[f.type] || library)(f, st, c); } catch (e) { err = nice(e); st.bodies = snap; }
    const now = performance.now(); out.push({ id: f.id, err, note: st.note, h: st.handle, ms: now - t, cached: stat.miss === m });
    if (now - last > 12) { await wait(); last = performance.now(); if (stale()) return null; }
  }
  for (const b of st.bodies) { const t = performance.now(), open = b.open; b.shape; if (open) { const o = out.find(x => x.id === b.v.items?.at(-1)?.fid); if (o) o.ms += performance.now() - t; } let q = b; while (q) { const e = failsOf(q); for (const k in e || {}) { const o = out.find(x => x.id === k); if (o) o.err = e[k]; } q = q.v?.base; } await wait(); if (stale()) return null; }
  trim(); return { checks: st.checks, bodies: st.bodies, sketches: st.sketches, features: out, vars, perr: errs, ms: performance.now() - t0, cache: cache.size };
}

/* ---------- Netze ---------- */
export const LOD = { grob: [0.35, 0.5], mittel: [0.1, 0.2], fein: [0.03, 0.12] };
/** Netz in typisierten Feldern, damit es ohne Kopie zum Hauptthread wandert */
export function meshOf(b, lod, dg) {
  const [t, a] = LOD[lod], tol = Math.min(t, Math.max(0.005, (dg || diag(qbox(b))) * t * 0.01 + t * 0.15));
  const m = b.shape.mesh({ tolerance: tol, angularTolerance: a }), e = b.shape.meshEdges({ tolerance: tol, angularTolerance: a });
  return { pos: Float32Array.from(m.vertices), nor: Float32Array.from(m.normals), idx: Uint32Array.from(m.triangles), fg: Uint32Array.from(m.faceGroups.flatMap(g => [g.start, g.count])), lin: Float32Array.from(e.lines), eg: Uint32Array.from(e.edgeGroups.flatMap(g => [g.start, g.count])), bb: qbox(b) };
}
/** Läuft nachträglich im Leerlauf: Schnitte finden, die gar kein Material treffen */
export function idleCheck({ base, tool }) { return memo('hit|' + base.key + '|' + tool.key, () => { if (nFaces(tool) > 60) return true; try { const r = base.shape.intersect(tool.shape, { simplify: false }), n = solidCount(r); r.delete(); return n > 0; } catch { return false; } }); }
export const count = b => memo('cnt|' + b.key, () => [b.shape.faces.length, b.shape.edges.length]);
export const info = b => ({ vol: volume(b), bb: bbox(b) });
/** Merkmale einer angeklickten Kante oder Fläche */
export function sigOf(b, kind, i) { const s = (kind === 'edge' ? edgeSigs : faceSigs)(b)[i]; if (!s) return null; const o = { ...s }; if (kind === 'edge' && s.t === 'CIRCLE') { const l = b.shape.edges, e = l[i], q = [0, .25, .5].map(u => tup(e.pointAt(u))); free(l); const A = V.sub(q[1], q[0]), B = V.sub(q[2], q[0]); const C = V.cross(A, B), ar = V.len(C); if (ar > 1e-12) o.r = V.len(A) * V.len(B) * V.len(V.sub(q[2], q[1])) / (2 * ar); } return o; }
export function measure(l) { const sh = l.map(({ b, kind, i }) => { if (kind === 'body') return b.shape.clone(); const a = kind === 'edge' ? b.shape.edges : b.shape.faces, s = a[i].clone(); free(a); return s; }); const d = R.measureDistanceBetween(sh[0], sh[1]); free(sh); return d; }
/** Umrisse der Skizzenfläche in Ebenenkoordinaten (Hilfslinien und Fangpunkte) */
export function outline(sk) { const f = sk.pl.face; if (!f) return []; const l = f.b.shape.faces, face = l[f.i], e = face.edges, o = e.map(x => { const n = x.geomType === 'LINE' ? 1 : 24, p = []; for (let i = 0; i <= n; i++) { const q = V.sub(tup(x.pointAt(i / n)), sk.pl.o); p.push([V.dot(q, sk.pl.x), V.dot(q, sk.pl.y)]); } return p; }); free(e); free(l); return o; }
/** Ansicht als Linienzeichnung mit verdeckten Kanten. d: zum Betrachter, x: nach rechts. Linien {v, t, p}, Kreise {c, r} */
export function project(list, d, x, hid) {
  const big = list.some(b => b.v && memo('last|' + b.key, () => meshOf(b, 'mittel').idx.length / 3) > 9000); if (big) return projectMesh(list.map(b => meshOf(b, 'mittel')), d, x, hid);
  const sh = list.length === 1 ? list[0].shape.clone() : R.makeCompound(list.map(b => b.shape.clone())), cam = new R.ProjectionCamera([0, 0, 0], d, x), q = R.makeProjectedEdges(sh, cam, hid !== false), out = [], seen = new Set();
  for (const [vis, l] of [[1, q.visible], [0, q.hidden]]) for (const e of l) { try {
    const t = e.geomType, P = u => { const p = e.pointAt(u); const r = [p.x, p.y]; p.delete(); return r; }; const a = P(0), b = P(1), L = e.length; if (L < 1e-4) continue; let o; if (t === 'LINE') o = { v: vis, t: 'L', p: [a, b] }; else { const m = P(.5), k = P(.25), dx = 2 * (a[0] * (k[1] - m[1]) + k[0] * (m[1] - a[1]) + m[0] * (a[1] - k[1])); const pts = Array.from({ length: 41 }, (_, i) => P(i / 40)); o = { v: vis, t: 'C', p: pts }; if (Math.abs(dx) > 1e-9) { const s = z => z[0] * z[0] + z[1] * z[1], c = [(s(a) * (k[1] - m[1]) + s(k) * (m[1] - a[1]) + s(m) * (a[1] - k[1])) / dx, (s(a) * (m[0] - k[0]) + s(k) * (a[0] - m[0]) + s(m) * (k[0] - a[0])) / dx], r = Math.hypot(a[0] - c[0], a[1] - c[1]); if (r < 1e5 && pts.every(z => Math.abs(Math.hypot(z[0] - c[0], z[1] - c[1]) - r) < 1e-3 * Math.max(1, r))) { o.c = c; o.r = r; o.full = Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4 || L > 2 * Math.PI * r * .999; o.sw = L / r; } } }
    const key = [a, b].map(z => z.map(w => w.toFixed(3)).join()).sort().join('|') + '|' + L.toFixed(3) + (o.p.length > 2 ? o.p[20].map(w => w.toFixed(2)).join() : ''); if (seen.has(key)) continue; seen.add(key); out.push(o); } catch { } finally { e.delete?.(); } }
  sh.delete(); return out;
}
export function exportStep(bodies) { const b = R.exportSTEP(bodies.map(x => ({ shape: x.shape.clone(), name: x.name, color: '#8899aa' }))); return b; }
export async function readStep(id, buf) { const s = await R.importSTEP(new Blob([buf])); if (!solidCount(s)) throw new Error('Die STEP-Datei enthält keinen Volumenkörper'); files.set(id, s); }
export const boot = async (init, wasm, fonts) => { const oc = await init({ instantiateWasm(imp, ok) { wasm(imp).then(r => ok(r.instance, r.module)); return {}; }, print() { }, printErr() { } }); R.setOC(oc); for (const [n, b] of fonts) await R.loadFont(b, n); };
