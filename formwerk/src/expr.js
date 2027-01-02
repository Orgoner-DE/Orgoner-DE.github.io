// Ausdrücke wie "breite/2 + 3" – eigener Parser, kein eval.
const FN = {
  sin: a => Math.sin(a * Math.PI / 180), cos: a => Math.cos(a * Math.PI / 180), tan: a => Math.tan(a * Math.PI / 180),
  asin: a => Math.asin(a) * 180 / Math.PI, acos: a => Math.acos(a) * 180 / Math.PI, atan: a => Math.atan(a) * 180 / Math.PI,
  sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, min: Math.min, max: Math.max, wurzel: Math.sqrt,
};
const TOK = /\s*(?:(\d+(?:[.,]\d+)?|[.,]\d+)|([A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß]*)|(.))/gy;

function tokens(s) {
  const out = []; TOK.lastIndex = 0; let m;
  s = s.trim();
  while (TOK.lastIndex < s.length && (m = TOK.exec(s))) {
    if (m[1]) out.push({ n: parseFloat(m[1].replace(',', '.')) });
    else if (m[2]) out.push({ id: m[2] });
    else if (m[3].trim()) out.push({ op: m[3] });
  }
  return out;
}

/** Wertet einen Ausdruck aus. vars: name -> Zahl. Funktionsargumente werden mit ; getrennt. */
export function evalExpr(src, vars = {}) {
  if (typeof src === 'number') return src;
  const plain = Number(src); if (src !== '' && src != null && !Number.isNaN(plain)) return plain;
  const t = tokens(String(src ?? '')); let i = 0;
  if (!t.length) throw new Error('Wert fehlt');
  const isOp = o => t[i] && t[i].op === o;
  const sum = () => { let v = mul(); while (isOp('+') || isOp('-')) { const o = t[i++].op, r = mul(); v = o === '+' ? v + r : v - r; } return v; };
  const mul = () => { let v = un(); while (isOp('*') || isOp('/')) { const o = t[i++].op, r = un(); if (o === '/' && r === 0) throw new Error('Division durch 0'); v = o === '*' ? v * r : v / r; } return v; };
  const un = () => { if (isOp('-')) { i++; return -un(); } if (isOp('+')) { i++; return un(); } return pow(); };
  const pow = () => { const b = atom(); if (isOp('^')) { i++; return Math.pow(b, un()); } return b; };
  const atom = () => {
    const k = t[i++]; if (!k) throw new Error('Ausdruck unvollständig');
    if (k.n !== undefined) { if (t[i] && (t[i].id === 'mm' || t[i].id === 'cm') && !(t[i].id in vars)) return t[i++].id === 'cm' ? k.n * 10 : k.n; return k.n; }
    if (k.op === '(') { const v = sum(); if (!isOp(')')) throw new Error('Klammer fehlt'); i++; return v; }
    if (k.id) {
      if (isOp('(')) {
        const f = FN[k.id]; if (!f) throw new Error('Unbekannte Funktion ' + k.id);
        i++; const a = [sum()]; while (isOp(';')) { i++; a.push(sum()); }
        if (!isOp(')')) throw new Error('Klammer fehlt'); i++; return f(...a);
      }
      if (Object.hasOwn(vars, k.id)) return vars[k.id];
      if (k.id === 'pi') return Math.PI;
      throw new Error('Unbekannt: ' + k.id);
    }
    throw new Error('Unerwartet: ' + k.op);
  };
  const v = sum();
  if (i < t.length) throw new Error('Unerwartet: ' + (t[i].op || t[i].id || t[i].n));
  if (!Number.isFinite(v)) throw new Error('Kein gültiger Wert');
  return v;
}

/** Löst Parameter in beliebiger Reihenfolge auf und erkennt Zirkelbezüge. */
export function resolveParams(params) {
  const vars = {}, errs = {}; let open = params.slice(), before;
  do {
    before = open.length;
    open = open.filter(p => { try { vars[p.name] = evalExpr(p.expr, vars); return false; } catch (e) { errs[p.name] = e.message; return true; } });
  } while (open.length && open.length < before);
  const names = new Set(open.map(p => p.name));
  for (const k in errs) if (!names.has(k)) delete errs[k];
  return { vars, errs };
}
/** Ersetzt einen Parameternamen in einem Ausdruck (beim Umbenennen). */
export const renameIn = (s, a, b) => typeof s === 'string' ? s.replace(/[A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß]*/g, w => w === a ? b : w) : s;
