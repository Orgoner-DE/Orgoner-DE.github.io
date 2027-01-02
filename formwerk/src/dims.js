// Maße: Geometrie und Zeichnung nach ISO 129 (Maßlinie, Maßhilfslinien mit Abstand und Überstand, schlanke Pfeile, Text parallel über der Linie).
// Benutzt von der Skizze, den Maßen am 3D-Modell und der technischen Zeichnung.
import { radius, arcSweep, ang } from './sketch.js';
import { evalExpr } from './expr.js';
import { num, tolText } from './iso.js';
const { hypot, abs, PI, cos, sin, atan2, max, min, sign } = Math, sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const DIMN = { len: 'Länge', dist: 'Abstand', hd: 'Waagerecht', vd: 'Senkrecht', pld: 'Abstand zur Linie', rad: 'Radius', dia: 'Durchmesser', ang: 'Winkel', alen: 'Bogenlänge' };
export const AXL = { X: [[0, 0], [1, 0]], Y: [[0, 0], [0, 1]] };
export const ends = (s, l) => AXL[l] || (e => [s.pts[e.a], s.pts[e.b]])(s.ents.find(e => e.id === l));
/** Gemessener Wert eines Maßes, unabhängig vom eingetragenen Ausdruck */
export function measure(s, c) {
  const P = i => s.pts[i], E = i => s.ents.find(e => e.id === i); switch (c.t) {
    case 'len': { const [a, b] = ends(s, c.a); return hypot(...sub(a, b)); } case 'dist': return hypot(...sub(P(c.a), P(c.b))); case 'hd': return abs(P(c.b)[0] - P(c.a)[0]); case 'vd': return abs(P(c.b)[1] - P(c.a)[1]);
    case 'pld': { const [u, w] = ends(s, c.b), q = P(c.a), l = hypot(...sub(w, u)) || 1; return abs((w[0] - u[0]) * (q[1] - u[1]) - (w[1] - u[1]) * (q[0] - u[0])) / l; }
    case 'rad': return radius(s, E(c.a)); case 'dia': return 2 * radius(s, E(c.a)); case 'alen': return radius(s, E(c.a)) * arcSweep(s, E(c.a))[1];
    case 'ang': { const [a, b] = ends(s, c.a), [p, q] = ends(s, c.b); let d = atan2(q[1] - p[1], q[0] - p[0]) - atan2(b[1] - a[1], b[0] - a[0]) - (c.fl ? PI : 0); d -= Math.round(d / (2 * PI)) * 2 * PI; return abs(d) * 180 / PI; }
  }
}
const cross = (a, b, c, d) => { const x = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (abs(x) < 1e-9) return null; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / x; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
/** Ankerpunkt, auf den sich die gespeicherte Textlage c.pos bezieht, und die übliche Lage. cen: Mitte der Skizze, g: Abstand in mm */
export function anchor(s, c, cen, g) {
  const P = i => s.pts[i], E = i => s.ents.find(e => e.id === i), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], away = (m, n) => dot(sub(m, cen), n) < 0 ? [-n[0], -n[1]] : n;
  if (c.t === 'len' || c.t === 'dist') { const [a, b] = c.t === 'len' ? ends(s, c.a) : [P(c.a), P(c.b)], d = sub(b, a), l = hypot(...d) || 1, m = mid(a, b), n = away(m, [-d[1] / l, d[0] / l]); return { m, d: [n[0] * g, n[1] * g] }; }
  if (c.t === 'hd' || c.t === 'vd') { const a = P(c.a), b = P(c.b), i = c.t === 'hd' ? 1 : 0, m = mid(a, b), up = m[i] >= cen[i] - 1e-9, e = (up ? max : min)(a[i], b[i]) - m[i] + (up ? g : -g); return { m, d: i ? [0, e] : [e, 0] }; }
  if (c.t === 'pld') { const [u, w] = ends(s, c.b), q = P(c.a), l = hypot(...sub(w, u)) || 1, d = [(w[0] - u[0]) / l, (w[1] - u[1]) / l], t = dot(sub(q, u), d), f = add(u, d, t), m = mid(q, f); return { m, d: [0, 0] }; }
  if (c.t === 'rad' || c.t === 'dia' || c.t === 'alen') { const e = E(c.a), z = P(e.c), r = radius(s, e); let w = PI / 4; if (e.t === 'arc') { const [a, sw] = arcSweep(s, e); w = a + sw / 2; } const R = r + g * (c.t === 'alen' ? 1 : 1.15); return { m: z, d: [R * cos(w), R * sin(w)] }; }
  if (c.t === 'ang') { const [a, b] = ends(s, c.a), [p, q] = ends(s, c.b), x = cross(a, b, p, q) || mid(a, p), h = atan2(b[1] - a[1], b[0] - a[0]) + (c.op ? PI : 0), v = measure(s, c) * PI / 360 * (c.sg || 1), r = max(g * 1.7, min(hypot(...sub(a, b)), hypot(...sub(p, q))) * .32); return { m: x, d: [r * cos(h + v), r * sin(h + v)] }; }
}
/** Linien, Pfeile und Textlage eines Maßes in Ebenenkoordinaten. k: Bildpunkte je mm */
export function layout(s, c, cen, k) {
  const A = anchor(s, c, cen, 24 / k); if (!A) return null; const p = add(A.m, c.pos || add(A.d, [c.ox || 0, c.oy || 0])), E = i => s.ents.find(e => e.id === i), P = i => s.pts[i];
  if (c.t === 'rad' || c.t === 'dia') { const e = E(c.a); return radial(P(e.c), radius(s, e), p, c.t === 'dia', k); }
  if (c.t === 'alen') { const e = E(c.a), z = P(e.c), r = radius(s, e), [a0, sw] = arcSweep(s, e), R = max(.1, hypot(...sub(p, z))), at = (q, w) => [z[0] + q * cos(w), z[1] + q * sin(w)]; return { arc: { c: z, r: R, a: a0, w: sw }, ext: [[at(r, a0), at(R, a0)], [at(r, a0 + sw), at(R, a0 + sw)]], arr: [[at(R, a0), a0 - PI / 2], [at(R, a0 + sw), a0 + sw + PI / 2]], tp: at(R, a0 + sw / 2), ta: a0 + sw / 2 - PI / 2 }; }
  if (c.t === 'ang') { const [a, b] = ends(s, c.a), [u, w] = ends(s, c.b), x = A.m, r = max(4 / k, hypot(...sub(p, x))), h = atan2(b[1] - a[1], b[0] - a[0]) + (c.op ? PI : 0), v = measure(s, c) * PI / 180 * (c.sg || 1); return angular(x, r, h, v, [a, b, u, w], k); }
  let a, b, u; if (c.t === 'len' || c.t === 'dist') { [a, b] = c.t === 'len' ? ends(s, c.a) : [P(c.a), P(c.b)]; const d = sub(b, a), l = hypot(...d) || 1; u = [d[0] / l, d[1] / l]; } else if (c.t === 'hd' || c.t === 'vd') { a = P(c.a); b = P(c.b); u = c.t === 'hd' ? [1, 0] : [0, 1]; } else { const [q, w] = ends(s, c.b), l = hypot(...sub(w, q)) || 1, d = [(w[0] - q[0]) / l, (w[1] - q[1]) / l]; a = P(c.a); b = add(q, d, dot(sub(a, q), d)); u = [-d[1], d[0]]; if (dot(sub(b, a), u) < 0) u = [-u[0], -u[1]]; }
  const o = linear(a, b, u, p, k); if (c.ord) { const q = o.feet[1]; o.line = []; o.arr = []; o.ext = [[b, q]]; o.tp = q; o.ord = 1; } return o;
}
export function linear(a, b, u, p, k) { const n = [-u[1], u[0]], f = q => add(q, n, dot(sub(p, q), n)), A = f(a), B = f(b), l = abs(dot(sub(B, A), u)), t = dot(sub(p, A), u), L = dot(sub(B, A), u); return { feet: [A, B], ext: [[a, A], [b, B]], line: [[A, B]], arr: [[A, atan2(A[1] - B[1], A[0] - B[0])], [B, atan2(B[1] - A[1], B[0] - A[0])]], tp: p, ta: atan2(u[1], u[0]), len: l * k, side: t < min(0, L) ? -1 : t > max(0, L) ? 1 : 0, u: L < 0 ? [-u[0], -u[1]] : u }; }
export function radial(z, r, p, dia, k) { const d = sub(p, z), R = hypot(...d) || 1e-6, u = [d[0] / R, d[1] / R], e = add(z, u, r), w = atan2(u[1], u[0]), out = R > r; if (out) return { line: [[dia ? add(z, u, r) : e, p]], arr: [[e, w + PI]], tp: p, lead: u[0] < 0 ? -1 : 1, ta: 0, ext: [], c: z }; const q = add(z, u, -r); return dia ? { line: [[q, e]], arr: [[e, w], [q, w + PI]], tp: p, ta: w, ext: [], len: 2 * r * k, c: z } : { line: [[z, e]], arr: [[e, w]], tp: p, ta: w, ext: [], len: r * k, c: z }; }
export function angular(x, r, h, v, L, k) { const at = w => [x[0] + r * cos(w), x[1] + r * sin(w)], ext = [], far = (w, a, b) => { const u = [cos(w), sin(w)], t = [a, b].map(q => dot(sub(q, x), u)), m = max(...t), i = min(...t); if (m < r) ext.push([add(x, u, max(0, m)), at(w)]); else if (i > r) ext.push([add(x, u, i), at(w)]); }; if (L) { far(h, L[0], L[1]); far(h + v, L[2], L[3]); } return { arc: { c: x, r, a: v < 0 ? h + v : h, w: abs(v) }, ext, arr: [[at(h), h - sign(v || 1) * PI / 2], [at(h + v), h + v + sign(v || 1) * PI / 2]], tp: at(h + v / 2), ta: h + v / 2 - PI / 2, len: abs(v) * r * k }; }

