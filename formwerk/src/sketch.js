// Skizzen: Daten, Zwangsbedingungs-Löser und Profil-Erkennung. Läuft im Hauptthread (Ziehen) und im Worker (Neuaufbau).
import { evalExpr } from './expr.js';

/* Aufbau einer Skizze
   pts : { id: [x, y] }            Punkt "o" ist der feste Ursprung
   ents: [{id, t:'line',a,b,k?}, {id,t:'circle',c,r,k?}, {id,t:'arc',c,a,b,k?}]   Bogen läuft gegen den Uhrzeigersinn von a nach b, k = Hilfslinie
   cons: [{id, t, a, b, c, v}]     v ist ein Ausdruck, die Achsen heißen "X" und "Y" */
export const emptySketch = () => ({ pts: { o: [0, 0] }, ents: [], cons: [], n: 1 });
export const newId = (s, p) => p + (s.n++);

const TAU = Math.PI * 2;
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Alles, was für eine Lösung nachgeschlagen wird */
function index(s) { const e = new Map(); for (const x of s.ents) e.set(x.id, x); return e; }
const AX = { X: [[0, 0], [1, 0]], Y: [[0, 0], [0, 1]] };

/**
 * Residuen einer Bedingung. get.p(id) liefert den Punkt, get.l(id) die Linie [p,q], get.r(id) den Radius.
 * Alle Residuen sind in mm (Winkel werden mit der Linienlänge gewichtet), damit eine gemeinsame Toleranz passt.
 */
function residual(c, g, out) {
  const len = l => Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) || 1e-9;
  const side = (p, l) => ((l[1][0] - l[0][0]) * (p[1] - l[0][1]) - (l[1][1] - l[0][1]) * (p[0] - l[0][0])) / len(l);
  switch (c.t) {
    case 'hor': { const [p, q] = c.b ? [g.p(c.a), g.p(c.b)] : g.l(c.a); out.push(p[1] - q[1]); break; }
    case 'ver': { const [p, q] = c.b ? [g.p(c.a), g.p(c.b)] : g.l(c.a); out.push(p[0] - q[0]); break; }
    case 'dist': out.push(dist(g.p(c.a), g.p(c.b)) - c.val); break;
    case 'hd': out.push(g.p(c.b)[0] - g.p(c.a)[0] - c.sg * c.val); break;
    case 'vd': out.push(g.p(c.b)[1] - g.p(c.a)[1] - c.sg * c.val); break;
    case 'pld': out.push(side(g.p(c.a), g.l(c.b)) - c.sg * c.val); break;
    case 'len': { const l = g.l(c.a); out.push(len(l) - c.val); break; }
    case 'rad': out.push(g.r(c.a) - c.val); break;
    case 'alen': { const z = g.c(c.a), [p, q] = g.ab(c.a), a = Math.atan2(p[1] - z[1], p[0] - z[0]); let w = Math.atan2(q[1] - z[1], q[0] - z[0]) - a; while (w <= 1e-9) w += TAU; out.push(w * g.r(c.a) - c.val); break; }
    case 'dia': out.push(g.r(c.a) * 2 - c.val); break;
    case 'ang': {
      const u = g.l(c.a), v = g.l(c.b), lu = len(u), lv = len(v);
      let d = Math.atan2(v[1][1] - v[0][1], v[1][0] - v[0][0]) - Math.atan2(u[1][1] - u[0][1], u[1][0] - u[0][0]) - c.sg * c.val * Math.PI / 180 - (c.fl ? Math.PI : 0);
      d -= Math.round(d / TAU) * TAU; out.push(d * Math.min(lu, lv, 100)); break;
    }
    case 'par': case 'perp': {
      const u = g.l(c.a), v = g.l(c.b), lu = len(u), lv = len(v), ux = u[1][0] - u[0][0], uy = u[1][1] - u[0][1], vx = v[1][0] - v[0][0], vy = v[1][1] - v[0][1];
      out.push((c.t === 'par' ? ux * vy - uy * vx : ux * vx + uy * vy) / Math.max(lu, lv)); break;
    }
    case 'eq': g.isLine(c.a) ? out.push(len(g.l(c.a)) - len(g.l(c.b))) : out.push(g.r(c.a) - g.r(c.b)); break;
    case 'tan': {
      if (c.sp) { // Berührpunkt ist ein gemeinsamer Endpunkt: dort steht der Radius senkrecht (gut lösbar, anders als „Abstand = Radius“)
        const p = g.p(c.sp), z = g.c(c.b), rx = p[0] - z[0], ry = p[1] - z[1]; let ux, uy; if (g.isLine(c.a)) { const l = g.l(c.a), L = len(l); ux = (l[1][0] - l[0][0]) / L; uy = (l[1][1] - l[0][1]) / L; out.push(rx * ux + ry * uy); } else { const y = g.c(c.a); ux = p[0] - y[0]; uy = p[1] - y[1]; out.push((ux * ry - uy * rx) / (Math.hypot(ux, uy) || 1)); } break;
      }
      if (g.isLine(c.a)) out.push(Math.abs(side(g.c(c.b), g.l(c.a))) - g.r(c.b));
      else { const d = dist(g.c(c.a), g.c(c.b)); out.push(c.sg < 0 ? d - Math.abs(g.r(c.a) - g.r(c.b)) : d - g.r(c.a) - g.r(c.b)); } break;
    }
    case 'onl': out.push(side(g.p(c.a), g.l(c.b))); break;
    case 'onc': out.push(dist(g.p(c.a), g.c(c.b)) - g.r(c.b)); break;
    case 'mid': { const p = g.p(c.a), l = g.l(c.b); out.push(p[0] * 2 - l[0][0] - l[1][0], p[1] * 2 - l[0][1] - l[1][1]); break; }
    case 'co': { const p = g.p(c.a), q = g.p(c.b); out.push(p[0] - q[0], p[1] - q[1]); break; }
    case 'sym': {
      const p = g.p(c.a), q = g.p(c.b), l = g.l(c.c), L = len(l), ux = (l[1][0] - l[0][0]) / L, uy = (l[1][1] - l[0][1]) / L;
      out.push(side([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l)); if (!c.h) out.push((q[0] - p[0]) * ux + (q[1] - p[1]) * uy); break; // h: nur mittig, Höhe schon anders bestimmt
    }
    case 'fix': { const p = g.p(c.a); out.push(p[0] - c.x, p[1] - c.y); break; }
    case '_arc': out.push(dist(g.p(c.c), g.p(c.a)) - dist(g.p(c.c), g.p(c.b))); break;
    case '_drag': { const p = g.p(c.a); out.push((p[0] - c.x) * c.w, (p[1] - c.y) * c.w); break; }
  }
}
export const DIMS = new Set(['dist', 'hd', 'vd', 'pld', 'len', 'rad', 'dia', 'ang', 'alen']);

