// Fotos -> 3D. Läuft im Foto-Worker, alles lokal: kein Bild verlässt das Gerät.
// Weg: Marker der Matte finden -> Brennweite und Kameraposition je Foto -> Teil freistellen -> Raum ausschneiden -> Körper.
import { MARKERS, corners, INNER, PAGE } from './mat.js';

export const M3 = { mul: (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]], tmul: (A, v) => [A[0] * v[0] + A[3] * v[1] + A[6] * v[2], A[1] * v[0] + A[4] * v[1] + A[7] * v[2], A[2] * v[0] + A[5] * v[1] + A[8] * v[2]] };
export const IN0 = { x0: INNER[0] - PAGE[0] / 2, x1: INNER[2] - PAGE[0] / 2, y0: PAGE[1] / 2 - INNER[3], y1: PAGE[1] / 2 - INNER[1] };

/** Marker erkennen: [{id, c:[[x,y]×4]}] in Pixeln */
export function detect(cv, img) {
  const src = cv.matFromImageData(img), g = new cv.Mat(); cv.cvtColor(src, g, cv.COLOR_RGBA2GRAY); src.delete();
  const dict = cv.getPredefinedDictionary(cv.DICT_4X4_50), p = new cv.aruco_DetectorParameters(), r = new cv.aruco_RefineParameters(10, 3, true); p.cornerRefinementMethod = 1; p.cornerRefinementWinSize = 5; p.adaptiveThreshWinSizeMax = 53; p.minMarkerPerimeterRate = 0.015;
  const d = new cv.aruco_ArucoDetector(dict, p, r), c = new cv.MatVector(), ids = new cv.Mat(), rej = new cv.MatVector(); d.detectMarkers(g, c, ids, rej); const out = [];
  for (let i = 0; i < ids.rows * ids.cols; i++) { const id = ids.data32S[i]; if (id >= MARKERS.length) continue; const m = c.get(i), q = []; for (let k = 0; k < 4; k++) q.push([m.data32F[k * 2], m.data32F[k * 2 + 1]]); out.push({ id, c: q }); m.delete(); }
  for (const x of [g, dict, p, r, d, c, ids, rej]) x.delete(); return consistent(cv, out);
}
/** Behält nur Marker, die gemeinsam auf einer ebenen Matte liegen können. Fehlerkennungen würden die Kamera verziehen. */
function consistent(cv, l) {
  if (l.length < 3) return l; const a = [], b = []; for (const m of l) corners(MARKERS[m.id]).forEach((w, j) => { a.push(...w); b.push(...m.c[j]); }); const A = cv.matFromArray(a.length / 2, 1, cv.CV_32FC2, a), B = cv.matFromArray(a.length / 2, 1, cv.CV_32FC2, b), mask = new cv.Mat(), size = Math.max(...b) - Math.min(...b), H = cv.findHomography(A, B, cv.RANSAC, Math.max(4, size * .006), mask, 2000); let o = l; if (H.rows === 3) { o = l.filter((m, i) => [0, 1, 2, 3].filter(j => mask.data[i * 4 + j]).length >= 3); } for (const x of [A, B, mask, H]) x.delete(); return o.filter((m, i) => o.findIndex(q => q.id === m.id) === i);
}

