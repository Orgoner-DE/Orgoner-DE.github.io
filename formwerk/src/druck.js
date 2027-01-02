// Drucken ohne Umwege: Windows-Programm und Android nutzen den Druckdialog des Systems, der Browser seinen eigenen.
import { save } from './io.js';
import { imagePDF } from './mat.js';
const DESK = globalThis.fwDesktop, FW = globalThis.FW;
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
/** Druckt eine Leinwand in genauer Größe. Liefert 'ok', 'zu' (abgebrochen) oder 'geht nicht'. */
export async function printCanvas(c, wmm, hmm, title) {
  if (DESK?.print) { const r = await DESK.print({ png: c.toDataURL('image/png'), w: wmm, h: hmm, title }); return r ? 'ok' : 'zu'; }
  if (FW?.print) { const u = await imagePDF(c, wmm, hmm, title); FW.begin(); for (let i = 0; i < u.length; i += 393216) FW.part(b64(u.subarray(i, i + 393216))); FW.print(title, wmm > hmm); return 'ok'; }
  return await frame(c.toDataURL('image/png'), wmm, hmm, title);
}
/** Browser: eigener Rahmen mit genau einer Seite. Die Höhe bleibt knapp unter der Blattgröße, sonst kämen leere Folgeseiten. */
function frame(src, w, h, title) {
  return new Promise(done => {
    document.getElementById('fwPrint')?.remove(); const f = document.createElement('iframe'); f.id = 'fwPrint'; f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'; f.srcdoc = printHTML(src, w, h, title); let t = setTimeout(() => done('geht nicht'), 12000);
    f.onload = () => { const im = f.contentDocument?.images[0]; if (!im) { clearTimeout(t); done('geht nicht'); return; } const go = () => { clearTimeout(t); let opened = false; const w2 = f.contentWindow; w2.onbeforeprint = () => opened = true; try { w2.focus(); w2.print(); } catch { } setTimeout(() => done(opened ? 'ok' : 'geht nicht'), 600); }; im.complete ? go() : im.onload = go; }; document.body.append(f);
  });
}
export const printHTML = (src, w, h, title) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title><style>@page{size:${w}mm ${h}mm;margin:0}*{margin:0;padding:0}html,body{width:${w}mm;height:${h - 1}mm;overflow:hidden;background:#fff}img{display:block;width:${w}mm;height:${h}mm}</style></head><body><img src="${src}"></body></html>`;
export const saveCanvasPDF = async (c, w, h, name) => save(name + '.pdf', await imagePDF(c, w, h, name), 'application/pdf');