/** Punkt- und Radiusvariablen, die eine Bedingung berührt (für eine dünn besetzte Ableitung) */
function touches(c, ents) {
  const v = [], add = id => { if (id == null || AX[id]) return; const e = ents.get(id); if (!e) { v.push('p' + id); return; } if (e.t === 'line') v.push('p' + e.a, 'p' + e.b); else if (e.t === 'circle') v.push('p' + e.c, 'r' + id); else v.push('p' + e.c, 'p' + e.a, 'p' + e.b); };
  add(c.a); add(c.b); add(c.c); return [...new Set(v)];
}

/**
 * Löst die Skizze (Levenberg-Marquardt auf den Normalgleichungen) und ändert s direkt.
 * opt.drag = {id,x,y}: Punkt wird weich zum Zeiger gezogen. opt.analyse: Freiheitsgrade bestimmen.
 */
export function solve(s, vars = {}, opt = {}) {
  const ents = index(s), errs = {}, cons = [], here = q => q == null || AX[q] || ents.has(q) || s.pts[q];
  for (const c of s.cons) {
    if (!here(c.a) || !here(c.b) || !here(c.c)) continue;
    if (c.ref) continue; // Bezugsmaße zeigen nur an
    if (DIMS.has(c.t)) { try { cons.push({ ...c, val: evalExpr(c.v, vars), sg: c.sg || 1 }); } catch (e) { errs[c.id] = e.message; } }
    else if (c.t === 'tan' && !AX[c.a]) { const a = ents.get(c.a), b = ents.get(c.b), sp = a && b && a.t !== 'circle' && b.t === 'arc' && [a.a, a.b].find(q => q === b.a || q === b.b); cons.push(sp ? { ...c, sp } : c); }
    else cons.push(c);
  }
  for (const e of s.ents) if (e.t === 'arc') cons.push({ t: '_arc', a: e.a, b: e.b, c: e.c, _arc: 1 });
  if (opt.drag) { // beim Ziehen nur rechnen, was mit dem gezogenen Punkt zusammenhängt
    const T = cons.map(c => touches(c, ents)), near = new Set([].concat(opt.drag).map(d => 'p' + d.id)), keep = new Set(); for (let go = true; go;) { go = false; T.forEach((l, i) => { if (!keep.has(i) && l.some(k => near.has(k))) { keep.add(i); for (const k of l) near.add(k); go = true; } }); } const k = cons.filter((_, i) => keep.has(i)); cons.length = 0; cons.push(...k);
  }
  const hard = cons.length;
  if (opt.drag) for (const d of [].concat(opt.drag)) cons.push({ t: '_drag', a: d.id, x: d.x, y: d.y, w: 0.02 });
  // Nur Punkte und Kreise, die eine Bedingung berührt, sind Variablen
  const slot = new Map(), x = [];
  const tl = cons.map(c => touches(c, ents));
  for (const l of tl) for (const k of l) if (!slot.has(k) && k !== 'po') {
    slot.set(k, x.length); const id = k.slice(1);
    if (k[0] === 'p') x.push(s.pts[id][0], s.pts[id][1]); else x.push(ents.get(id).r);
  }
  const n = x.length;
  if (opt.drag) for (const d of [].concat(opt.drag)) { const i = slot.get('p' + d.id); if (i !== undefined) { x[i] = d.x; x[i + 1] = d.y; } }
  const P = id => { const i = slot.get('p' + id); return i === undefined ? s.pts[id] : [x[i], x[i + 1]]; };
  const g = {
    p: P, isLine: id => !!AX[id] || ents.get(id).t === 'line',
    l: id => { if (AX[id]) return AX[id]; const e = ents.get(id); return [P(e.a), P(e.b)]; },
    c: id => P(ents.get(id).c), ab: id => { const e = ents.get(id); return [P(e.a), P(e.b)]; },
    r: id => { const e = ents.get(id); if (e.t === 'arc') return dist(P(e.c), P(e.a)); const i = slot.get('r' + id); return i === undefined ? e.r : x[i]; },
  };
  // je Bedingung die Spalten
  const cols = tl.map(l => { const o = []; for (const k of l) { const i = slot.get(k); if (i === undefined) continue; o.push(i); if (k[0] === 'p') o.push(i + 1); } return o; });
  const evalAll = () => { const r = []; const at = []; for (const c of cons) { at.push(r.length); residual(c, g, r); } at.push(r.length); return { r, at }; };
  const jac = (r, at) => { // Zeilen als [cols, werte]
    const rows = new Array(r.length); const h = 1e-6;
    for (let k = 0; k < cons.length; k++) {
      const m = at[k + 1] - at[k], cl = cols[k]; for (let q = 0; q < m; q++) rows[at[k] + q] = [cl, new Float64Array(cl.length)];
      for (let j = 0; j < cl.length; j++) {
        const o = x[cl[j]], a = [], b = []; x[cl[j]] = o + h; residual(cons[k], g, a); x[cl[j]] = o - h; residual(cons[k], g, b); x[cl[j]] = o;
        for (let q = 0; q < m; q++) rows[at[k] + q][1][j] = (a[q] - b[q]) / (2 * h);
      }
    }
    return rows;
  };
  const sq = r => { let t = 0; for (const v of r) t += v * v; return t; };
  let { r, at } = evalAll(), f = sq(r), lam = 1e-6, it = 0, rows = null;
  const max = opt.iter || 60;
  if (n) for (; it < max && f > 1e-26; it++) {
    rows = jac(r, at);
    const A = new Float64Array(n * n), b = new Float64Array(n);
    for (let i = 0; i < rows.length; i++) { const [cl, w] = rows[i]; for (let u = 0; u < cl.length; u++) { if (!w[u]) continue; const cu = cl[u]; b[cu] -= w[u] * r[i]; for (let v = 0; v < cl.length; v++) A[cu * n + cl[v]] += w[u] * w[v]; } }
    let ok = false; const f0 = f;
    for (let tr = 0; tr < 9; tr++) {
      const d = cholSolve(A, b, n, lam);
      if (d) {
        const old = x.slice(); for (let i = 0; i < n; i++) x[i] += d[i];
        const e = evalAll(), f1 = sq(e.r);
        if (f1 < f) { f = f1; r = e.r; at = e.at; lam = Math.max(lam * 0.1, 1e-12); ok = true; break; }
        for (let i = 0; i < n; i++) x[i] = old[i];
      }
      lam = Math.max(lam * 10, 1e-9);
    }
    if (!ok || f > f0 * 0.5 && f < 1e-18) break;
    if (opt.drag && f0 - f < 1e-9 * f0) break;
  }
  // zurückschreiben
  let hardErr = 0; const bad = [];
  for (let k = 0; k < hard; k++) { let e = 0; for (let q = at[k]; q < at[k + 1]; q++) e = Math.max(e, Math.abs(r[q])); hardErr = Math.max(hardErr, e); if (e > 1e-4 && cons[k].id) bad.push(cons[k].id); }
  const ok = hardErr < (opt.drag ? 0.05 : 1e-4) && !Object.keys(errs).length;
  if (hardErr < 0.05 || opt.force) for (const [k, i] of slot) { const id = k.slice(1); if (k[0] === 'p') s.pts[id] = [x[i], x[i + 1]]; else ents.get(id).r = Math.abs(x[i]); }
  const res = { ok, bad, errs, it, err: hardErr };
  if (opt.analyse) Object.assign(res, analyse(s, slot, n, n ? jac(r, at).slice(0, at[hard]) : []));
  return res;
}