/* ---------- Notlösung: leeres Blatt statt Matte ---------- */
export const sheetWorld = ([w, h]) => [[-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]];
export const sheetArea = ([w, h]) => ({ x0: -w / 2 + 6, x1: w / 2 - 6, y0: -h / 2 + 6, y1: h / 2 - 6 });
/** Sucht das größte helle Viereck im Bild und misst seine Ränder fein nach. Liefert die vier Ecken im Uhrzeigersinn oder null. */
export function sheet(cv, img) {
  const src = cv.matFromImageData(img), g0 = new cv.Mat(), k = Math.max(1, Math.max(img.width, img.height) / 900), g = new cv.Mat(), hs = new cv.Mat(); cv.resize(src, hs, new cv.Size(Math.round(img.width / k), Math.round(img.height / k)), 0, 0, cv.INTER_AREA); cv.cvtColor(hs, g, cv.COLOR_RGBA2GRAY); cv.GaussianBlur(g, g, new cv.Size(5, 5), 0); const W = g.cols, H = g.rows, D = hs.data; let best = null;
  const look = bin => { const cs = new cv.MatVector(), hi = new cv.Mat(); cv.findContours(bin, cs, hi, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE); for (let i = 0; i < cs.size(); i++) { const c = cs.get(i), hull = new cv.Mat(); cv.convexHull(c, hull); const A = cv.contourArea(hull), per = cv.arcLength(hull, true); if (A > W * H * .06) for (const e of [.012, .02, .035, .05]) { const q = new cv.Mat(); cv.approxPolyDP(hull, q, e * per, true); if (q.rows === 4) { const p = [0, 1, 2, 3].map(j => [q.data32S[j * 2], q.data32S[j * 2 + 1]]), in_ = p.filter(v => v[0] > 2 && v[1] > 2 && v[0] < W - 3 && v[1] < H - 3).length, fill = cv.contourArea(c) / A, a4 = Math.abs(polyArea(p)) / A; const sc = A / (W * H) * (in_ / 4) * Math.min(1, fill + .15) * a4; if (in_ >= 3 && a4 > .9 && (!best || sc > best.sc)) best = { sc, p }; q.delete(); break; } q.delete(); } c.delete(); hull.delete(); } cs.delete(); hi.delete(); };
  // hell und farblos gegen den Tisch, mehrere Schwellen, damit auch schwaches Licht geht
  const b = new cv.Mat(), ke = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(7, 7)), ot = cv.threshold(g, b, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU); for (const t of [ot, ot * 1.12, ot * .88, 150, 180, 120]) { for (let i = 0; i < W * H; i++) { const R = D[i * 4], G = D[i * 4 + 1], B = D[i * 4 + 2], mx = Math.max(R, G, B); b.data[i] = g.data[i] > t && mx - Math.min(R, G, B) < mx * .3 ? 255 : 0; } cv.morphologyEx(b, b, cv.MORPH_CLOSE, ke); cv.morphologyEx(b, b, cv.MORPH_OPEN, ke); look(b); if (best?.sc > .35) break; }
  for (const x of [src, g0, g, hs, b, ke]) x.delete(); if (!best) return null; let p = best.p.map(v => [(v[0] + .5) * k, (v[1] + .5) * k]); if (polyArea(p) < 0) p.reverse(); return fine(img, p, k * 4 + 3);
}
/** Blattränder auf Bruchteile eines Pixels: Kantenpunkte je Seite, robuste Gerade, Schnittpunkte */
export function fine(img, p, reach) {
  const S = sampler(img), L = []; for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1], u[0]], Q = []; for (let t = .06; t < .945; t += .01) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; if (x < 3 || y < 3 || x > img.width - 4 || y > img.height - 4) continue; let m = 9, at = null; const f = d => { let v = 0; for (let c = 0; c < 3; c++) v += S(x + n[0] * d, y + n[1] * d, c); return v / 3; }; for (let d = -reach; d <= reach; d += .5) { const e = f(d + 1) - f(d - 1); if (e > m) { m = e; at = d; } } if (at != null) Q.push([x + n[0] * at, y + n[1] * at]); } if (Q.length < 12) { L.push([a, u]); continue; }
    let w = Q.map(() => 1), c, d; for (let it = 0; it < 6; it++) { let sw = 0, mx = 0, my = 0; Q.forEach((q, j) => { sw += w[j]; mx += q[0] * w[j]; my += q[1] * w[j]; }); mx /= sw; my /= sw; let A = 0, B = 0, C = 0; Q.forEach((q, j) => { const X = q[0] - mx, Y = q[1] - my; A += w[j] * X * X; B += w[j] * X * Y; C += w[j] * Y * Y; }); const t = .5 * Math.atan2(2 * B, A - C); c = [mx, my]; d = [Math.cos(t), Math.sin(t)]; w = Q.map(q => { const e = Math.abs((q[0] - mx) * d[1] - (q[1] - my) * d[0]); return 1 / (1 + (e / .8) ** 2); }); } L.push([c, d]); }
  return [0, 1, 2, 3].map(i => { const [a, u] = L[(i + 3) % 4], [b, v] = L[i], x = u[0] * v[1] - u[1] * v[0]; if (Math.abs(x) < 1e-3) return p[i]; const t = ((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / x, q = [a[0] + u[0] * t, a[1] + u[1] * t]; return Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) < reach * 4 + 12 ? q : p[i]; });
}
/** Welche Seite ist die lange? Beide Zuordnungen probieren, die mit dem kleineren Kamerafehler gilt. */
export function asSheet(cv, c, w, h, size, f35) {
  const f = f35 ? f35 * Math.hypot(w, h) / 43.27 : 26 / 36 * Math.max(w, h), W0 = sheetWorld(size); let b = null; for (const r of [0, 1]) { const m = { id: -1, c: c.map((_, i) => c[(i + r) % 4]), w: W0 }, q = pnp(cv, { m: [m], w, h, s: 1 }, f, 0); if (q.c && q.c.t[2] > 0 && (!b || q.e < b.e)) b = { e: q.e, m }; } return b && [b.m];
}

/* ---------- Kamera ---------- */
/** Kamera: f und k1 (Linse), R (Zeilen = Bildachsen), t; Punkte in mm */
export function project(c, p) { const q = M3.mul(c.R, p), x = (q[0] + c.t[0]), y = (q[1] + c.t[1]), z = (q[2] + c.t[2]), u = x / z, v = y / z, r2 = u * u + v * v, d = 1 + c.k * r2; return [c.w / 2 + c.f * u * d, c.h / 2 + c.f * v * d, z]; }
const undist = (c, p) => { const x = (p[0] - c.w / 2) / c.f, y = (p[1] - c.h / 2) / c.f; let u = x, v = y; for (let i = 0; i < 5; i++) { const d = 1 + c.k * (u * u + v * v); u = x / d; v = y / d; } return [u, v]; };
export const centre = c => M3.tmul(c.R, c.t.map(v => -v));
/** Schnitt des Sehstrahls mit der Ebene z = h */
export function onPlane(c, p, h = 0) { const [u, v] = undist(c, p), d = M3.tmul(c.R, [u, v, 1]), o = c.o || (c.o = centre(c)), k = (h - o[2]) / d[2]; return [o[0] + d[0] * k, o[1] + d[1] * k]; }

