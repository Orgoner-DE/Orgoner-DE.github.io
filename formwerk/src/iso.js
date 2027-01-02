// Toleranzen und Passungen: ISO 286 (bis 400 mm), Allgemeintoleranzen ISO 2768. Werte in Tausendstel Millimeter.
const UP = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400];
const IT = { 5: [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25], 6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36], 7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57], 8: [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89], 9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140], 10: [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230], 11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360], 12: [100, 120, 150, 180, 210, 250, 300, 350, 400, 460, 520, 570], 13: [140, 180, 220, 270, 330, 390, 460, 540, 630, 720, 810, 890] };
const ES = { d: [20, 30, 40, 50, 65, 80, 100, 120, 145, 170, 190, 210], e: [14, 20, 25, 32, 40, 50, 60, 72, 85, 100, 110, 125], f: [6, 10, 13, 16, 20, 25, 30, 36, 43, 50, 56, 62], g: [2, 4, 5, 6, 7, 9, 10, 12, 14, 15, 17, 18], h: Array(12).fill(0) };
const EI = { k: [0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4], m: [2, 4, 6, 7, 8, 9, 11, 13, 15, 17, 20, 21], n: [4, 8, 10, 12, 15, 17, 20, 23, 27, 31, 34, 37], p: [6, 12, 15, 18, 22, 26, 32, 37, 43, 50, 56, 62] };
// r und s haben feinere Stufen
const RS = [[3, 10, 14], [6, 15, 19], [10, 19, 23], [18, 23, 28], [30, 28, 35], [50, 34, 43], [65, 41, 53], [80, 43, 59], [100, 51, 71], [120, 54, 79], [140, 63, 92], [160, 65, 100], [180, 68, 108], [200, 77, 122], [225, 80, 130], [250, 84, 140], [280, 94, 158], [315, 98, 170], [355, 108, 190], [400, 114, 208]];
export const FITS = { Bohrung: ['H7', 'H8', 'H9', 'H11', 'G7', 'F8', 'E9', 'D10', 'JS7', 'K7', 'M7', 'N7', 'P7', 'R7', 'S7'], Welle: ['h6', 'h7', 'h9', 'h11', 'g6', 'f7', 'e8', 'd9', 'js6', 'k6', 'm6', 'n6', 'p6', 'r6', 's6'] };
/** Abmaße einer Passung in mm: [oberes, unteres] oder null, wenn außerhalb der Tabelle */
export function fit(d, code) {
  const m = /^([A-Za-z]{1,2})(\d{1,2})$/.exec(String(code).trim()); if (!m || !(d > 0) || d > 400) return null; const g = +m[2], L = m[1], i = UP.findIndex(u => d <= u), T = IT[g]; if (!T) return null; const t = T[i], low = L.toLowerCase(), hole = L !== low; let es, ei;
  if (low === 'js') { es = t / 2; ei = -t / 2; return [es / 1000, ei / 1000]; }
  if (ES[low]) { es = -ES[low][i]; ei = es - t; if (hole) return [-ei / 1000, (-es || 0) / 1000]; return [es / 1000, ei / 1000]; }
  const rs = low === 'r' || low === 's', f = rs ? RS.find(r => d <= r[0])?.[low === 'r' ? 1 : 2] : EI[low]?.[i]; if (f == null) return null; const base = low === 'k' && g > 7 ? 0 : f;
  if (!hole) return [(base + t) / 1000, base / 1000]; if (low === 'k' && g > 8) return null; if (low === 'n' && g > 8 && d > 3) return [0, -t / 1000];
  const D = d > 3 && (rs || low === 'p' ? g <= 7 : g <= 8) && IT[g - 1] ? t - IT[g - 1][i] : 0, up = -base + D; return [up / 1000, (up - t) / 1000];
}
/** Passungsart aus Bohrung und Welle */
export function pair(d, H, w) { const a = fit(d, H), b = fit(d, w); if (!a || !b) return null; const mx = a[0] - b[1], mn = a[1] - b[0]; return { max: mx, min: mn, art: mn >= 0 ? 'Spielpassung' : mx <= 0 ? 'Presspassung' : 'Übergangspassung' }; }
const LIN = [[3, .05, .1, .2, null], [6, .05, .1, .3, .5], [30, .1, .2, .5, 1], [120, .15, .3, .8, 1.5], [400, .2, .5, 1.2, 2.5], [1000, .3, .8, 2, 4], [2000, .5, 1.2, 3, 6]], CL = { f: 1, m: 2, c: 3, v: 4 };
export const general = (d, k = 'm') => LIN.find(r => d <= r[0])?.[CL[k]] ?? null;
export const num = (v, d = 3) => String(+(+v).toFixed(d)).replace('.', ',').replace(/^-0$/, '0');
export const sgn = v => Math.abs(v) < 5e-7 ? '0' : (v > 0 ? '+' : '−') + num(Math.abs(v));
/** Toleranz eines Maßes als Text. tol: {k:'pm',u} {k:'dev',u,l} {k:'fit',f} {k:'lim',u,l} {k:'max'} {k:'min'} */
export function tolText(d, t) {
  if (!t) return {}; if (t.k === 'pm') return { suf: ' ±' + num(t.u) }; if (t.k === 'dev') return { up: sgn(+t.u), lo: sgn(+t.l) }; if (t.k === 'max' || t.k === 'min') return { suf: t.k === 'max' ? ' max.' : ' min.' };
  if (t.k === 'lim') return { lim: [num(d + +t.u), num(d + +t.l)] }; if (t.k === 'fit') { const f = fit(d, t.f); return { suf: ' ' + t.f, up: f && sgn(f[0]), lo: f && sgn(f[1]), soft: 1 }; } return {};
}