/** Schneller Unabhängigkeitstest für erfüllte Bedingungen: trägt eine neue Bedingung wirklich etwas bei? Hält dazu eine orthogonale Basis ihrer Ableitungen */
export function ranker(s, vars = {}) {
  const ents = index(s), P = id => id === 'o' ? [0, 0] : s.pts[id], col = new Map(); let n = 0; for (const k in s.pts) if (k !== 'o') { col.set('p' + k, n); n += 2; } for (const e of s.ents) if (e.t === 'circle') col.set('r' + e.id, n++);
  const L = id => AX[id] || (e => [P(e.a), P(e.b)])(ents.get(id)), g = { p: P, isLine: id => !!AX[id] || ents.get(id).t === 'line', l: L, c: id => P(ents.get(id).c), ab: id => { const e = ents.get(id); return [P(e.a), P(e.b)]; }, r: id => { const e = ents.get(id); return e.t === 'arc' ? dist(P(e.c), P(e.a)) : e.r; } }, B = [];
  const full = c => { if (DIMS.has(c.t)) { let val = 0; try { val = evalExpr(c.v, vars); } catch { } return { ...c, val, sg: c.sg || 1 }; } if (c.t === 'tan' && !AX[c.a]) { const a = ents.get(c.a), b = ents.get(c.b), sp = a && b && a.t !== 'circle' && b.t === 'arc' && [a.a, a.b].find(q => q === b.a || q === b.b); return sp ? { ...c, sp } : c; } return c; };
  const rows = c0 => { const c = full(c0), h = 1e-6, r0 = []; residual(c, g, r0); const R = r0.map(() => new Float64Array(n)); for (const k of touches(c, ents)) { const i = col.get(k); if (i === undefined) continue; const id = k.slice(1), put = (j, get, set) => { const o = get(), a = [], b = []; set(o + h); residual(c, g, a); set(o - h); residual(c, g, b); set(o); for (let q = 0; q < R.length; q++) R[q][i + j] += (a[q] - b[q]) / (2 * h); }; if (k[0] === 'r') { const e = ents.get(id); put(0, () => e.r, v => { e.r = v; }); } else for (const j of [0, 1]) put(j, () => s.pts[id][j], v => { s.pts[id][j] = v; }); } return R; };
  const red = v => { const l0 = Math.hypot(...v); if (l0 < 1e-9) return null; for (let pass = 0; pass < 2; pass++) for (const b of B) { let d = 0; for (let i = 0; i < n; i++) d += b[i] * v[i]; if (d) for (let i = 0; i < n; i++) v[i] -= d * b[i]; } const l = Math.hypot(...v); if (l < 1e-5 * l0) return null; for (let i = 0; i < n; i++) v[i] /= l; return v; };
  const add = (c, strict) => { const k = B.length; let miss = 0; for (const r of rows(c)) { const v = red(r); v ? B.push(v) : miss++; } const gain = B.length - k; if (strict && (miss || !gain)) { B.length = k; return 0; } return gain; };
  for (const e of s.ents) if (e.t === 'arc') add({ t: '_arc', a: e.a, b: e.b, c: e.c }); const here = q => q == null || AX[q] || ents.has(q) || s.pts[q] || q === 'o'; for (const c of s.cons) if (!c.ref && here(c.a) && here(c.b) && here(c.c)) add(c);
  return { add: c => add(c, true), get free() { return n - B.length; } };
}