function pnp(cv, v, f, k) {
  const n = v.m.length * 4, O = new cv.Mat(n, 3, cv.CV_64F), P = new cv.Mat(n, 2, cv.CV_64F); let i = 0;
  for (const m of v.m) { const w = m.w || corners(MARKERS[m.id]); for (let j = 0; j < 4; j++, i++) { O.data64F.set([w[j][0] * v.s, w[j][1] * v.s, 0], i * 3); P.data64F.set(m.c[j], i * 2); } }
  const K = cv.matFromArray(3, 3, cv.CV_64F, [f, 0, v.w / 2, 0, f, v.h / 2, 0, 0, 1]), D = cv.matFromArray(4, 1, cv.CV_64F, [k, 0, 0, 0]), r = new cv.Mat(3, 1, cv.CV_64F), t = new cv.Mat(3, 1, cv.CV_64F), R = new cv.Mat();
  let e = 1e9, c = null; try { cv.solvePnP(O, P, K, D, r, t, false, cv.SOLVEPNP_IPPE); cv.solvePnPRefineLM(O, P, K, D, r, t); cv.Rodrigues(r, R); c = { f, k, w: v.w, h: v.h, R: [...R.data64F], t: [...t.data64F]}; e = 0; for (i = 0; i < n; i++) { const q = project(c, [O.data64F[i * 3], O.data64F[i * 3 + 1], 0]); const d = Math.hypot(q[0] - P.data64F[i * 2], q[1] - P.data64F[i * 2 + 1]); e += d < 3 ? d * d : 6 * d - 9; } e /= n; } catch { }
  for (const x of [O, P, K, D, r, t, R]) x.delete(); return { c, e };
}
/**
 * Brennweite und Verzeichnung gemeinsam für alle Fotos einer Kamera, Lage je Foto.
 * views: [{m, w, h, f35?}], scale: 1 = Matte in Originalgröße. Liefert je Foto eine Kamera mit err in Pixeln oder null.
 */
export function cameras(cv, views, scale = 1) {
  const groups = new Map(); views.forEach((v, i) => { v.s = scale; v.i = i; if (v.m.length < 3 && !v.m[0]?.w) return; const k = Math.max(v.w, v.h) + '|' + Math.min(v.w, v.h) + '|' + (v.f35 || ''); (groups.get(k) || groups.set(k, []).get(k)).push(v); }); const out = views.map(() => null);
  for (const g of groups.values()) {
    const L = Math.max(g[0].w, g[0].h), f0 = g[0].f35 ? g[0].f35 * Math.hypot(g[0].w, g[0].h) / 43.27 : 26 / 36 * L, n = g.length; // Vorwissen hält wenige oder flache Aufnahmen stabil
    const cost = (a, k) => { const f = f0 * Math.exp(a); let e = 0; g.forEach(v => { const q = pnp(cv, v, f, k); if (!q.c || q.c.t[2] < 0) { e += 400; return; } e += q.e; }); return e / n + 0.02 * (a / (g[0].f35 ? 0.05 : 0.2)) ** 2 / n + 0.02 * (k / 0.04) ** 2 / n; };
    let best = [0, 0], bc = 1e9; for (const a of [-.35, -.2, -.1, 0, .1, .25, .45]) { const c = cost(a, 0); if (c < bc) { bc = c; best = [a, 0]; } }
    let st = [.08, .02]; // Koordinatensuche, verfeinert sich selbst
    for (let it = 0; it < 26 && st[0] > 2e-4; it++) { let hit = false; for (const d of [0, 1]) for (const s of [1, -1]) { const q = best.slice(); q[d] += s * st[d]; const c = cost(...q); if (c < bc - 1e-9) { bc = c; best = q; hit = true; break; } } if (!hit) st = st.map(x => x * .45); }
    g.forEach(v => { const q = pnp(cv, v, f0 * Math.exp(best[0]), best[1]); if (q.c && q.c.t[2] > 0) { q.c.err = Math.sqrt(q.e); q.c.o = centre(q.c); q.c.area = v.area; q.c.elev = Math.asin(q.c.o[2] / Math.hypot(...q.c.o)) * 180 / Math.PI; out[v.i] = q.c; } });
  } return out;
}

