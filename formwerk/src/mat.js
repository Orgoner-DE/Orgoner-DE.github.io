// Foto-Matte und Druck-Hilfen: A4-Blatt mit 18 Markern (ArUco 4x4_50) rund um eine freie Mitte. Liefert Maßstab und Kameraposition.
export const PAGE = [210, 297], SIZE = 22, INNER = [32, 32, 178, 265]; // mm, Ursprung oben links
const BITS = ['000000010110001010000110000100000000', '000000000000011110010010010100000000', '000000000110000110000100011010000000', '000000010010010010001000001100000000', '000000001010001000010010011100000000', '000000001110010010011000011010000000', '000000010010011100000100011100000000', '000000011000001000011110000100000000', '000000011110011100011010010100000000', '000000011000011110001010001100000000', '000000011110010010010010000010000000', '000000000010000010010100001110000000', '000000000000011100010110001110000000', '000000000100010100000000011110000000', '000000000100001000010110000010000000', '000000000100001100000110011100000000', '000000001000001100001100001010000000', '000000001100001100000000000000000000'];
const xs = [18, 61.5, 105, 148.5, 192], ys = [70.2, 122.4, 174.6, 226.8];
export const MARKERS = [...xs.map(x => [x, 18]), ...ys.map(y => [192, y]), ...xs.slice().reverse().map(x => [x, 279]), ...ys.slice().reverse().map(y => [18, y])].map(([x, y], id) => ({ id, x, y, bits: BITS[id] }));
/** Blattkoordinaten -> Welt: Ursprung in der Blattmitte, x nach rechts, y nach oben */
export const world = (x, y) => [x - PAGE[0] / 2, PAGE[1] / 2 - y];
/** Ecken eines Markers in der Reihenfolge des Erkenners: oben links, im Uhrzeigersinn */
export const corners = m => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => world(m.x + a * SIZE / 2, m.y + b * SIZE / 2));
/** Liegt ein Blattpunkt auf Schwarz? */
export function black(x, y) { for (const m of MARKERS) { const u = (x - m.x + SIZE / 2) / SIZE * 6, v = (y - m.y + SIZE / 2) / SIZE * 6; if (u >= 0 && u < 6 && v >= 0 && v < 6) return m.bits[(v | 0) * 6 + (u | 0)] === '0'; } return false; }
const cells = () => MARKERS.flatMap(m => { const c = SIZE / 6, o = []; for (let r = 0; r < 6; r++) for (let a = 0; a < 6;) { if (m.bits[r * 6 + a] === '1') { a++; continue; } let b = a; while (b < 6 && m.bits[r * 6 + b] === '0') b++; o.push([m.x - SIZE / 2 + a * c, m.y - SIZE / 2 + r * c, (b - a) * c, c]); a = b; } return o; });
/**
 * Zeichnet die Matte auf eine Leinwand (px je mm). Alles ist Bild, keine Schrift im Dokument:
 * so kann kein Drucker Zeichen vertauschen oder Rohtext ausgeben.
 */