function cholSolve(A, b, n, lam) {
  const L = new Float64Array(n * n), y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const Li = i * n;
    for (let j = 0; j <= i; j++) {
      const Lj = j * n; let v = A[Li + j]; if (i === j) v += lam * (1 + v) + 1e-10;
      for (let k = 0; k < j; k++) v -= L[Li + k] * L[Lj + k];
      if (i === j) { if (!(v > 0)) return null; L[Li + i] = Math.sqrt(v); } else L[Li + j] = v / L[Lj + j];
    }
    let v = b[i]; for (let k = 0; k < i; k++) v -= L[Li + k] * y[k]; y[i] = v / L[Li + i];
  }
  for (let i = n - 1; i >= 0; i--) { let v = y[i]; for (let k = i + 1; k < n; k++) v -= L[k * n + i] * y[k]; y[i] = v / L[i * n + i]; }
  return y;
}

/** Freiheitsgrade und welche Punkte voll bestimmt sind (reduzierte Zeilenstufenform) */
function analyse(s, slot, n, rows) {
  const M = rows.map(([c, w]) => { const r = new Float64Array(n); c.forEach((k, i) => { r[k] += w[i]; }); return r; });
  let rank = 0; const piv = [];
  for (let c = 0; c < n && rank < M.length; c++) {
    let b = rank; for (let i = rank + 1; i < M.length; i++) if (Math.abs(M[i][c]) > Math.abs(M[b][c])) b = i;
    if (Math.abs(M[b][c]) < 1e-5) continue;
    [M[b], M[rank]] = [M[rank], M[b]]; const p = M[rank], d = p[c]; for (let k = c; k < n; k++) p[k] /= d;
    for (let i = 0; i < M.length; i++) if (i !== rank) { const q = M[i][c]; if (q) for (let k = c; k < n; k++) M[i][k] -= q * p[k]; }
    piv.push(c); rank++;
  }
  const isP = new Set(piv), det = new Set();
  piv.forEach((c, i) => { let free = false; for (let k = 0; k < n; k++) if (!isP.has(k) && Math.abs(M[i][k]) > 1e-5) { free = true; break; } if (!free) det.add(c); });
  const defined = new Set(['o']); let dof = n - rank;
  for (const [k, i] of slot) if (k[0] === 'p' ? det.has(i) && det.has(i + 1) : det.has(i)) defined.add(k[0] === 'p' ? k.slice(1) : k);
  const used = new Set(); for (const e of s.ents) for (const q of [e.a, e.b, e.c]) if (q) used.add(q);
  for (const id in s.pts) if (id !== 'o' && !slot.has('p' + id)) dof += 2;
  for (const e of s.ents) if (e.t === 'circle' && !slot.has('r' + e.id)) dof += 1;
  return { dof, defined, redundant: rows.length - rank };
}