/* ---------- Freistellen ---------- */
/** Beleuchtung der leeren Matte als glatte Fläche je Farbkanal, robust gegen Teil und Schatten */
function lighting(img, c, s) {
  const IN = c.area || IN0;
  const P = [], { data, w, h } = { data: img.data, w: img.width, h: img.height }; for (let y = IN.y0 + 2; y < IN.y1 - 1; y += 3.5) for (let x = IN.x0 + 2; x < IN.x1 - 1; x += 3.5) { const q = project(c, [x * s, y * s, 0]), a = Math.round(q[0]), b = Math.round(q[1]); if (a < 1 || b < 1 || a >= w - 1 || b >= h - 1) continue; const i = (b * w + a) * 4; P.push([x / 100, y / 100, data[i], data[i + 1], data[i + 2], 1]); }
  if (P.length < 60) return null; const lum = P.map(p => p[2] + p[3] + p[4]).sort((a, b) => a - b), ref = lum[Math.floor(lum.length * .8)]; for (const p of P) p[5] = p[2] + p[3] + p[4] > ref * .72 ? 1 : 0;
  const B = (x, y) => [1, x, y, x * x, x * y, y * y]; let C = null; for (let it = 0; it < 5; it++) { const A = new Float64Array(36), R = [new Float64Array(6), new Float64Array(6), new Float64Array(6)]; for (const p of P) { if (!p[5]) continue; const b = B(p[0], p[1]); for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) A[i * 6 + j] += p[5] * b[i] * b[j]; for (let k = 0; k < 3; k++) R[k][i] += p[5] * b[i] * p[2 + k]; } } C = R.map(r => gauss(A, r, 6)); for (const p of P) { const b = B(p[0], p[1]), e = [0, 1, 2].reduce((t, k) => t + p[2 + k] - C[k].reduce((u, v, i) => u + v * b[i], 0), 0) / (ref / 1); p[5] = e < -.05 || Math.abs(e) > .12 ? 0 : 1; } }
  return (x, y) => { const b = B(x / 100, y / 100); return C.map(k => Math.max(20, k[0] + k[1] * b[1] + k[2] * b[2] + k[3] * b[3] + k[4] * b[4] + k[5] * b[5])); };
}
export function gauss(A0, b0, n) { const A = Array.from({ length: n }, (_, i) => [...A0.slice(i * n, i * n + n), b0[i]]); for (let c = 0; c < n; c++) { let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i; [A[c], A[p]] = [A[p], A[c]]; const d = A[c][c] || 1e-12; for (let i = 0; i < n; i++) if (i !== c) { const q = A[i][c] / d; if (q) for (let k = c; k <= n; k++) A[i][k] -= q * A[c][k]; } } return A.map((r, i) => r[n] / (r[i] || 1e-12)); }

/**
 * Trennt das Teil von Matte und Umgebung. opt: {s, sens (-1…1), px: Kantenlänge des Ausschnitts, hmax}
 * Liefert {mask, x0, y0, k, w, h, contrast}: Maske im Ausschnitt, Bildpixel = x0 + x*k
 */
