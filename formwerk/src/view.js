// 3D-Ansicht. Zeichnet nur, wenn sich etwas ändert – im Stillstand 0 % GPU-Last.
import * as T from '../vendor/three.js';
T.BufferGeometry.prototype.computeBoundsTree = T.computeBoundsTree; T.BufferGeometry.prototype.disposeBoundsTree = T.disposeBoundsTree; T.Mesh.prototype.raycast = T.acceleratedRaycast;
export const C = { cyan: 0x19e3e6, mag: 0xff2a8d };

function matcap(plain) { // einmal gemalt statt Lichtberechnung je Pixel
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#15171f'; g.fillRect(0, 0, 256, 256);
  const ball = (x, y, r, l) => { const q = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, k] of l) q.addColorStop(o, k); g.fillStyle = q; g.fillRect(0, 0, 256, 256); };
  ball(108, 84, 190, [[0, '#f4f6fa'], [0.28, '#c3c9d4'], [0.62, '#767e8e'], [1, 'rgba(38,42,54,1)']]);
  if (plain) { ball(214, 178, 90, [[0, 'rgba(20,30,40,.30)'], [1, 'rgba(20,30,40,0)']]); } else { ball(214, 178, 74, [[0, 'rgba(255,60,150,.20)'], [1, 'rgba(255,42,141,0)']]); ball(38, 196, 84, [[0, 'rgba(40,225,230,.24)'], [1, 'rgba(25,227,230,0)']]); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
export function createView(el) {
  const rd = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); rd.setClearColor(0, 0); rd.localClippingEnabled = true; el.prepend(rd.domElement); const cv = rd.domElement;
  const scene = new T.Scene(), persp = new T.PerspectiveCamera(32, 1, 1, 5000), ortho = new T.OrthographicCamera(-1, 1, 1, -1, 1, 5000), root = new T.Group(), over = new T.Group(), grid = new T.Group(), sks = new T.Group(); scene.add(grid, root, sks, over);
  const cam = { yaw: -0.65, pitch: 0.5, h: 60, t: new T.Vector3(0, 0, 5), frame: null, ortho: false }; let W = 1, H = 1, dpr = Math.min(devicePixelRatio || 1, 2), low = false, ask = 0, moving = 0, slow = 0, frames = 0, onCam = () => { }, rad = 100, ctr = new T.Vector3();
  const clip = new T.Plane(new T.Vector3(0, 0, -1), 0); let sec = null;
  let mcP = null; const mc = matcap(); let mcN = mc; const edgeMat = new T.LineBasicMaterial({ color: 0x0a0b10 }), ghostMat = new T.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: T.DoubleSide }), hovMat = ghostMat.clone(); hovMat.opacity = 0.2; hovMat.color.set(0xffffff);
  const fat = new T.LineMaterial({ color: C.cyan, linewidth: 4, depthTest: true, polygonOffset: true, polygonOffsetFactor: -4 }), fatH = new T.LineMaterial({ color: 0xffffff, linewidth: 3 }), capMat = new T.MeshBasicMaterial({ color: C.mag, side: T.BackSide });
  const uOv = { value: 0 }, uLo = { value: 0 }; // Überhang: Grenzwert der Normalen, 0 = aus
  const bodyMat = () => { const m = new T.MeshMatcapMaterial({ matcap: mcN, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); m.onBeforeCompile = s => { s.uniforms.uOv = uOv; s.uniforms.uLo = uLo; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOv = vec2(normal.z, position.z);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vOv; uniform float uOv; uniform float uLo;').replace('#include <opaque_fragment>', 'if (uOv > 0.0 && vOv.x < -uOv && vOv.y > uLo) outgoingLight = mix(vec3(1.0, 0.02, 0.26), outgoingLight, 0.22);\n#include <opaque_fragment>'); }; return m; };
  const bodies = new Map(), geos = new Map(); let hov = null;

  const q = new T.Quaternion(), M = new T.Matrix4(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3();
  function basis() {
    if (cam.frame) { X.fromArray(cam.frame.x); Y.fromArray(cam.frame.y); Z.fromArray(cam.frame.z); }
    else { const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw); X.set(cy, sy, 0); Z.set(sy * cp, -cy * cp, sp); Y.crossVectors(Z, X); }
  }
  const active = () => cam.ortho || cam.frame ? ortho : persp;
  function place() {
    basis(); const c = active(); q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); c.quaternion.copy(q); hg.scale.setScalar(cam.h); for (const o of sgn.children) { o.scale.setScalar(cam.h * .03 * o.userData.w); o.quaternion.copy(q); } const far = rad * 4 + cam.h * 4 + ctr.distanceTo(cam.t); const d = c === persp ? cam.h / Math.tan(persp.fov * Math.PI / 360) : far;
    c.position.copy(cam.t).addScaledVector(Z, d); const dc = d + Z.dot(cam.t) - Z.dot(ctr);
    c.near = Math.max(c === persp ? cam.h * 0.02 : 0.1, dc - rad * 1.3); c.far = Math.max(c.near + 10, dc + rad * 1.3 + 50);
    if (c === persp) c.aspect = W / H; else { const a = W / H; c.left = -cam.h * a; c.right = cam.h * a; c.top = cam.h; c.bottom = -cam.h; } if (inset && !cam.frame) c.setViewOffset(W, H, 0, inset / 2, W, H); else if (c.view) c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  function draw() { ask = 0; place(); const t = performance.now(); rd.render(scene, active()); frames++; if (moving) { const g = draw.t ? t - draw.t : 0; if (g > 0 && g < 200) slow = slow * 0.85 + g * 0.15; if (slow > 26 && !low && dpr > 1) { low = true; rd.setPixelRatio(1); rd.setSize(W, H, false); render(); } draw.t = t; } onCam(cam); }
  const render = () => { if (!ask) ask = requestAnimationFrame(draw); };
  let calm; const touch = () => { moving = 1; clearTimeout(calm); calm = setTimeout(() => { moving = 0; draw.t = 0; slow = 0; if (low) { low = false; rd.setPixelRatio(dpr); rd.setSize(W, H, false); render(); } }, 180); render(); };
  new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; W = r.width; H = r.height; rd.setPixelRatio(low ? 1 : dpr); rd.setSize(W, H, false); for (const m of [fat, fatH]) m.resolution.set(W, H); draw(); }).observe(el);

  /* ---- Netze ---- */
  function geoOf(key, m) { let g = geos.get(key); if (g) { geos.delete(key); geos.set(key, g); return g; } if (!m) return null; const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(m.pos, 3)); b.setAttribute('normal', new T.BufferAttribute(m.nor, 3)); b.setIndex(new T.BufferAttribute(m.idx, 1)); const l = new T.BufferGeometry(); l.setAttribute('position', new T.BufferAttribute(m.lin, 3)); g = { b, l, m }; geos.set(key, g); return g; }
  function trimGeos() { if (geos.size < 80) return; const use = new Set([...bodies.values()].map(b => b.g)); for (const [k, g] of geos) { if (geos.size < 60) break; if (use.has(g)) continue; g.b.disposeBoundsTree?.(); g.b.dispose(); g.l.dispose(); geos.delete(k); } }
  /** Ersetzt nur Körper, deren Schlüssel sich geändert hat */
  function setBodies(list, lod, style) {
    const seen = new Set(); let changed = 0;
    for (const b of list) {
      if (b.err) continue; seen.add(b.id); const k = b.key + lod, g = geoOf(k, b.mesh); if (!g) continue; let o = bodies.get(b.id);
      if (!o) { o = { id: b.id, mesh: new T.Mesh(g.b, bodyMat()), lines: new T.LineSegments(g.l, edgeMat) }; o.mesh.userData.id = b.id; root.add(o.mesh, o.lines); bodies.set(b.id, o); }
      if (o.k !== k) { o.k = k; o.g = g; o.mesh.geometry = g.b; o.lines.geometry = g.l; if (o.cap) o.cap.geometry = g.b; changed++; } o.bb = b.bb; const s = style(b.id); o.mesh.material.color.set(s.color); o.mesh.visible = o.lines.visible = s.vis; if (o.cap) o.cap.visible = s.vis;
    }
    for (const [id, o] of bodies) if (!seen.has(id)) { root.remove(o.mesh, o.lines); if (o.cap) root.remove(o.cap); o.mesh.material.dispose(); bodies.delete(id); }
    trimGeos(); bounds(); applyClip(); hov = null; clear('hov'); render(); return changed;
  }
  const have = lod => [...geos.keys()].filter(k => k.endsWith(lod));
  function box() { const b = new T.Box3(); for (const o of bodies.values()) if (o.mesh.visible && o.bb) { b.expandByPoint(new T.Vector3(...o.bb[0])); b.expandByPoint(new T.Vector3(...o.bb[1])); } return b; }
  function bounds() { const q = box(); uLo.value = q.isEmpty() ? 0 : q.min.z + 0.25; const b = q.union(gb); b.getCenter(ctr); rad = b.getSize(new T.Vector3()).length() / 2 + 5; }
  function fit(anim = true) { const b = box(); if (b.isEmpty()) b.set(new T.Vector3(-30, -30, 0), new T.Vector3(30, 30, 20)); const c = b.getCenter(new T.Vector3()), r = Math.max(4, b.getSize(new T.Vector3()).length() / 2); go({ t: c, h: r * 1.12 * Math.max(1, H / W) }, anim); }
  let an = 0; function go(to, anim = true) { const id = ++an, a = { yaw: cam.yaw, pitch: cam.pitch, h: cam.h, t: cam.t.clone() }; if (to.yaw != null) { let d = to.yaw - a.yaw; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; to.yaw = a.yaw + d; } const set = k => { for (const n of ['yaw', 'pitch', 'h']) if (to[n] != null) cam[n] = a[n] + (to[n] - a[n]) * k; if (to.t) cam.t.lerpVectors(a.t, to.t, k); render(); }; if (!anim || matchMedia('(prefers-reduced-motion:reduce)').matches) return set(1); const t0 = performance.now(), st = () => { if (id !== an) return; const k = Math.min(1, (performance.now() - t0) / 260); set(1 - Math.pow(1 - k, 3)); if (k < 1) requestAnimationFrame(st); }; st(); }

  /* ---- Druckbett ---- */
  const TH = { g1: 0x5a6478, g2: 0x6d7890, e: 0x8b96ad }; let bedNow = null; const gb = new T.Box3(); function setBed([bx, by, bz], bad) {
    bedNow = [[bx, by, bz], bad];
    grid.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); grid.clear(); const p = [], m = [], x = bx / 2, y = by / 2; for (let i = -Math.floor(x / 10); i <= x / 10; i++) (i % 5 ? p : m).push(i * 10, -y, 0, i * 10, y, 0); for (let i = -Math.floor(y / 10); i <= y / 10; i++) (i % 5 ? p : m).push(-x, i * 10, 0, x, i * 10, 0);
    const add = (a, c, o) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); grid.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }))); }; add(p, TH.g1, 0.22); add(m, TH.g2, 0.42); const e = bad ? C.mag : TH.e; add([-x, -y, 0, x, -y, 0, x, -y, 0, x, y, 0, x, y, 0, -x, y, 0, -x, y, 0, -x, -y, 0], e, 1); if (bad) add([-x, -y, bz, x, -y, bz, x, -y, bz, x, y, bz, x, y, bz, -x, y, bz, -x, y, bz, -x, -y, bz, -x, -y, 0, -x, -y, bz, x, -y, 0, x, -y, bz, x, y, 0, x, y, bz, -x, y, 0, -x, y, bz], e, 0.5);
    add([0, 0, 0.02, x, 0, 0.02], C.mag, 0.9); add([0, 0, 0.02, 0, y, 0.02], C.cyan, 0.9); gb.set(new T.Vector3(-x, -y, 0), new T.Vector3(x, y, 1)); bounds(); render();
  }
  /* ---- Skizzen im Raum ---- */
  function setSketches(list) { sks.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); sks.clear(); for (const s of list) { const P = p => [0, 1, 2].map(i => s.pl.o[i] + s.pl.x[i] * p[0] + s.pl.y[i] * p[1] + s.pl.z[i] * 0.02), a = []; for (const l of s.lines) for (let i = 1; i < l.length; i++) a.push(...P(l[i - 1]), ...P(l[i])); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); sks.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: s.hot ? C.cyan : 0xb9c3d6, depthTest: !s.hot })));
      for (const f of s.fill || []) { const sh = new T.Shape(f.poly.map(p => new T.Vector2(...p))); sh.holes = f.holes.map(h => new T.Path(h.map(p => new T.Vector2(...p)))); const m = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: f.on ? 0.34 : 0.07, side: T.DoubleSide, depthTest: false })); m.matrixAutoUpdate = false; m.matrix.makeBasis(new T.Vector3(...s.pl.x), new T.Vector3(...s.pl.y), new T.Vector3(...s.pl.z)).setPosition(...s.pl.o); sks.add(m); } } render(); }

  /* ---- Auswahl ---- */
  const ray = new T.Raycaster(); ray.firstHitOnly = true; const nd = new T.Vector2(), PV = new T.Matrix4();
  function pick(x, y, want = 'any', px = 9) {
    place(); nd.set(x / W * 2 - 1, 1 - y / H * 2); const c = active(); ray.setFromCamera(nd, c); let hit = null;
    for (const o of bodies.values()) { if (!o.mesh.visible) continue; if (!o.g.b.boundsTree) o.g.b.computeBoundsTree({ indirect: true }); for (const h of ray.intersectObject(o.mesh, false)) { if (sec && clip.distanceToPoint(h.point) < 0) continue; if (!hit || h.distance < hit.distance) hit = Object.assign(h, { o }); } }
    if (want !== 'face') {
      PV.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const e = PV.elements, hw = W / 2, hh = H / 2; let best = px, bi = -1, bo = null, bu = null; const dv = hit ? hit.point.dot(Z) : -Infinity, tol = cam.h * 0.012 + 0.02;
      for (const o of bodies.values()) { if (!o.mesh.visible) continue; const l = o.g.m.lin; for (let i = 0; i < l.length; i += 6) {
        const pr = j => { const X = l[j], Y = l[j + 1], Z = l[j + 2], w = e[3] * X + e[7] * Y + e[11] * Z + e[15]; return [((e[0] * X + e[4] * Y + e[8] * Z + e[12]) / w + 1) * hw, (1 - (e[1] * X + e[5] * Y + e[9] * Z + e[13]) / w) * hh, w]; }, a = pr(i), b = pr(i + 3);
        if (Math.min(a[0], b[0]) > x + best || Math.max(a[0], b[0]) < x - best || Math.min(a[1], b[1]) > y + best || Math.max(a[1], b[1]) < y - best) continue; const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y); if (d >= best) continue;
        const tw = t * a[2] / ((1 - t) * b[2] + t * a[2]), u = [0, 1, 2].map(k => l[i + k] + (l[i + 3 + k] - l[i + k]) * tw); /* perspektivisch richtig */ if (u[0] * Z.x + u[1] * Z.y + u[2] * Z.z < dv - tol) continue; if (sec && clip.distanceToPoint(X.fromArray(u)) < 0) continue; best = d; bi = i / 3; bo = o; bu = u; } }
      basis(); if (bo) { const g = bo.g.m.eg; for (let k = 0; k < g.length; k += 2) if (bi >= g[k] && bi < g[k] + g[k + 1]) return { body: bo.id, kind: 'edge', i: k / 2, p: bu }; }
      if (want === 'edge') return null;
    }
    if (!hit) return null; const tri = hit.faceIndex * 3, g = hit.o.g.m.fg; for (let k = 0; k < g.length; k += 2) if (tri >= g[k] && tri < g[k] + g[k + 1]) return { body: hit.o.id, kind: 'face', i: k / 2, p: hit.point.toArray() }; return null;
  }
  function clear(tag) { for (const o of over.children.slice()) if (o.userData.tag === tag) { over.remove(o); o.geometry.dispose(); } }
  function mark(tag, l) {
    clear(tag); const lin = []; for (const s of l) { const o = bodies.get(s.body); if (!o) continue; const m = o.g.m; if (s.kind === 'face') { const a = m.fg[s.i * 2], n = m.fg[s.i * 2 + 1]; if (n == null) continue; const g = new T.BufferGeometry(); g.setAttribute('position', o.g.b.attributes.position); g.setIndex(new T.BufferAttribute(m.idx.subarray(a, a + n), 1)); const f = new T.Mesh(g, tag === 'hov' ? hovMat : ghostMat); f.raycast = () => { }; f.userData.tag = tag; over.add(f); } else { const a = m.eg[s.i * 2], n = m.eg[s.i * 2 + 1]; if (n != null) lin.push(...m.lin.subarray(a * 3, (a + n) * 3)); } }
    if (lin.length) { const g = new T.LineSegmentsGeometry(); g.setPositions(lin); const f = new T.LineSegments2(g, tag === 'hov' ? fatH : fat); f.raycast = () => { }; f.userData.tag = tag; over.add(f); } render();
  }
  function hover(p) { const k = p ? p.body + p.kind + p.i : ''; if (k === hov) return; hov = k; mark('hov', p ? [p] : []); }

  /* ---- Ziehpfeil ---- */
  const hg = new T.Group(); hg.visible = false; hg.renderOrder = 20; const hm = new T.MeshBasicMaterial({ color: C.mag, depthTest: false, transparent: true }), cone = new T.Mesh(new T.ConeGeometry(0.036, 0.1, 20), hm), stem = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.11, 10), hm); cone.position.y = 0.15; stem.position.y = 0.055; for (const m of [cone, stem]) { m.raycast = () => { }; m.renderOrder = 20; } hg.add(cone, stem); scene.add(hg); let hd = null, hdrag = null; const up3 = new T.Vector3(0, 1, 0), HN = new T.Vector3();
  function setHandle(h) { hd = h; hg.visible = !!h; if (h) { HN.fromArray(h.n); hg.quaternion.setFromUnitVectors(up3, HN); hg.position.fromArray(h.o).addScaledVector(HN, h.v * h.f); } render(); }
  const px = v => { const c = active(), q = v.clone().project(c); return [(q.x + 1) * W / 2, (1 - q.y) * H / 2]; };
  /** Bildschirmlage des Pfeils: Fuß, Spitze und Pixel je Millimeter entlang der Achse */
  const hpix = () => { place(); const a = hg.position.clone(), L = cam.h * 0.2, b = a.clone().addScaledVector(HN, L), p = px(a), q = px(b); return { p, q, d: [(q[0] - p[0]) / L, (q[1] - p[1]) / L] }; };
  const onHandle = (p, r) => { if (!hd || cam.frame) return false; const { p: a, q: b } = hpix(), dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]) < r; };

  /* ---- Schnittansicht ---- */
  function applyClip() { const pl = sec ? [clip] : null; for (const o of bodies.values()) { if ((o.mesh.material.clippingPlanes || null) !== pl) { o.mesh.material.clippingPlanes = pl; o.mesh.material.needsUpdate = true; } if (sec && !o.cap) { o.cap = new T.Mesh(o.g.b, capMat); o.cap.raycast = () => { }; o.cap.visible = o.mesh.visible; root.add(o.cap); } else if (!sec && o.cap) { root.remove(o.cap); o.cap = null; } } edgeMat.clippingPlanes = pl; capMat.clippingPlanes = pl; edgeMat.needsUpdate = capMat.needsUpdate = true; }
  function section(ax, f) { if (!ax) sec = null; else { const b = box(); if (b.isEmpty()) return; const i = 'XYZ'.indexOf(ax), n = [0, 0, 0]; basis(); if (!sec || sec.ax !== ax) section.sg = [X, Y, Z][2].getComponent(i) > 0 ? -1 : 1; n[i] = section.sg; const v = b.min.getComponent(i) + (b.max.getComponent(i) - b.min.getComponent(i)) * f; clip.normal.fromArray(n); clip.constant = -v * section.sg; /* die dem Betrachter zugewandte Hälfte fällt weg */ sec = { ax, v }; } applyClip(); render(); return sec?.v; }

  /* ---- Kamerasteuerung ---- */
  const ptr = new Map(); let mode = null, dn = null, hooks = {}, lastP = null; const per = () => 2 * cam.h / H;
  const pan = (dx, dy) => { basis(); cam.t.addScaledVector(X, -dx * per()).addScaledVector(Y, dy * per()); touch(); };
  const zoom = (k, x, y) => { const h = Math.max(0.5, Math.min(3000, cam.h * k)); k = h / cam.h; basis(); const u = (x - W / 2) * per(), v = (H / 2 - y) * per(); cam.t.addScaledVector(X, u * (1 - k)).addScaledVector(Y, v * (1 - k)); cam.h = h; touch(); };
  const xy = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  el.addEventListener('pointerdown', e => { if (e.target.closest('.hud')) return; an++; const p = xy(e); try { el.setPointerCapture(e.pointerId); } catch { } ptr.set(e.pointerId, p); if (ptr.size === 1) { dn = { p, moved: false, b: e.button, type: e.pointerType }; mode = e.button === 0 && onHandle(p, e.pointerType === 'mouse' ? 13 : 28) ? 'handle' : e.button === 1 || e.button === 2 || e.shiftKey && !hooks.sketch ? 'pan' : hooks.sketch ? 'sketch' : 'orbit'; if (mode === 'handle') { const h = hpix(); hdrag = { p, v: hd.v, d: h.d, f: hd.f }; dn.moved = true; } if (mode === 'sketch') hooks.sketch('down', p, e); } else { if (mode === 'sketch') hooks.sketch('cancel', p, e); mode = 'pinch'; dn && (dn.moved = true); } });
  el.addEventListener('pointermove', e => {
    const p = xy(e), o = ptr.get(e.pointerId); if (!o) { lastP = p; if (hooks.sketch) hooks.sketch('hover', p, e); else if (e.pointerType === 'mouse' && !e.target.closest('.hud')) { const h = onHandle(p, 13); hm.color.set(h ? 0xffffff : C.mag); el.style.cursor = h ? 'grab' : ''; if (hd) render(); if (h) hover(null); else hooks.hover?.(p); } return; }
    if (mode === 'pinch' && ptr.size === 2) { const [a, b] = [...ptr.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]), m0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; ptr.set(e.pointerId, p); const [c, d] = [...ptr.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]), m1 = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2]; pan(m1[0] - m0[0], m1[1] - m0[1]); if (d0 > 5 && d1 > 5) zoom(d0 / d1, ...m1); return; }
    const dx = p[0] - o[0], dy = p[1] - o[1]; if (dn && !dn.moved) { if (Math.hypot(p[0] - dn.p[0], p[1] - dn.p[1]) < (dn.type === 'mouse' ? 4 : 9)) return; dn.moved = true; hover(null); } ptr.set(e.pointerId, p);
    if (mode === 'handle') { const { d, v, f } = hdrag, l = d[0] * d[0] + d[1] * d[1]; if (l > 1e-4) { const n = v + ((p[0] - hdrag.p[0]) * d[0] + (p[1] - hdrag.p[1]) * d[1]) / l / f; hooks.handle?.(n, 1 / Math.sqrt(l)); } return; }
    if (mode === 'pan') pan(dx, dy); else if (mode === 'sketch') hooks.sketch('move', p, e); else if (mode === 'orbit') { cam.yaw -= dx * 0.0085; cam.pitch = Math.max(-1.5707, Math.min(1.5707, cam.pitch + dy * 0.0085)); touch(); }
  });
  const up = e => { if (!ptr.delete(e.pointerId)) return; const p = xy(e); if (mode === 'sketch') hooks.sketch(e.type === 'pointercancel' ? 'cancel' : 'up', p, e); else if (dn && !dn.moved && ptr.size === 0 && e.type === 'pointerup' && dn.b === 0) hooks.click?.(p, e, dn.type); if (mode === 'handle' && !ptr.size) { hdrag = null; hooks.handleEnd?.(); } if (!ptr.size) { mode = null; dn = null; } else if (ptr.size === 1 && mode === 'pinch') mode = 'none'; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('pointerleave', () => hover(null));
  el.addEventListener('wheel', e => { if (e.target.closest('.hud')) return; e.preventDefault(); an++; zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0016), ...xy(e)); }, { passive: false });

  let inset = 0, keep = null;
  function enter(pl, size) { if (!keep) keep = { yaw: cam.yaw, pitch: cam.pitch, h: cam.h, t: cam.t.clone() }; cam.frame = pl; cam.t.fromArray(pl.o); cam.h = size; render(); }
  function leave() { cam.frame = null; if (keep) { Object.assign(cam, { yaw: keep.yaw, pitch: keep.pitch, h: keep.h }); cam.t.copy(keep.t); keep = null; } render(); }
  /** Umrechnung Skizzenebene <-> Bildschirm (nur bei Draufsicht auf die Ebene) */
  const map = () => { const f = cam.frame; if (!f) return { W, H }; const d = [cam.t.x - f.o[0], cam.t.y - f.o[1], cam.t.z - f.o[2]], cx = d[0] * f.x[0] + d[1] * f.x[1] + d[2] * f.x[2], cy = d[0] * f.y[0] + d[1] * f.y[1] + d[2] * f.y[2], k = H / (2 * cam.h); return { k, W, H, cx, cy, to: p => [W / 2 + (p[0] - cx) * k, H / 2 - (p[1] - cy) * k], from: s => [(s[0] - W / 2) / k + cx, (H / 2 - s[1]) / k + cy] }; };
  const VIEWS = { oben: [0, Math.PI / 2], unten: [0, -Math.PI / 2], vorne: [0, 0], hinten: [Math.PI, 0], rechts: [Math.PI / 2, 0], links: [-Math.PI / 2, 0], iso: [-0.65, 0.5] };
  /* ---- Farbbild zum Prüfen ---- */
  let ht = null; const sgn = new T.Group(); sgn.renderOrder = 22; scene.add(sgn); const lin = v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  /** h: {id, pos, col(i) → [r,g,b], dsp, k}. Der Körper selbst bleibt als Umriss stehen */
  function heat(h) { if (ht) { scene.remove(ht.m); ht.m.geometry.dispose(); ht.m.material.dispose(); const o = bodies.get(ht.id); if (o) o.mesh.visible = o.lines.visible; ht = null; } if (h) { const o = bodies.get(h.id), n = h.pos.length / 3, g = new T.BufferGeometry(), c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const q = h.col(i); c[i * 3] = lin(q[0]); c[i * 3 + 1] = lin(q[1]); c[i * 3 + 2] = lin(q[2]); } g.setAttribute('position', new T.BufferAttribute(h.pos.slice(), 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); ht = { id: h.id, m: new T.Mesh(g, new T.MeshMatcapMaterial({ matcap: mcP ||= matcap(1), vertexColors: true, flatShading: true, side: T.DoubleSide })), pos: h.pos, dsp: h.dsp }; ht.m.frustumCulled = false; scene.add(ht.m); if (o) o.mesh.visible = false; if (h.dsp) bend(h.k || 0); } render(); }
  function bend(k) { if (!ht?.dsp) return; const a = ht.m.geometry.attributes.position, p = a.array; for (let i = 0; i < p.length; i++) p[i] = ht.pos[i] + ht.dsp[i] * k; a.needsUpdate = true; render(); }
  /** Zeichen im Raum: Kreuz mit Ring, immer sichtbar */
  function sign(l) { sgn.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); sgn.clear(); for (const s of l) { const a = [], r = 1; a.push(-1.8, 0, 0, -.35, 0, 0, .35, 0, 0, 1.8, 0, 0, 0, -1.8, 0, 0, -.35, 0, 0, .35, 0, 0, 1.8, 0); for (let i = 0; i < 40; i++) for (const j of [i, i + 1]) { const w = j / 20 * Math.PI; a.push(Math.cos(w) * r, Math.sin(w) * r, 0); } for (const [w, col] of [[1.04, 0x000000], [1, TH.plain ? 0xd23a12 : 0xffffff]]) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); const m = new T.LineSegments(g, new T.LineBasicMaterial({ color: col, depthTest: false, transparent: true })); m.position.fromArray(s.p); m.userData.w = w; m.renderOrder = 22; sgn.add(m); } } render(); }
  const focus = p => go({ t: new T.Vector3(...p), h: Math.max(2, Math.min(cam.h, box().getSize(new T.Vector3()).length() * .22)) });
  return { heat, bend, sign, focus, get heated() { return !!ht; }, mmPerPx: () => cam.h * 2 / H, theme: t => { Object.assign(TH, t); const m = t.plain ? mcP ||= matcap(1) : mc; mcN = m; for (const o of bodies.values()) o.mesh.material.matcap = m; if (bedNow) setBed(...bedNow); render(); }, project: v => px(new T.Vector3(...v)), el: cv, cam, render, setBodies, have, fit, setBed, setSketches, pick, mark, hover, setHandle, dump: () => [...bodies.values()].map(o => ({ id: o.id, k: o.k, bb: o.bb, mesh: o.g.m })),
    /** Flächen flacher als grad (gegen die Waagerechte) nach unten hin einfärben; liefert ihre Größe in mm² */
    overhang: grad => { uOv.value = grad ? Math.max(0.001, Math.cos((grad - 1) * Math.PI / 180)) : 0; render(); if (!grad) return 0; let A = 0; for (const o of bodies.values()) { if (!o.mesh.visible) continue; const { pos, idx } = o.g.m; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], nz = ux * vy - uy * vx, l = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, nz); if (l && nz / l < -uOv.value && (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 > uLo.value) A += l / 2; } } return A; }, handleAt: () => hd && hpix(), section, enter, leave, map, basis: () => { basis(); return { X, Y, Z }; }, look: n => { const [yaw, pitch] = VIEWS[n]; go({ yaw, pitch }); }, hooks: h => { hooks = h; }, onCam: f => { onCam = f; }, inset: v => { if (v !== inset) { inset = v; render(); } }, zoomBy: k => zoom(k, W / 2, H / 2), setOrtho: v => { cam.ortho = v; render(); }, stats: () => ({ frames, tris: [...bodies.values()].reduce((a, o) => a + (o.mesh.visible ? o.g.m.idx.length / 3 : 0), 0) }), fade: v => { root.traverse(o => { if (o.isMesh) { o.material.transparent = v; o.material.opacity = v ? 0.35 : 1; o.material.needsUpdate = true; } }); render(); }, drawNow: draw };
}