/* ---------- Geometrie-Helfer ---------- */
export const ang = (c, p) => Math.atan2(p[1] - c[1], p[0] - c[0]);
export function arcSweep(s, e) { const a = ang(s.pts[e.c], s.pts[e.a]); let w = ang(s.pts[e.c], s.pts[e.b]) - a; while (w <= 1e-9) w += TAU; return [a, w]; }
export const radius = (s, e) => e.t === 'circle' ? e.r : dist(s.pts[e.c], s.pts[e.a]);
export function polyOf(s, e, step = 0.15) {
  if (e.t === 'line') return [s.pts[e.a], s.pts[e.b]];
  const c = s.pts[e.c], r = radius(s, e); let a = 0, w = TAU; if (e.t === 'arc') [a, w] = arcSweep(s, e);
  const n = Math.max(3, Math.ceil(w / step)), o = []; for (let i = 0; i <= n; i++) o.push([c[0] + r * Math.cos(a + w * i / n), c[1] + r * Math.sin(a + w * i / n)]); return o;
}
export function inPoly(p, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
export function polyLen(s, e) { if (e.t === 'line') return dist(s.pts[e.a], s.pts[e.b]); const r = radius(s, e); return e.t === 'circle' ? TAU * r : arcSweep(s, e)[1] * r; }

/* ---------- Schnittpunkte ---------- */
const EPS = 1e-5;
/** Schnittpunkte zweier Elemente (Linie, Bogen, Kreis); Berührungen zählen einmal */
function meet(s, A, B) {
  const on = (e, p) => { if (e.t === 'circle') return true; if (e.t === 'line') { const a = s.pts[e.a], b = s.pts[e.b], L = dist(a, b); const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L; return t > -EPS && t < L + EPS; } const [a, w] = arcSweep(s, e), r = radius(s, e); let d = ang(s.pts[e.c], p) - a; d -= Math.floor(d / TAU) * TAU; return d < w + EPS / r || d > TAU - EPS / r; };
  let o = [];
  if (A.t === 'line' && B.t === 'line') { const a = s.pts[A.a], b = s.pts[A.b], c = s.pts[B.a], d = s.pts[B.b], x = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(x) < 1e-9 * dist(a, b) * dist(c, d)) return []; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / x; o = [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]]; }
  else if (A.t === 'line' || B.t === 'line') { const l = A.t === 'line' ? A : B, k = l === A ? B : A, a = s.pts[l.a], b = s.pts[l.b], c = s.pts[k.c], r = radius(s, k), L = dist(a, b) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, t = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy, f = [a[0] + ux * t, a[1] + uy * t], h = dist(f, c); if (Math.abs(h - r) < 1e-6) o = [f]; else if (h < r) { const q = Math.sqrt(r * r - h * h); o = [[f[0] + ux * q, f[1] + uy * q], [f[0] - ux * q, f[1] - uy * q]]; } }
  else { const c = s.pts[A.c], d = s.pts[B.c], r = radius(s, A), q = radius(s, B), D = dist(c, d); if (D < 1e-9) return []; const ux = (d[0] - c[0]) / D, uy = (d[1] - c[1]) / D; if (Math.abs(D - r - q) < 1e-6 || Math.abs(D - Math.abs(r - q)) < 1e-6) { const k = Math.abs(D - r - q) < 1e-6 || r > q ? r : -r; o = [[c[0] + ux * k, c[1] + uy * k]]; } else if (D < r + q && D > Math.abs(r - q)) { const x = (D * D + r * r - q * q) / (2 * D), y = Math.sqrt(Math.max(0, r * r - x * x)); o = [[c[0] + ux * x - uy * y, c[1] + uy * x + ux * y], [c[0] + ux * x + uy * y, c[1] + uy * x - ux * y]]; } }
  return o.filter(p => on(A, p) && on(B, p));
}
const ends = e => e.t === 'circle' ? [] : [e.a, e.b];
const boxOf = (s, e) => { if (e.t === 'line') { const a = s.pts[e.a], b = s.pts[e.b]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; } const c = s.pts[e.c], r = radius(s, e); return [c[0] - r, c[1] - r, c[0] + r, c[1] + r]; };
/** Lage eines Punktes entlang eines Elements: 0…1 bei Linien, Winkel ab Bogenanfang sonst */
const along = (s, e, p) => { if (e.t === 'line') { const a = s.pts[e.a], b = s.pts[e.b], L = dist(a, b); return ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L); } const a0 = e.t === 'circle' ? 0 : arcSweep(s, e)[0]; let d = ang(s.pts[e.c], p) - a0; d -= Math.floor(d / TAU) * TAU; return d; };
/** Alle inneren Teilungspunkte eines Elements: [{t, p, by}] nach Lage sortiert */
export function cutsOn(s, e, list) {
  const o = [], b = boxOf(s, e), w = e.t === 'line' ? 1 : e.t === 'circle' ? TAU : arcSweep(s, e)[1], size = e.t === 'line' ? dist(s.pts[e.a], s.pts[e.b]) : radius(s, e);
  for (const f of list) {
    if (f === e) continue; const c = boxOf(s, f); if (c[0] > b[2] + EPS || c[2] < b[0] - EPS || c[1] > b[3] + EPS || c[3] < b[1] - EPS) continue;
    const near = []; for (const p of ends(e)) for (const q of ends(f)) if (dist(s.pts[p], s.pts[q]) < EPS) near.push(s.pts[p]);
    for (const p of meet(s, e, f)) { if (near.some(q => dist(q, p) < 1e-3)) continue; let t = along(s, e, p); const end = e.t === 'circle' ? false : Math.min(t, Math.abs(w - t), e.t === 'line' ? 1 : TAU - t) * size < EPS; if (end || o.some(x => dist(x.p, p) < EPS)) continue; const hit = ends(f).find(q => dist(s.pts[q], p) < EPS); o.push({ t, p: hit ? s.pts[hit] : p, by: f.id, id: hit }); }
  }
  return o.sort((x, y) => x.t - y.t);
}
/** Zerlegt sich kreuzende Konturen in Teilstücke und legt deckungsgleiche Punkte zusammen. Das Original bleibt unberührt. */
export function split(s) {
  const L = s.ents.filter(e => !e.k && (e.t === 'circle' ? e.r > 1e-6 : e.a !== e.b || e.t === 'arc')), pts = {}, reg = [], out = { pts, ents: [] }; let n = 0;
  const id = (p, want) => { for (const q of reg) if (Math.abs(q.p[0] - p[0]) < EPS && Math.abs(q.p[1] - p[1]) < EPS) return q.id; const k = want || '~' + n++; reg.push({ p, id: k }); pts[k] = p; return k; }, seen = new Set();
  for (const e of L) for (const q of ends(e)) id(s.pts[q], q);
  const add = (e, o, a, b) => { const m = e.t === 'line' ? '' : [Math.round(s.pts[e.c][0] * 1e4), Math.round(s.pts[e.c][1] * 1e4)].join(), k = e.t === 'line' ? [a, b].sort().join('|') : a + '|' + b + '|' + m; if (a === b && e.t === 'line' || seen.has(k)) return; seen.add(k); out.ents.push({ ...o, a, b, src: e.id }); };
  for (const e of L) {
    if (e.t !== 'line') pts[e.c + '^'] = s.pts[e.c]; let c = cutsOn(s, e, L);
    if (e.t === 'circle') { if (!c.length) { out.ents.push({ id: e.id, t: 'circle', c: e.c + '^', r: e.r, src: e.id }); continue; } if (c.length === 1) { const z = s.pts[e.c], q = c[0].p; c.push({ t: c[0].t + Math.PI, p: [2 * z[0] - q[0], 2 * z[1] - q[1]] }); } const k = c.map(x => id(x.p, x.id)); k.forEach((a, i) => add(e, { id: e.id + '/' + i, t: 'arc', c: e.c + '^' }, a, k[(i + 1) % k.length])); continue; }
    const k = [id(s.pts[e.a]), ...c.map(x => id(x.p, x.id)), id(s.pts[e.b])]; for (let i = 0; i + 1 < k.length; i++) add(e, e.t === 'line' ? { id: c.length ? e.id + '/' + i : e.id, t: 'line' } : { id: c.length ? e.id + '/' + i : e.id, t: 'arc', c: e.c + '^' }, k[i], k[i + 1]);
  }
  return out;
}
/** Stutzen: entfernt das Stück eines Elements zwischen den benachbarten Schnittpunkten */
export function trim(s, e, at) {
  const c = cutsOn(s, e, s.ents.filter(x => !x.k)), t = along(s, e, at), P = x => { if (x.id) return x.id; const id = newId(s, 'p'); s.pts[id] = x.p.slice(); const l = s.ents.find(q => q.id === x.by); s.cons.push({ id: newId(s, 'k'), t: l.t === 'line' ? 'onl' : 'onc', a: id, b: x.by }); return id; };
  if (!c.length || e.t === 'circle' && c.length < 2) { removeEnts(s, [e.id]); return; }
  if (e.t === 'circle') { let i = c.findIndex(x => x.t > t); if (i < 0) i = 0; const a = P(c[i]), b = P(c[(i - 1 + c.length) % c.length]); delete e.r; e.t = 'arc'; e.a = a; e.b = b; return; }
  const lo = c.filter(x => x.t < t).pop(), hi = c.find(x => x.t > t), A = e.a, B = e.b; s.cons = s.cons.filter(q => !(q.a === e.id && q.t === 'len' || (q.t === 'eq' && e.t === 'line' || q.t === 'mid') && (q.a === e.id || q.b === e.id)));
  const gone = q => { if (q !== 'o' && !s.ents.some(x => x.a === q || x.b === q || x.c === q)) { delete s.pts[q]; s.cons = s.cons.filter(x => x.a !== q && x.b !== q && x.c !== q); } };
  if (lo && hi) { const p = P(lo), q = P(hi), n = { ...e, id: newId(s, 'e'), a: q, b: B }; e.b = p; s.ents.push(n); s.cons.push(e.t === 'line' ? { id: newId(s, 'k'), t: 'onl', a: q, b: e.id } : { id: newId(s, 'k'), t: 'eq', a: e.id, b: n.id }); if (e.t === 'line') s.cons.push({ id: newId(s, 'k'), t: 'par', a: e.id, b: n.id }); }
  else if (lo) { e.b = P(lo); gone(B); } else { e.a = P(hi); gone(A); }
}