export function segment(cv, img, c, opt = {}) {
  const IN = c.area || IN0, s = opt.s || 1, W = img.width, H = img.height, hm = opt.hmax || 120, pts = []; for (const x of [IN.x0, IN.x1]) for (const y of [IN.y0, IN.y1]) for (const z of [0, hm]) { const q = project(c, [x * s, y * s, z * s]); if (q[2] > 10) pts.push(q); }
  let x0 = Math.max(0, Math.min(...pts.map(p => p[0]))), x1 = Math.min(W, Math.max(...pts.map(p => p[0]))), y0 = Math.max(0, Math.min(...pts.map(p => p[1]))), y1 = Math.min(H, Math.max(...pts.map(p => p[1]))); const light = lighting(img, c, s); if (!light || x1 - x0 < 30 || y1 - y0 < 30) return null;
  let r = pass(Math.max(1, Math.max(x1 - x0, y1 - y0) / 420)); if (!r) return null; // grob das Teil suchen …
  const b = r.box, m = 14 * r.k; x0 = Math.max(0, r.x0 + b[0] * r.k - m); y0 = Math.max(0, r.y0 + b[1] * r.k - m); x1 = Math.min(W, r.x0 + b[2] * r.k + m); y1 = Math.min(H, r.y0 + b[3] * r.k + m); return pass(Math.max(1, Math.max(x1 - x0, y1 - y0) / (opt.px || 560)), r) || r; // … dann im Ausschnitt genau
  function pass(k, prev) {
    const w = Math.floor((x1 - x0) / k), h = Math.floor((y1 - y0) / k), rgb = new cv.Mat(h, w, cv.CV_8UC3), gm = new cv.Mat(h, w, cv.CV_8UC1), d = rgb.data, g = gm.data, D = img.data, feat = new Float32Array(w * h), rel = new Float32Array(w * h * 3).fill(-1), box = new Uint8Array(w * h), kk = Math.max(1, Math.round(k)); let fg = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = x0 + (x + .5) * k, Y = y0 + (y + .5) * k; let R = 0, G = 0, B = 0, n = 0; const ax = Math.max(0, Math.min(W - kk, Math.round(X - kk / 2))), ay = Math.max(0, Math.min(H - kk, Math.round(Y - kk / 2))); for (let j = 0; j < kk; j++) for (let i = 0; i < kk; i++) { const q = ((ay + j) * W + ax + i) * 4; R += D[q]; G += D[q + 1]; B += D[q + 2]; n++; } R /= n; G /= n; B /= n; const i = y * w + x; d[i * 3] = R; d[i * 3 + 1] = G; d[i * 3 + 2] = B;
      const p = onPlane(c, [X, Y], 0).map(v => v / s), inside = p[0] > IN.x0 && p[0] < IN.x1 && p[1] > IN.y0 && p[1] < IN.y1; box[i] = inside ? 1 : 0;
      if (inside) { const L = light(p[0], p[1]), a = [R / L[0], G / L[1], B / L[2]], l = (a[0] + a[1] + a[2]) / 3, ch = Math.max(a[0], a[1], a[2]) - Math.min(a[0], a[1], a[2]), t = opt.sens || 0; rel.set(a, i * 3); feat[i] = Math.max(0, 1 - l) + ch * 1.4; // weicher Schatten: dunkler, aber ohne Farbe
        g[i] = l > .9 - t * .06 && ch < .07 ? 0 : l < .46 + t * .14 || ch > .3 - t * .12 ? 1 : ch < .09 && l > .62 + t * .1 ? 2 : 3; if (l > 1.18 && ch < .07) g[i] = 2; if (g[i] === 1) fg++; } else { g[i] = 2; feat[i] = -1; }
    }
    // Außerhalb der freien Mitte (Marker, Tisch) gilt erst einmal Hintergrund; was vom Teil darüber hinausragt, findet GrabCut über die Farbe
    if (fg < 40) { rgb.delete(); gm.delete(); return null; }
    const lab = new cv.Mat(), st = new cv.Mat(), ce = new cv.Mat(), f = new cv.Mat(h, w, cv.CV_8UC1); for (let i = 0; i < w * h; i++) f.data[i] = g[i] === 1 || g[i] === 3 ? 255 : 0; const nl = cv.connectedComponentsWithStats(f, lab, st, ce, 8, cv.CV_32S); let bi = 0, bs = 0; for (let i = 1; i < nl; i++) { let a = 0; a = st.data32S[i * 5 + 4]; let x = ce.data64F[i * 2], y = ce.data64F[i * 2 + 1]; const q = onPlane(c, [x0 + x * k, y0 + y * k], 0), r = Math.hypot(q[0], q[1]) / s; a *= 1.3 - Math.min(1, r / 140); if (a > bs) { bs = a; bi = i; } }
    const bb = [0, 1, 2, 3].map(j => st.data32S[bi * 5 + j]), pad = Math.round(Math.max(bb[2], bb[3]) * .22) + 6; // nur die Umgebung des Teils ist offen
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x < bb[0] - pad || x > bb[0] + bb[2] + pad || y < bb[1] - Math.max(pad * 1.6, bb[3] * 1.1) || y > bb[1] + bb[3] + pad) g[i] = 0; else if (g[i] === 1 && lab.data32S[i] !== bi) g[i] = 3; }
    { // ragt ein farbiges Teil über die freie Mitte hinaus, gehört dort alles in seiner Farbe dazu
      const co = [0, 1, 2].map(j => { const l = []; for (let i = 0; i < w * h; i += 3) if (g[i] === 1 && lab.data32S[i] === bi) l.push(d[i * 3 + j]); l.sort((a, b) => a - b); return l[l.length >> 1] || 0; }), cc = co[0] ** 2 + co[1] ** 2 + co[2] ** 2 || 1, mx = Math.max(...co); if (mx > 40 && (mx - Math.min(...co)) / mx > .35) for (let i = 0; i < w * h; i++) if (g[i] === 2 && feat[i] < 0) { const q = (d[i * 3] * co[0] + d[i * 3 + 1] * co[1] + d[i * 3 + 2] * co[2]) / cc; if (q > .5 && q < 1.7 && Math.hypot(d[i * 3] - q * co[0], d[i * 3 + 1] - q * co[1], d[i * 3 + 2] - q * co[2]) < 34 * q + 8) g[i] = 3; }
    }
    const r = new cv.Rect(0, 0, w, h), bg = new cv.Mat(), fm = new cv.Mat(); try { cv.grabCut(rgb, gm, r, bg, fm, prev ? 4 : 3, cv.GC_INIT_WITH_MASK); } catch { }
    for (let i = 0; i < w * h; i++) f.data[i] = gm.data[i] === 1 || gm.data[i] === 3 ? 255 : 0; const ke = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3)); cv.morphologyEx(f, f, cv.MORPH_OPEN, ke);
    const n2 = cv.connectedComponentsWithStats(f, lab, st, ce, 8, cv.CV_32S); let b2 = 0, s2 = 0; for (let i = 1; i < n2; i++) if (st.data32S[i * 5 + 4] > s2) { s2 = st.data32S[i * 5 + 4]; b2 = i; } const mask = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) mask[i] = lab.data32S[i] === b2 && b2 ? 1 : 0; if (b2) unshade(mask, rel, w, h, Math.round((prev ? 16 : 6) * (1 - (opt.sens || 0) * .9)));
    const q = [0, 1, 2, 3].map(j => st.data32S[b2 * 5 + j]), edge = q[0] <= 1 && x0 <= 0 || q[1] <= 1 && y0 <= 0 || q[0] + q[2] >= w - 1 && x1 >= W - 1 || q[1] + q[3] >= h - 1 && y1 >= H - 1; let con = 0, cn = 0; for (let i = 0; i < w * h; i++) if (mask[i] && feat[i] >= 0) { con += feat[i]; cn++; }
    for (const z of [rgb, gm, lab, st, ce, f, bg, fm, ke]) z.delete(); return s2 < 30 ? null : { mask, x0, y0, k, w, h, box: [q[0], q[1], q[0] + q[2], q[1] + q[3]], area: s2, edge, contrast: cn ? con / cn : 0 };
  }
}