/** Alle Textteile eines Maßes */
export function content(s, c, vars, names) {
  let v = 0, raw = String(c.v ?? ''); try { v = c.ref || !raw ? measure(s, c) : evalExpr(raw, vars); } catch { v = measure(s, c); } const f = !c.ref && /[a-zäöüß]/i.test(raw), t = tolText(v, c.tol), sym = c.t === 'dia' ? 'Ø' : c.t === 'rad' ? 'R' : c.t === 'alen' ? '⌒' : '', u = c.t === 'ang' ? '°' : '';
  return { v, pre: c.pre ? c.pre + (/[×x]$/.test(c.pre) ? ' ' : '') : '', main: sym + (t.lim ? '' : names && f ? raw.replace(/\./g, ',') : num(v, c.t === 'ang' ? 2 : 3)) + u + (t.suf || ''), up: t.lim ? t.lim[0] : t.up, lo: t.lim ? t.lim[1] : t.lo, lim: !!t.lim, soft: t.soft, post: c.suf ? ' ' + c.suf : '', ref: !!c.ref, fx: f };
}
export const plain = q => `${q.ref ? '(' : ''}${q.pre}${q.main}${q.up != null ? (q.lim ? q.up + '/' + q.lo : ` ${q.up}/${q.lo}`) : ''}${q.post}${q.ref ? ')' : ''}`;