/** Ein Punkt sicher im Inneren einer Fläche mit Löchern (Scanlinie) */
function inner(poly, holes) {
  let y0 = 1e99, y1 = -1e99; for (const p of poly) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  let best = null, bw = -1;
  for (const f of [0.5, 0.37, 0.63, 0.21, 0.79, 0.08, 0.92]) {
    const y = y0 + (y1 - y0) * f, xs = [];
    for (const q of [poly, ...holes]) for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i], b = q[j]; if ((a[1] > y) !== (b[1] > y)) xs.push((b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]); }
    xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > bw) { bw = xs[i + 1] - xs[i]; best = [(xs[i] + xs[i + 1]) / 2, y]; }
  }
  return best || poly[0];
}

/**
 * Geschlossene Bereiche. Linien und Bögen, die sich Punkte teilen, bilden einen planaren Graphen; daraus werden alle kleinsten Flächen gelesen.
 * Ergebnis: [{outer:[{e,rev}], holes:[[{e,rev}]], poly, area, seed, depth, on}], on = Standardauswahl (Ringe mit Löchern).
 */
export function regions(orig) {
  const s = split(orig);
  const loops = []; // {segs, poly, comp}
  let ed = s.ents.filter(e => !e.k && (e.t === 'line' ? e.a !== e.b : e.t === 'arc'));
  for (let ch = true; ch;) { const deg = {}; for (const e of ed) { deg[e.a] = (deg[e.a] || 0) + 1; deg[e.b] = (deg[e.b] || 0) + 1; } const k = ed.filter(e => deg[e.a] > 1 && deg[e.b] > 1); ch = k.length !== ed.length; ed = k; }
  const he = []; // Halbkanten
  ed.forEach((e, i) => {
    for (const rev of [false, true]) {
      const from = rev ? e.b : e.a, to = rev ? e.a : e.b; let th;
      if (e.t === 'line') th = ang(s.pts[from], s.pts[to]); else { const c = s.pts[e.c]; th = ang(c, s.pts[from]) + (rev ? -1 : 1) * Math.PI / 2; }
      // kleiner Schritt entlang der Kurve trennt tangentiale Übergänge
      const pl = polyOf(s, e); const q = rev ? pl[pl.length - 2] : pl[1]; const t2 = ang(s.pts[from], q); let dd = t2 - th; dd -= Math.round(dd / TAU) * TAU;
      he.push({ e, rev, from, to, th: th + dd * 0.01, i: i * 2 + (rev ? 1 : 0) });
    }
  });
  const byV = {}; for (const h of he) { h.th = ((h.th % TAU) + TAU) % TAU; (byV[h.from] ||= []).push(h); }
  for (const v in byV) byV[v].sort((a, b) => a.th - b.th).forEach((h, i, l) => { h.k = i; h.l = l; });
  const seen = new Set();
  for (const h0 of he) {
    if (seen.has(h0.i)) continue; const segs = []; let h = h0;
    while (!seen.has(h.i)) { seen.add(h.i); segs.push({ e: h.e, rev: h.rev }); const tw = he[h.i ^ 1]; h = tw.l[(tw.k - 1 + tw.l.length) % tw.l.length]; }
    const poly = []; for (const g of segs) { const p = polyOf(s, g.e); if (g.rev) p.reverse(); poly.push(...p.slice(0, -1)); }
    const a = area(poly); if (Math.abs(a) > 1e-6) loops.push({ segs, poly, a });
  }
  for (const e of s.ents) if (e.t === 'circle' && !e.k && e.r > 1e-6) { const poly = polyOf(s, e).slice(0, -1); loops.push({ segs: [{ e, rev: false }], poly, a: area(poly), circ: 1 }, { segs: [{ e, rev: true }], poly: poly.slice().reverse(), a: -area(poly), circ: 1 }); }
  const faces = loops.filter(l => l.a > 0), outs = loops.filter(l => l.a < 0); // outs = Außenrand je Zusammenhangskomponente
  const eids = l => new Set(l.segs.map(g => g.e.id));
  for (const o of outs) { // kleinste Fläche, in der die ganze Komponente liegt
    const ids = eids(o); o.ids = ids; let par = null;
    for (const f of faces) if (f.a > -o.a + 1e-9 && !f.segs.some(g => ids.has(g.e.id)) && o.poly.every((p, i) => i % 3 || inPoly(p, f.poly))) if (!par || f.a < par.a) par = f;
    o.par = par; if (par) (par.h ||= []).push(o);
  }
  // Tiefe: wie viele Komponenten umschließen diese Fläche
  const compOf = f => outs.find(o => f.segs.some(g => o.ids.has(g.e.id))) || (p => outs.reduce((m, o) => -o.a >= f.a - 1e-9 && inPoly(p, o.poly) && (!m || o.a > m.a) ? o : m, null))(inner(f.poly, []));
  const depth = f => { let d = 0, c = compOf(f); while (c && c.par) { d++; c = compOf(c.par); if (d > 50) break; } return d; };
  const res = faces.map(f => { const h = f.h || [], d = depth(f), seed = inner(f.poly, h.map(o => o.poly)); return { outer: f.segs, holes: h.map(o => o.segs), poly: f.poly, holePolys: h.map(o => o.poly), area: f.a + h.reduce((t, o) => t + o.a, 0), seed, depth: d, on: d % 2 === 0 }; });
  res.sk = s; return res; // res.sk: zerlegte Skizze, auf die sich outer und holes beziehen
}
/** Offene oder geschlossene Kette als Pfad (für Sweep) */
export function chain(s) {
  const ed = s.ents.filter(e => !e.k); if (!ed.length) return null;
  if (ed.length === 1 && ed[0].t === 'circle') return [{ e: ed[0], rev: false }];
  const l = ed.filter(e => e.t !== 'circle'), deg = {}; for (const e of l) for (const q of [e.a, e.b]) (deg[q] ||= []).push(e);
  let at = Object.keys(deg).find(k => deg[k].length === 1) || l[0].a; const used = new Set(), out = [];
  for (;;) { const e = (deg[at] || []).find(x => !used.has(x.id)); if (!e) break; used.add(e.id); const rev = e.b === at; out.push({ e, rev }); at = rev ? e.a : e.b; }
  return out;
}
/** Freistehende Punkte: Bohrpositionen */
export function loosePoints(s) { const u = new Set(['o', ...(s.vp || [])]); for (const e of s.ents) for (const q of [e.a, e.b, e.c]) if (q) u.add(q); return Object.keys(s.pts).filter(k => !u.has(k)).map(k => s.pts[k]); }
/** Entfernt Elemente samt verwaister Punkte und Bedingungen */
export function removeEnts(s, ids) {
  const del = new Set(ids), had = new Set(); for (const e of s.ents) if (del.has(e.id)) for (const q of [e.a, e.b, e.c]) if (q) had.add(q);
  for (const id of ids) if (s.pts[id] && id !== 'o') { for (const e of s.ents) if (e.a === id || e.b === id || e.c === id) { del.add(e.id); for (const q of [e.a, e.b, e.c]) if (q) had.add(q); } had.add(id); }
  s.ents = s.ents.filter(e => !del.has(e.id)); const used = new Set(['o']); for (const e of s.ents) for (const q of [e.a, e.b, e.c]) if (q) used.add(q);
  for (const q of had) if (!used.has(q)) { delete s.pts[q]; del.add(q); }
  s.cons = s.cons.filter(c => !del.has(c.id) && ![c.a, c.b, c.c].some(q => q && del.has(q)));
}
/** Verschmilzt Punkt b in Punkt a */
export function mergePts(s, a, b) {
  if (a === b) return; if (b === 'o') [a, b] = [b, a];
  for (const e of s.ents) for (const k of ['a', 'b', 'c']) if (e[k] === b) e[k] = a;
  for (const c of s.cons) for (const k of ['a', 'b', 'c']) if (c[k] === b) c[k] = a;
  delete s.pts[b]; s.cons = s.cons.filter(c => !(c.a === c.b && c.a)); s.ents = s.ents.filter(e => !(e.t === 'line' && e.a === e.b)); prune(s);
}
/** Bedingungen ohne ihr Element fallen weg */
export function prune(s) { const ok = new Set([...Object.keys(s.pts), ...s.ents.map(e => e.id), 'X', 'Y']), n = s.cons.length; s.cons = s.cons.filter(c => [c.a, c.b, c.c].every(q => q == null || ok.has(q))); return n - s.cons.length; }