/** Nimmt Schattenränder weg: Randpunkte, die eher wie abgedunkelte Matte als wie das Teil aussehen, bis zur Tiefe depth */
function unshade(mask, rel, w, h, depth) {
  const core = [0, 1, 2].map(j => { const l = []; for (let y = 4; y < h - 4; y += 2) for (let x = 4; x < w - 4; x += 2) { const i = y * w + x; if (mask[i] && mask[i - 4] && mask[i + 4] && mask[i - 4 * w] && mask[i + 4 * w] && rel[i * 3] >= 0) l.push(rel[i * 3 + j]); } l.sort((a, b) => a - b); return l.length > 20 ? l[l.length >> 1] : -1; }); if (core[0] < 0) return; const cc = core[0] ** 2 + core[1] ** 2 + core[2] ** 2, bunt = Math.max(...core) - Math.min(...core) > .16, lim = bunt ? .62 : .3; if (bunt) depth *= 5; // graue Teile ähneln Schatten, dort nur vorsichtig
  const shade = i => { const a = rel[i * 3], b = rel[i * 3 + 1], c = rel[i * 3 + 2]; if (a < 0) return false; const t = Math.max(.4, Math.min(1.05, (a + b + c) / 3)), ds = Math.hypot(a - t, b - t, c - t), q = Math.max(.55, Math.min(1.35, (a * core[0] + b * core[1] + c * core[2]) / cc)), dp = Math.hypot(a - q * core[0], b - q * core[1], c - q * core[2]); return ds < .17 && ds < dp * lim; };
  let f = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (mask[i] && (!mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w])) f.push(i); } for (let d = 0; d < depth && f.length; d++) { const n = []; for (const i of f) if (mask[i] && shade(i)) { mask[i] = 0; n.push(i); } const g = new Set(); for (const i of n) for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < w * h && mask[j]) g.add(j); f = [...g]; }
}

