// Zeichenbrett: Lineale an den Blatträndern, digitale Maßanzeige zum Eintippen und der geführte Ablauf
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const de = (v, n = 2) => (Math.abs(v) < .5 * 10 ** -n ? 0 : v).toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n, useGrouping: false }).replace('-', '−');
const OK = 'M5 12.500 10 17 19 7', DONE = new Set(['fillet', 'chamfer', 'hole', 'shell', 'linpat', 'circpat', 'mirror', 'thread', 'combine', 'split', 'text']);

export function createBrett(A) {
  const $ = id => document.getElementById(id), rX = $('rX'), rY = $('rY'), rO = $('rO'), el = $('digi'); let on = false, R = 24, key = '', stK = '', wahl = null, gepr = '', raus = '', gz = null, mode = '';
  const S = () => A.S(), small = () => innerWidth <= 800, css = v => getComputedStyle(document.body).getPropertyValue(v).trim();
  let C = {}; const farben = () => { C = { bg: css('--pan'), ink: css('--ink'), dim: css('--dim'), line: css('--line'), hi: css('--mg'), cy: css('--cy'), band: css('--fill') }; };

  /* ---------- Lineale ---------- */
  /** Maßstab beider Blattränder: aus der Skizze oder aus einer geraden 3D-Ansicht */
  function scale() {
    const m = A.view().map(); if (A.sk()) return m.k ? { W: m.W, H: m.H, x: { k: m.k, o: m.to([0, 0])[0], n: 'X' }, y: { k: -m.k, o: m.to([0, 0])[1], n: 'Y' } } : null;
    if (!A.view().cam.ortho) return null; const p = A.view().project([0, 0, 0]), e = [[100, 0, 0], [0, 100, 0], [0, 0, 100]].map(v => { const q = A.view().project(v); return [q[0] - p[0], q[1] - p[1]]; }), f = i => { const j = e.findIndex(v => Math.abs(v[1 - i]) < .5 && Math.abs(v[i]) > 1); return j < 0 ? null : { k: e[j][i] / 100, o: p[i], n: 'XYZ'[j] }; }, x = f(0), y = f(1); return x && y ? { W: m.W, H: m.H, x, y } : null;
  }
  function spanne() {
    if (A.sk()) { const s = S(), d = s.data; if (!d) return null; let P = []; const dims = s.sel.filter(id => s.con(id)); const ids = s.sel.filter(id => s.ent(id) || d.pts[id]); if (ids.length && !dims.length) P = s.extent(ids); else if (d.ents.length) P = s.extent(d.ents.filter(e => !e.k).map(e => e.id)); return P; }
    const b = A.hull(); return b && { X: [b[0][0], b[1][0]], Y: [b[0][1], b[1][1]], Z: [b[0][2], b[1][2]] };
  }
  function ruler(c, i, q, sp) {
    const D = Math.min(devicePixelRatio || 1, 2), n = i ? c.clientHeight : c.clientWidth; if (!n) return; const w = i ? R : n, h = i ? n : R; if (c.width !== Math.round(w * D) || c.height !== Math.round(h * D)) { c.width = Math.round(w * D); c.height = Math.round(h * D); } const g = c.getContext('2d'); g.setTransform(D, 0, 0, D, 0, 0); g.fillStyle = C.bg; g.fillRect(0, 0, w, h);
    const off = R, k = Math.abs(q.k), at = v => q.o + v * q.k - off, back = p => (p + off - q.o) / q.k, a = back(0), b = back(n), lo = Math.min(a, b), hi = Math.max(a, b), T = (x, y, t, al = 'center') => { g.save(); g.translate(x, y); if (i) g.rotate(-Math.PI / 2); g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); }, line = (p, l) => { i ? (g.moveTo(R - l, p), g.lineTo(R, p)) : (g.moveTo(p, R - l), g.lineTo(p, R)); };
    if (sp && sp[1] > sp[0]) { const u = at(sp[0]), v = at(sp[1]); g.fillStyle = C.band; i ? g.fillRect(0, Math.min(u, v), R, Math.abs(v - u)) : g.fillRect(Math.min(u, v), 0, Math.abs(v - u), R); }
    const big = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(v => v * k > 46) || 2000, sub = { 1: .1, 2: .5, 5: 1, 10: 1, 20: 5, 50: 10, 100: 10, 200: 50, 500: 100, 1000: 100, 2000: 500 }[big], fine = sub * k >= 4 ? sub : big / 2, mid = big / 2; g.strokeStyle = C.dim; g.lineWidth = 1; g.beginPath(); for (let j = Math.ceil(lo / fine - 1e-6), m = 0; j * fine <= hi && m < 2000; j++, m++) { const v = j * fine, p = Math.round(at(v)) + .5, B = Math.abs(v / big - Math.round(v / big)) < 1e-6, M = Math.abs(v / mid - Math.round(v / mid)) < 1e-6; line(p, B ? 11 : M ? 7 : 4); } g.stroke();
    let chip = null; if (sp && sp[1] > sp[0]) { g.font = '600 12px Saira,sans-serif'; const u = at(sp[0]), v = at(sp[1]), t = de(sp[1] - sp[0]), tw = g.measureText(t).width + 12; if (Math.abs(v - u) > tw + 6) chip = { t, tw, c: Math.max(tw / 2 + 1, Math.min(n - tw / 2 - 1, (u + v) / 2)) }; }
    g.font = '500 11px Saira,sans-serif'; g.fillStyle = C.ink; for (let v = Math.ceil(lo / big) * big; v <= hi; v += big) { const p = at(v); if (p > 14 && p < n - 14 && !(chip && Math.abs(p - chip.c) < chip.tw / 2 + 9)) T(i ? 7 : p, i ? p : 7, String(Math.round(v)).replace('-', '−')); }
    // Anfang und Ende des Teils, dazwischen die Länge
    if (sp && sp[1] > sp[0]) { const u = at(sp[0]), v = at(sp[1]); g.strokeStyle = C.cy; g.lineWidth = 2; g.beginPath(); line(u, 13); line(v, 13); g.stroke(); if (chip) { const { t, tw, c: c0 } = chip; g.font = '600 12px Saira,sans-serif'; g.fillStyle = C.cy; i ? g.fillRect(2, c0 - tw / 2, 16, tw) : g.fillRect(c0 - tw / 2, 2, tw, 16); g.fillStyle = C.bg; T(i ? 10.5 : c0, i ? c0 : 10.5, t); } }
    const G = A.sk() && S().guide.list()['xy'[i]] || []; g.fillStyle = C.cy; for (const v of G) { const p = at(v); g.beginPath(); i ? (g.moveTo(R, p), g.lineTo(R - 9, p - 5), g.lineTo(R - 9, p + 5)) : (g.moveTo(p, R), g.lineTo(p - 5, R - 9), g.lineTo(p + 5, R - 9)); g.fill(); }
    const z = A.sk() ? S().pos?.[i] : null; if (z != null) { const p = at(z); if (p > -2 && p < n + 2) { g.strokeStyle = C.hi; g.lineWidth = 1.6; g.beginPath(); line(p, 13); g.stroke(); g.fillStyle = C.hi; g.beginPath(); i ? (g.moveTo(R, p), g.lineTo(R - 7, p - 4), g.lineTo(R - 7, p + 4)) : (g.moveTo(p, R), g.lineTo(p - 4, R - 7), g.lineTo(p + 4, R - 7)); g.fill(); } }
    g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); i ? (g.moveTo(R - .5, 0), g.lineTo(R - .5, n)) : (g.moveTo(0, R - .5), g.lineTo(n, R - .5)); g.stroke();
  }
  let raf = 0; function paint() { if (on && !raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
  function draw() {
    if (!on || !A.doc()) return; const q = scale(), v = !q; if (rX.hidden !== v) { rX.hidden = rY.hidden = rO.hidden = v; document.body.classList.toggle('rl', !v); } if (q) { const sp = spanne(), f = a => sp && (A.sk() ? sp[a === q.x ? 'X' : 'Y'] : sp[a.n]); ruler(rX, 0, q.x, f(q.x)); ruler(rY, 1, q.y, f(q.y)); rO.textContent = 'mm'; } digi();
  }
  /** Aus dem Lineal ziehen: Hilfslinie. Antippen: Lage eintippen. Zurück aufs Lineal: löschen */
  for (const [c, i] of [[rX, 0], [rY, 1]]) {
    const val = e => { const r = $('vp').getBoundingClientRect(), p = [e.clientX - r.left, e.clientY - r.top]; return { p, q: A.view().map().from?.(p) }; };
    c.addEventListener('pointerdown', e => { if (!A.sk()?.open || e.button) return; e.preventDefault(); c.setPointerCapture(e.pointerId); const { q } = val(e), ax = 'xy'[i], G = S().guide.list()[ax], k = A.view().map().k, h = G.find(v => Math.abs(v - q[i]) * k < 8); gz = { i, h, ax: h != null ? ax : 'yx'[i], x: e.clientX, y: e.clientY, v: null }; });
    c.addEventListener('pointermove', e => { if (!gz || gz.i !== i) return; if (!gz.m && Math.hypot(e.clientX - gz.x, e.clientY - gz.y) < 6) return; gz.m = 1; const { p, q } = val(e), j = gz.ax === 'x' ? 0 : 1; gz.v = gz.h != null ? p[1 - gz.i] < R && Math.abs(e.clientX - gz.x) + Math.abs(e.clientY - gz.y) < 1 ? null : S().guide.near(gz.ax, q[j]) : p[j] < R ? null : S().guide.near(gz.ax, q[j]); S().guideTmp(gz.v == null ? null : [gz.ax, gz.v]); fly(gz.v, e); });
    const up = e => { if (!gz || gz.i !== i) return; const z = gz; gz = null; S().guideTmp(null); fly(null); if (e.type === 'pointercancel') return; if (z.m) { if (z.v != null) S().guide.set(z.ax, z.v, z.h); return; } if (z.h != null) { const r = c.getBoundingClientRect(), b = $('vp').getBoundingClientRect(); A.ask({ x: i ? 90 : e.clientX - b.left, y: i ? e.clientY - b.top : 52, v: de(z.h, 3).replace(/,?0+$/, ''), unit: 'mm' }, v => { if (v === '') { S().guide.set(z.ax, null, z.h); return; } const n = A.num(v); if (n != null) S().guide.set(z.ax, n, z.h); }); A.toast('Lage eintippen. Feld leeren und OK löscht die Hilfslinie.'); return; } A.toast('Aus dem Lineal ins Blatt ziehen, dann entsteht eine Hilfslinie'); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  }
  let fl = null; function fly(v, e) { if (v == null) { fl?.remove(); fl = null; return; } if (!fl) { fl = document.createElement('div'); fl.className = 'hud gfl'; $('vp').append(fl); } const r = $('vp').getBoundingClientRect(); fl.textContent = de(v) + ' mm'; fl.style.left = e.clientX - r.left + 14 + 'px'; fl.style.top = e.clientY - r.top + 14 + 'px'; }

  /* ---------- Digitalanzeige ---------- */
  const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  function inhalt() {
    if (A.sk()) return A.sk().open ? S().live() : null; const b = A.hull(), f = (k, l, v) => ({ k, l, v, u: 'mm', ro: 1 }); return b ? { mode: 'teil', t: A.einzeln() ? 'Körper, Hülle' : 'Teil, Hülle', f: [0, 1, 2].map(i => f('XYZ'[i], 'XYZ'[i], b[1][i] - b[0][i])) } : { mode: 'leer', t: 'Noch kein Teil', f: [] };
  }
  const HINT = { draw: 'Maus gibt die Richtung, Zahl tippen gibt das Maß. Enter setzt.', start: 'Antippen oder Lage eintippen und Enter.', sel: 'Wert ändern trägt das Maß ein.', dim: 'Wert ändern und Enter.', pos: '', teil: '', leer: '' };
  function digi() {
    const D = inhalt(), box = el.querySelector('.dg'); if (!box) return; const k = D ? D.mode + D.t + D.f.map(f => f.k + (f.ro ? 1 : 0)).join() : '-'; mode = D?.mode || '';
    if (k !== key) { const foc = box.contains(document.activeElement) ? document.activeElement.dataset.k : null; key = k; box.innerHTML = D ? `<h2>${esc(D.t)}</h2><div class="dgF n${D.f.length}">${D.f.map(f => `<label><span>${esc(f.l)}</span><input data-k="${f.k}" inputmode="decimal" autocomplete="off" spellcheck="false" ${f.ro ? 'readonly tabindex="-1"' : ''}><u>${f.u}</u></label>`).join('')}</div>${HINT[D.mode] ? `<p>${HINT[D.mode]}</p>` : ''}` : ''; if (foc) { const n = box.querySelector(`[data-k="${foc}"]:not([readonly])`) || box.querySelector('input:not([readonly])'); n?.focus({ preventScroll: true }); n?.select(); } }
    if (D) for (const f of D.f) { const i = box.querySelector(`[data-k="${f.k}"]`); if (!i || i === document.activeElement && i.dataset.d) continue; const t = f.t != null ? f.t : de(f.v, f.u === '°' && Math.abs(f.v) >= 100 ? 1 : 2); if (i.value !== t) { i.value = t; if (i === document.activeElement) i.select(); } i.classList.toggle('fest', f.t != null); }
    ablauf();
  }
  el.addEventListener('input', e => { const i = e.target, k = i.dataset.k; if (!k) return; i.dataset.d = 1; if (mode === 'draw' || mode === 'start') S().lock(k, i.value.trim()); });
  const fertig = i => { delete i.dataset.d; };
  el.addEventListener('focusin', e => { if (e.target.dataset.k && !e.target.readOnly) e.target.select(); });
  el.addEventListener('focusout', e => { const i = e.target; if (!i.dataset.k || !i.dataset.d) return; fertig(i); if (mode === 'sel' || mode === 'dim') { S().setSel(i.dataset.k, i.value.trim().replace('−', '-')); key = ''; } paint(); });
  el.addEventListener('keydown', e => { const i = e.target; if (!i.dataset.k) return; e.stopPropagation(); if (e.key === 'Tab' && (mode === 'draw' || mode === 'start')) { const l = [...el.querySelectorAll('input:not([readonly])')]; e.preventDefault(); const n = l[(l.indexOf(i) + (e.shiftKey ? -1 : 1) + l.length) % l.length]; n.focus({ preventScroll: true }); n.select(); } else if (e.key === 'Escape') { delete i.dataset.d; i.blur(); if (A.sk()) { if (S().drawing) S().esc(); else S().lock(i.dataset.k, null); } key = ''; paint(); } else if (e.key === 'Enter') { e.preventDefault(); const k = i.dataset.k, v = i.value.trim().replace('−', '-'), d = i.dataset.d; delete i.dataset.d; if (mode === 'draw' || mode === 'start') { if (d) S().lock(k, v); S().place(); const weiter = S().drawing; key = ''; draw(); if (weiter) { const n = el.querySelector('input:not([readonly])'); n?.focus({ preventScroll: true }); n?.select(); } else document.activeElement?.blur?.(); } else if (mode === 'sel' || mode === 'dim') { if (d) S().setSel(k, v); i.blur(); key = ''; paint(); } } });
  /** Ziffer beim Zeichnen: springt ins erste Feld. Gibt true zurück, wenn die Taste verbraucht ist */
  function taste(e) { if (!on || el.hidden || !el.offsetParent || !/^[0-9,.]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return false; if (!(mode === 'draw' || (mode === 'sel' || mode === 'dim') && e.key !== '0')) return false; draw(); const i = el.querySelector('input:not([readonly])'); if (!i) return false; e.preventDefault(); i.focus({ preventScroll: true }); i.value = e.key; i.dataset.d = 1; i.setSelectionRange(1, 1); if (mode === 'draw') S().lock(i.dataset.k, e.key); return true; }

  /* ---------- Ablauf ---------- */
  let sR = -1, sV = ''; const stand = () => { const r = A.rev(); if (r !== sR) { sR = r; sV = A.stand(); } return sV; };
  function schritte() {
    if (A.sk()) { const u = A.sk().ui || {}, lo = S().data ? S().loose() : 0, ok = u.regions > 0, n = u.dof || 0; return [
      { t: 'Umriss zeichnen', ok: !u.empty, s: 'Womit anfangen?', b: [['Rechteck', () => S().tool('crect')], ['Kreis', () => S().tool('circle')], ['Linie', () => S().tool('line')], ['Freihand', () => S().tool('free')]] },
      { t: 'Umriss schließen', ok: ok && !lo, s: lo ? lo === 1 ? 'Ein Ende ist offen' : `${lo} Enden sind offen` : 'Nur geschlossene Umrisse werden zum Körper', b: [['Lücken schließen', () => S().tidy()], ['Weiter zeichnen', () => S().tool('line')]] },
      { t: 'Bemaßen', ok: !u.empty && !n && u.ok !== false, s: u.ok === false ? 'Zwei Maße widersprechen sich, rot markiert' : n ? n === 1 ? 'Ein Maß oder eine Lage fehlt noch' : `${n} Maße oder Lagen fehlen noch` : 'Alles bestimmt', b: [['Rest automatisch', () => A.autoDim()], ['Selbst bemaßen', () => S().tool('dim')]] },
      { t: 'Zum Körper machen', ok: false, s: n ? 'Geht auch mit fehlenden Maßen' : 'Umriss ist voll bestimmt', b: [['Skizze fertig', () => { const { id, isNew } = A.sk(); A.endSketch(true); if (!isNew && ok && !A.doc().features.some(f => f.type !== 'sketch' && JSON.stringify(f).includes(`"${id}"`))) A.start('extrude'); }]] }]; }
    const F = A.doc().features, B = A.bodies(), d = stand(); return [
      { t: 'Grundkörper', ok: B > 0, s: B || !F.some(f => f.type === 'sketch') ? 'Umriss zeichnen oder fertige Form nehmen' : 'Der Umriss ist da, jetzt bekommt er Höhe', b: [...(!B && F.some(f => f.type === 'sketch') ? [['Extrudieren', () => A.start('extrude')]] : []), ['Skizze', () => A.start('sketch')], ['Formen', () => A.formen()], ['Quader', () => A.start('box')]] },
      { t: 'Ausarbeiten', ok: B > 0 && F.some(f => DONE.has(f.type)), s: 'Kanten runden, bohren, aushöhlen', b: [['Runden', () => A.start('fillet')], ['Bohrung', () => A.start('hole')], ['Aushöhlen', () => A.start('shell')]] },
      { t: 'Prüfen', ok: B > 0 && gepr === d, s: 'Masse, Wandstärke und Belastung', b: [['Kennwerte', () => A.pruef('kenn')], ['Wandstärke', () => A.pruef('wand')], ['Belastung', () => A.pruef('last')]] },
      { t: 'Ausgeben', ok: B > 0 && raus === d, s: 'Zeichnung für Papier, STL oder 3MF für den Drucker', b: [['Zeichnung', () => { raus = d; A.zeichnung(); }], ['Export', () => { raus = d; A.export(); }]] }];
  }
  let L = []; function ablauf() {
    L = schritte(); const now = L.findIndex(x => !x.ok), art = A.sk() ? 's' : 'm'; if (wahl && wahl.art !== art) wahl = null; const w = wahl?.i ?? now, k = art + w + L.map(x => +x.ok + x.s).join('|'); if (k === stK) return; stK = k; const o = el.querySelector('.ab');
    o.innerHTML = `<ol>${L.map((x, i) => `<li class="${x.ok ? 'ok' : ''}${i === w ? ' now' : ''}"><button data-i="${i}" aria-expanded="${i === w}"><i>${x.ok ? ic(OK) : i + 1}</i>${esc(x.t)}</button>${i === w ? `<div><span>${esc(x.s)}</span><p>${x.b.map(([l], j) => `<button class="btn${j || x.ok ? '' : ' hot'}" data-b="${i}.${j}">${esc(l)}</button>`).join('')}</p></div>` : ''}</li>`).join('')}</ol>`;
  }
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.i) { const i = +b.dataset.i; wahl = wahl?.i === i ? null : { i, art: A.sk() ? 's' : 'm' }; stK = ''; ablauf(); } else if (b.dataset.b) { const [i, j] = b.dataset.b.split('.').map(Number); wahl = null; L[i].b[j][1](); paint(); } });
  new ResizeObserver(() => document.body.style.setProperty('--dg', (el.hidden ? 0 : el.offsetHeight) + 'px')).observe(el);
  new ResizeObserver(paint).observe($('vp'));
  return {
    get on() { return on; }, paint, taste, geprueft() { gepr = stand(); paint(); },
    apply(v) { on = v === 'papier'; document.body.classList.toggle('br', on); el.hidden = !on; S().board = on; key = stK = ''; if (!on) { rX.hidden = rY.hidden = rO.hidden = true; document.body.classList.remove('rl'); document.body.style.setProperty('--dg', '0px'); return; } R = small() ? 20 : 24; document.body.style.setProperty('--rl', R + 'px'); farben(); if (!el.firstChild) el.innerHTML = '<div class="dg" aria-live="off"></div><div class="ab"></div>'; paint(); },
    get rand() { return on && !rX.hidden ? R : 0; },
  };
}