export function drawMat(g, k, tint) {
  const w = PAGE[0] * k, h = PAGE[1] * k; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); if (tint) { g.fillStyle = `rgb(${tint.map(v => Math.round(v * 255))})`; g.fillRect(INNER[0] * k, INNER[1] * k, (INNER[2] - INNER[0]) * k, (INNER[3] - INNER[1]) * k); }
  g.fillStyle = '#000'; for (const [x, y, a, b] of cells()) { const x0 = Math.round(x * k), y0 = Math.round(y * k); g.fillRect(x0, y0, Math.round((x + a) * k) - x0, Math.round((y + b) * k) - y0); }
  g.fillStyle = '#555'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; const t = (x, y, z, s, b) => { g.font = `${b ? 700 : 400} ${z * k}px Saira,Arial,sans-serif`; g.fillText(s, x * k, y * k); };
  t(30.5, 12, 3, 'FormWerk', 1); t(30.5, 15.5, 1.9, 'Foto-Matte A4'); t(74, 12, 1.9, 'Druckgröße 100 %,'); t(74, 15, 1.9, 'nicht anpassen'); t(117.5, 12, 1.9, 'Die Muster gehören'); t(117.5, 15, 1.9, 'so, sie sind richtig'); t(161, 12, 1.9, 'Teil in die'); t(161, 15, 1.9, 'freie Mitte');
  t(30.5, 272, 1.8, 'Kontrolle: von ganz'); t(30.5, 275, 1.8, 'links bis ganz rechts'); t(30.5, 278, 1.8, 'sind es 196 mm');
}
export const GREEN = [.16, .68, .42];
export function matCanvas(tint, dpi = 300) { const k = dpi / 25.4, c = document.createElement('canvas'); c.width = Math.round(PAGE[0] * k); c.height = Math.round(PAGE[1] * k); drawMat(c.getContext('2d', { willReadFrequently: true }), k, tint); return c; }
/** PNG in Originalgröße: die Auflösung steht in der Datei, damit Bildprogramme 210 × 297 mm drucken */
export async function matPNG(tint) { const b = new Uint8Array(await (await new Promise(r => matCanvas(tint).toBlob(r, 'image/png'))).arrayBuffer()); return withDPI(b, 300); }
function withDPI(b, dpi) { const T = withDPI.t ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), c = new Uint8Array(21), v = new DataView(c.buffer), m = Math.round(dpi / .0254); v.setUint32(0, 9); c.set([112, 72, 89, 115], 4); v.setUint32(8, m); v.setUint32(12, m); c[16] = 1; let r = ~0; for (let i = 4; i < 17; i++) r = T[(r ^ c[i]) & 255] ^ (r >>> 8); v.setUint32(17, ~r >>> 0); const o = new Uint8Array(b.length + 21); o.set(b.subarray(0, 33)); o.set(c, 33); o.set(b.subarray(33), 54); return o; }
/** Ein Bild als einseitiges PDF in genauer Größe. Nur ein Bild, keine Schriften, mit sauberem Dateikopf. */
export async function imagePDF(canvas, wmm, hmm, title = 'FormWerk') {
  const w = canvas.width, h = canvas.height, d = canvas.getContext('2d').getImageData(0, 0, w, h).data; let col = false; for (let i = 0; i < d.length && !col; i += 16) if (Math.abs(d[i] - d[i + 1]) > 6 || Math.abs(d[i + 1] - d[i + 2]) > 6) col = true;
  const n = col ? 3 : 1, raw = new Uint8Array(w * h * n); for (let i = 0, j = 0; i < d.length; i += 4) { raw[j++] = d[i]; if (col) { raw[j++] = d[i + 1]; raw[j++] = d[i + 2]; } } const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), K = 72 / 25.4, W = (wmm * K).toFixed(2), H = (hmm * K).toFixed(2), te = new TextEncoder(), con = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
  const P = [], at = []; let len = 0; const put = x => { const b = typeof x === 'string' ? te.encode(x) : x; P.push(b); len += b.length; }, obj = (i, ...x) => { at[i] = len; put(`${i} 0 obj\n`); x.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n%'); put(new Uint8Array([226, 227, 207, 211, 10])); obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/CropBox[0 0 ${W} ${H}]/Contents 4 0 R/Resources<</ProcSet[/PDF/ImageB/ImageC]/XObject<</Im0 5 0 R>>>>>>`); obj(4, `<</Length ${con.length}>>\nstream\n${con}\nendstream`); obj(5, `<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/Device${col ? 'RGB' : 'Gray'}/BitsPerComponent 8/Filter/FlateDecode/Length ${z.length}>>\nstream\n`, z, '\nendstream'); obj(6, `<</Title(${title.replace(/[^\x20-\x7e]|[()\\]/g, '')})/Producer(FormWerk)>>`);
  const x = len; put(`xref\n0 7\n0000000000 65535 f \n${[1, 2, 3, 4, 5, 6].map(i => String(at[i]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 7/Root 1 0 R/Info 6 0 R>>\nstartxref\n${x}\n%%EOF\n`); const o = new Uint8Array(len); let p = 0; for (const b of P) { o.set(b, p); p += b.length; } return o;
}