/* ---------- Konturen der Draufsicht ---------- */
/** Ausschnitt als glatte Graustufen je Farbkanal mit bilinearem Zugriff */
function sampler(img) { const { data: D, width: W, height: H } = img; return (x, y, ch) => { x -= .5; y -= .5; const a = Math.max(0, Math.min(W - 2, x | 0)), b = Math.max(0, Math.min(H - 2, y | 0)), u = x - a, v = y - b, i = (b * W + a) * 4 + ch; return (D[i] * (1 - u) + D[i + 4] * u) * (1 - v) + (D[i + W * 4] * (1 - u) + D[i + W * 4 + 4] * u) * v; }; }
function trace(cv, mask, w, h, min) { const m = new cv.Mat(h, w, cv.CV_8UC1), c = new cv.MatVector(), hi = new cv.Mat(); for (let i = 0; i < w * h; i++) m.data[i] = mask[i] ? 255 : 0; cv.findContours(m, c, hi, cv.RETR_CCOMP, cv.CHAIN_APPROX_NONE); const o = []; for (let i = 0; i < c.size(); i++) { const q = c.get(i), p = []; for (let j = 0; j < q.rows * q.cols; j++) p.push([q.data32S[j * 2] + .5, q.data32S[j * 2 + 1] + .5]); q.delete(); if (p.length > 8 && Math.abs(polyArea(p)) > min) o.push({ p, hole: hi.data32S[i * 4 + 3] >= 0 }); } m.delete(); c.delete(); hi.delete(); return o; }
export const polyArea = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
/** Schiebt jeden Konturpunkt auf die erste deutliche Farbkante, vom Teil aus gesehen. Dahinter liegende Schattenkanten zählen nicht. */
function refine(img, pts, reach, hole) {
  const S = sampler(img), n = pts.length, side = (polyArea(pts) > 0 ? 1 : -1) * (hole ? -1 : 1), out = [], off = new Float32Array(n), N = []; for (let i = 0; i < n; i++) { let tx = 0, ty = 0; for (let j = 1; j <= 4; j++) { const a = pts[(i + j) % n], b = pts[(i - j + n) % n]; tx += a[0] - b[0]; ty += a[1] - b[1]; } const l = (Math.hypot(tx, ty) || 1) * side; N.push([ty / l, -tx / l]); }
  const R = Math.ceil(reach * 2), prof = new Float32Array((2 * R + 5) * 3), g = new Float32Array(2 * R + 1); for (let i = 0; i < n; i++) { const [x, y] = pts[i], [a, b] = N[i]; for (let j = -R - 2; j <= R + 2; j++) for (let c = 0; c < 3; c++) prof[(j + R + 2) * 3 + c] = S(x + a * j * .5, y + b * j * .5, c); let m = -1, bi = 0; for (let j = 0; j <= 2 * R; j++) { let e = 0; for (let c = 0; c < 3; c++) e += (prof[(j + 4) * 3 + c] + prof[(j + 3) * 3 + c] - prof[(j + 1) * 3 + c] - prof[j * 3 + c]) ** 2; g[j] = Math.sqrt(e); if (g[j] > m) { m = g[j]; bi = j; } } for (let j = 1; j < bi; j++) if (g[j] > .5 * m && g[j] >= g[j - 1] && g[j] > g[j + 1] && g[j] > 1.15 * Math.min(...g.subarray(j, bi))) { bi = j; break; } let d = 0; if (bi > 0 && bi < 2 * R) { const q = g[bi - 1] - 2 * g[bi] + g[bi + 1]; if (q < 0) d = .5 * (g[bi - 1] - g[bi + 1]) / q; } off[i] = m < 12 ? NaN : (bi - R + d) * .5; }
  for (let i = 0; i < n; i++) { const l = []; for (let j = -7; j <= 7; j++) { const v = off[(i + j + n) % n]; if (v === v) l.push(v); } l.sort((a, b) => a - b); const med = l.length ? l[l.length >> 1] : 0, v = off[i] === off[i] && Math.abs(off[i] - med) < .8 ? off[i] : med; out.push([pts[i][0] + N[i][0] * v, pts[i][1] + N[i][1] * v]); } return out;
}
/**
 * Kanten eines Fotos in Bildpixeln: äußere Kontur und Durchbrüche.
 * Durchbrüche werden über den Farbunterschied zur Oberfläche gesucht, denn der Lochgrund ist oft beschattet oder vom Teil eingefärbt.
 */