/**
 * Zeichnet ein Maß. to: Ebene -> Bild, st: {col, size, lw, font, bg, gap}. Liefert die Trefferfläche {x, y, w, h, a} in Bildpunkten.
 */
export function drawDim(g, o, q, to, st) {
  const z = st.size || 14, F = st.font || 'Saira,sans-serif', al = st.arrow || z * .78, gp = st.gap ?? 3, ov = st.over ?? 5; g.save(); g.strokeStyle = g.fillStyle = st.col; g.lineWidth = st.lw || 1.1; g.lineCap = 'butt'; g.setLineDash([]);
  const ln = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }, head = (p, w) => { g.beginPath(); g.moveTo(...p); g.lineTo(p[0] - al * cos(w - .17), p[1] - al * sin(w - .17)); g.lineTo(p[0] - al * cos(w + .17), p[1] - al * sin(w + .17)); g.closePath(); g.fill(); }, sa = (p, w) => { const a = to(p), b = to([p[0] + cos(w), p[1] + sin(w)]); return atan2(b[1] - a[1], b[0] - a[0]); };
  g.globalAlpha = (st.alpha ?? 1) * .85; for (const [a, b] of o.ext) { const p = to(a), r = to(b), d = hypot(r[0] - p[0], r[1] - p[1]); if (d < 1) continue; const u = [(r[0] - p[0]) / d, (r[1] - p[1]) / d]; if (d > gp) ln([p[0] + u[0] * gp, p[1] + u[1] * gp], [r[0] + u[0] * ov, r[1] + u[1] * ov]); } g.globalAlpha = st.alpha ?? 1;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const big = `600 ${z}px ${F}`, sm = `600 ${z * .7}px ${F}`; g.font = big; const A = (q.ref ? '(' : '') + q.pre + q.main, B = q.post + (q.ref ? ')' : ''), wa = g.measureText(A).width, wb = B ? g.measureText(B).width : 0; g.font = q.lim ? big : sm; const ws = q.up != null ? max(g.measureText(q.up).width, g.measureText(q.lo).width) + z * .25 : 0, W = wa + ws + wb, two = q.up != null, H = two ? z * 1.75 : z * 1.15;
  // Passt der Text zwischen die Pfeile? Sonst Pfeile von außen und Text daneben
  const tight = o.len != null && o.len < W + al * 2.4 && !o.lead, out = o.len != null && o.len < al * 2.6 || o.side; let tp = to(o.tp), ta = o.lead || o.ord ? 0 : sa(o.tp, o.ta); while (ta > PI / 2 - .02) ta -= PI; while (ta <= -PI / 2 - .02) ta += PI; const f = [cos(ta), sin(ta)], n = [f[1], -f[0]]; if (o.ord) { const e = o.ext[0], a = to(e[0]), b = to(e[1]); ta = atan2(b[1] - a[1], b[0] - a[0]); while (ta > PI / 2 - .02) ta -= PI; while (ta <= -PI / 2 - .02) ta += PI; tp = [b[0] + cos(atan2(b[1] - a[1], b[0] - a[0])) * (W / 2 + 9), b[1] + sin(atan2(b[1] - a[1], b[0] - a[0])) * (W / 2 + 9)]; }
  const C = o.ord ? tp.slice() : [tp[0] + n[0] * (H / 2 + 2), tp[1] + n[1] * (H / 2 + 2)];
  if (o.arc && st.poly) { const q = o.arc, N = 28; g.beginPath(); for (let i = 0; i <= N; i++) { const w = q.a + q.w * i / N; g[i ? 'lineTo' : 'moveTo'](...to([q.c[0] + q.r * cos(w), q.c[1] + q.r * sin(w)])); } g.stroke(); for (const [p, w] of o.arr) head(to(p), sa(p, w)); }
  else if (o.arc) { const c = to(o.arc.c), r0 = hypot(...sub(to([o.arc.c[0] + o.arc.r, o.arc.c[1]]), c)), w1 = -o.arc.a, w2 = -(o.arc.a + o.arc.w), ex = out ? al * 2.2 / r0 : 0; g.beginPath(); g.arc(c[0], c[1], r0, w1 + ex, w2 - ex, true); g.stroke(); for (const [p, w] of o.arr) head(to(p), sa(p, w) + (out ? PI : 0)); }
  else for (const [a, b] of o.line) { let p = to(a), r = to(b); if (o.feet) { const d = hypot(r[0] - p[0], r[1] - p[1]) || 1, u = [(r[0] - p[0]) / d, (r[1] - p[1]) / d], t = (tp[0] - p[0]) * u[0] + (tp[1] - p[1]) * u[1], e = out ? al * 2 : 0, h = W / 2 + 2, lo = min(-e, out || t < 0 || t > d ? t - h : 0), hi = max(d + e, out || t < 0 || t > d ? t + h : 0); ln([p[0] + u[0] * lo, p[1] + u[1] * lo], [p[0] + u[0] * hi, p[1] + u[1] * hi]); } else if (o.lead) { ln(p, r); ln(r, [r[0] + o.lead * (W + 6), r[1]]); C[0] = r[0] + o.lead * (W / 2 + 4); C[1] = r[1] - H / 2 - 2; } else ln(p, r); }
  if (!o.arc) for (const [p, w] of o.arr) head(to(p), sa(p, w) + (out && o.feet ? PI : 0));
  g.translate(...C); g.rotate(ta); if (st.bg) { g.fillStyle = st.bg; g.globalAlpha = .82; g.beginPath(); g.roundRect(-W / 2 - 4, -H / 2 - 1, W + 8, H + 2, 3); g.fill(); g.globalAlpha = st.alpha ?? 1; g.fillStyle = st.tc || st.col; } else g.fillStyle = st.tc || st.col; const y = z * .36; g.font = big; g.fillText(A, -W / 2, y); if (q.up != null) { g.font = q.lim ? big : sm; const d = q.lim ? z * .88 : z * .72; g.fillText(q.up, -W / 2 + wa + z * .18, y - d * .62); g.fillText(q.lo, -W / 2 + wa + z * .18, y + d * .55); } if (B) { g.font = big; g.fillText(B, W / 2 - wb, y); }
  g.restore(); return { x: C[0], y: C[1], w: W, h: H, a: ta };
}
export const inside = (b, x, y, pad = 6) => { const dx = x - b.x, dy = y - b.y, u = dx * cos(b.a) + dy * sin(b.a), v = -dx * sin(b.a) + dy * cos(b.a); return abs(u) < b.w / 2 + pad && abs(v) < b.h / 2 + pad; };