export function outlines(cv, img, c, seg, s = 1) {
  const { mask, x0, y0, k, w, h } = seg, mm = c.o[2] / c.f * k, out = [], solid = new Uint8Array(w * h), ou = trace(cv, mask, w, h, 30).filter(o => !o.hole).sort((a, b) => Math.abs(polyArea(b.p)) - Math.abs(polyArea(a.p)))[0]; if (!ou) return null;
  const up = p => [x0 + p[0] * k, y0 + p[1] * k]; out.push({ hole: false, px: refine(img, ou.p.map(up), Math.max(4.5, 1.6 * k + 3)), sure: 1 });
  { const m = new cv.Mat.zeros(h, w, cv.CV_8UC1), v = new cv.MatVector(), q = cv.matFromArray(ou.p.length, 1, cv.CV_32SC2, ou.p.flat().map(Math.floor)); v.push_back(q); cv.fillPoly(m, v, new cv.Scalar(255)); const e = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5)); cv.erode(m, m, e); solid.set(m.data); m.delete(); v.delete(); q.delete(); e.delete(); }
  // Farbe der Oberfläche: häufigster Farbton innerhalb der Kontur, Helligkeit darf langsam wandern
  const rgb = new cv.Mat(h, w, cv.CV_8UC3), S = sampler(img), lab = new cv.Mat(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let j = 0; j < 3; j++) rgb.data[(y * w + x) * 3 + j] = S(x0 + (x + .5) * k, y0 + (y + .5) * k, j); cv.GaussianBlur(rgb, rgb, new cv.Size(3, 3), 0); cv.cvtColor(rgb, lab, cv.COLOR_RGB2Lab); const L = lab.data, pick = []; for (let i = 0; i < w * h; i++) if (solid[i] && mask[i]) pick.push(i); const med = j => { const H = new Uint32Array(256); for (const i of pick) H[L[i * 3 + j]]++; let t = 0; for (let v = 0; v < 256; v++) { t += H[v]; if (t > pick.length / 2) return v; } return 0; }, face = [0, 1, 2].map(med), dev = [0, 1, 2].map(j => { const a = []; for (let q = 0; q < pick.length; q += 7) a.push(Math.abs(L[pick[q] * 3 + j] - face[j])); a.sort((x, y) => x - y); return a[Math.floor(a.length * .7)] || 1; });
  let bgL = 0, bn = 0; for (let i = 0; i < w * h; i++) if (!mask[i]) { bgL += L[i * 3]; bn++; } bgL = bn ? bgL / bn : 230; const dir = Math.sign(bgL - face[0]) || 1, T = Math.max(13, 2.6 * (dev[0] * .6 + dev[1] + dev[2]), .16 * Math.abs(bgL - face[0])), cand = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (solid[i]) { const a = L[i * 3] - face[0], b = L[i * 3 + 1] - face[1], d = L[i * 3 + 2] - face[2]; cand[i] = !mask[i] || Math.hypot(a * .7, b * 1.25, d * 1.25) > T ? 1 : 0; }
  { const m = new cv.Mat(h, w, cv.CV_8UC1); m.data.set(cand.map(v => v * 255)); const e = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3)); cv.morphologyEx(m, m, cv.MORPH_OPEN, e); cv.morphologyEx(m, m, cv.MORPH_CLOSE, e); for (let i = 0; i < w * h; i++) cand[i] = m.data[i] ? 1 : 0; m.delete(); e.delete(); }
  for (const o of trace(cv, cand, w, h, 1.4 * (s / mm) ** 2).filter(o => !o.hole)) { // ab etwa 1,3 mm Durchmesser
    const A = Math.abs(polyArea(o.p)), box = o.p.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]), U = box[2] - box[0], V = box[3] - box[1], per = o.p.reduce((t, p, i) => t + Math.hypot(p[0] - o.p[(i + 1) % o.p.length][0], p[1] - o.p[(i + 1) % o.p.length][1]), 0), round = 4 * Math.PI * A / (per * per); if (round < .22 || Math.min(U, V) < 3) continue;
    let t = 0, n = 0; for (let y = box[1] | 0; y < box[3]; y++) for (let x = box[0] | 0; x < box[2]; x++) { const i = y * w + x; if (cand[i] && within([x + .5, y + .5], o.p)) { t += (L[i * 3] - face[0]) * dir; n++; } } t /= n || 1; const sure = Math.max(0, Math.min(1, .35 + t / Math.max(25, Math.abs(bgL - face[0])) * 1.1 + (round - .6) * .5)); out.push({ hole: true, px: refine(img, o.p.map(up), Math.max(2.5, k + 1.5), true), sure });
  }
  rgb.delete(); lab.delete(); return out;
}
export const within = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i], b = q[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** Kantenstärke entlang eines Umrisses in mm auf Höhe z: Farbsprung quer zur Linie, 0…1. Halb helle, halb dunkle Ränder zählen voll. */
export function edge(img, c, loop, z, s = 1, face = null, w = .3, cap = 40) {
  const S = img.S ||= sampler(img), n = loop.length, q = loop.map(p => project(c, [p[0] * s, p[1] * s, z * s])), g = []; let t = 0; for (let i = 0; i < n; i++) { const a = q[(i + 1) % n], b = q[(i - 1 + n) % n], tx = a[0] - b[0], ty = a[1] - b[1], l = Math.hypot(tx, ty) || 1, nx = ty / l, ny = -tx / l; let e = 0; for (let j = 0; j < 3; j++) { const u = S(q[i][0] + nx * 1.1, q[i][1] + ny * 1.1, j) + S(q[i][0] + nx * 2, q[i][1] + ny * 2, j), v = S(q[i][0] - nx * 1.1, q[i][1] - ny * 1.1, j) + S(q[i][0] - nx * 2, q[i][1] - ny * 2, j); e += (u - v) ** 2; } e = Math.sqrt(e) / 2; e /= e + cap; if (face) { let d = 0; /* Bild-y zeigt nach unten: außen ist -n */ for (let j = 0; j < 3; j++) d += (S(q[i][0] - nx * 1.5, q[i][1] - ny * 1.5, j) - face[j]) ** 2; e *= 1 - w * Math.min(1, Math.sqrt(d) / cap); } g.push(e); t += Math.sqrt(g[i]); } return t / n;
}
/** Mittlere Oberflächenfarbe entlang eines Umrisses */
export function tone(img, c, loop, z, s = 1) { const S = img.S ||= sampler(img), q = loop.map(p => project(c, [p[0] * s, p[1] * s, z * s])); return [0, 1, 2].map(j => q.map(p => S(p[0], p[1], j)).sort((a, b) => a - b)[q.length >> 1]); }
/**
 * Bildkontur -> Millimeter bei bekannter Höhe. Eine Kante, die vom Kamerafußpunkt weg zeigt, ist die Oberkante (z = h),
 * eine zugewandte die Unterkante (z = 0). Ohne diese Unterscheidung wäre ein 10 mm hohes Teil um rund 3 % zu groß.
 */
export function toPlane(c, o, h, s = 1, z0 = 0) {
  const P = o.px.map(p => onPlane(c, p, z0 * s)), n = P.length, ccw = polyArea(P) > 0 ? 1 : -1, H = Math.max(3, n / 40 | 0); return o.px.map((p, i) => { const a = P[(i - H + n) % n], b = P[(i + H) % n], tx = b[0] - a[0], ty = b[1] - a[1], nx = ty * ccw * (o.hole ? -1 : 1), ny = -tx * ccw * (o.hole ? -1 : 1), d = nx * (P[i][0] - c.o[0]) + ny * (P[i][1] - c.o[1]); return onPlane(c, p, (d > 0 ? h : z0) * s).map(v => v / s); });
}
