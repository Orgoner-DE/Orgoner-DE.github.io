// MIDI-Geräte: Erkennung, Profile und Anlernen.
// Profile: Akai APC mini mk2 / mk1 (Raster + LEDs, eigene Klasse Apc), Akai MPC (Classic-Notenbelegung oder
// chromatisch), Traktor Kontrol S3 (MIDI-Modus, feste Herstellerbelegung → anlernen), M-Audio Trigger Finger,
// Standard (Startnote). Jede Taste/jeder Regler lässt sich pro Gerät einer Funktion zuweisen.

const range = (a, n) => Array.from({ length: n }, (_, k) => a + k);

export const PROFILES = {
  generic: { name: 'Standard (Startnote)', kind: 'notes', hint: 'Spielt ab der Startnote (MIDI-Menü) die 16 Pads der Bank. Andere Belegung: Pads anlernen.' },
  apc2: { name: 'Akai APC mini mk2', kind: 'apc', variant: 'mk2', hint: 'RGB-LEDs, 5 Modi über Scene 1–5, Fader 1–8 + Master. Am Gerät den normalen Session-Modus verwenden.' },
  apc1: { name: 'Akai APC mini (mk1)', kind: 'apc', variant: 'mk1', hint: 'LEDs in Grün, Rot und Gelb; Bedienung wie mk2 (Scene-Tasten = Modi, Fader 1–8 + Master).' },
  mpc: { name: 'Akai MPC (Classic-Belegung)', kind: 'pads', notes: [37, 36, 42, 82, 40, 38, 46, 44, 48, 47, 45, 43, 49, 55, 51, 53],
    hint: 'MPC als MIDI-Controller: Pads in der Notenbelegung „Classic MPC“ (Pad 1 = 37, Pad 2 = 36 …). Abweichende Belegung: Pads anlernen.' },
  mpcchrom: { name: 'MPC / MPD / Pad-Controller (chromatisch ab 36)', kind: 'pads', notes: range(36, 16),
    hint: 'Pad 1 = Note 36 (C1) … Pad 16 = Note 51, unten links beginnend.' },
  s3: { name: 'Native Instruments Traktor Kontrol S3', kind: 'learn',
    hint: 'MIDI-Modus: linke FLX-Taste gedrückt halten und das S3 einstecken – die Pads blinken kurz grün. Die Belegung ist fest im Gerät, deshalb einmal die 16 Performance-Pads (beide Decks) und die gewünschten Tasten/Fader anlernen. Als Audio-Interface nutzt Android das S3 automatisch.' },
  tf: { name: 'M-Audio Trigger Finger', kind: 'pads', notes: range(36, 16),
    hint: 'Voreinstellung Noten 36–51. Je nach Preset senden die Pads andere Noten – dann Pads anlernen. Fader und Regler unter „Funktion anlernen“ zuweisen.' },
};

export function detectProfile(name) {
  const n = String(name || '');
  if (/apc\s*mini\s*mk\s*2/i.test(n)) return /notes|midiin2|midiout2|\(2\)| 2$/i.test(n) ? 'generic' : 'apc2';
  if (/apc\s*mini/i.test(n)) return 'apc1';
  if (/traktor|kontrol\s*s3/i.test(n)) return 's3';
  if (/trigger\s*finger/i.test(n)) return 'tf';
  if (/\bmpc\b|mpc\d|\bforce\b/i.test(n)) return 'mpc';
  if (/\bmpd\d*|\bmpk\b|pad ?control/i.test(n)) return 'mpcchrom';
  return 'generic';
}

// Anlernbare Funktionen: [id, Beschriftung, Art] – Art: pad | button | abs (0–127) | rel (Endlos-Regler)
export const ACTIONS = [
  ...range(0, 16).map((k) => [`pad:${k}`, `Pad ${k + 1}`, 'pad']),
  ['play', 'Play / Stop', 'button'], ['stop', 'Stop', 'button'], ['rec', 'Aufnahme', 'button'], ['metro', 'Metronom', 'button'], ['tap', 'Tap-Tempo', 'button'],
  ['bankPrev', 'Bank ◀', 'button'], ['bankNext', 'Bank ▶', 'button'], ['ptnPrev', 'Pattern ◀', 'button'], ['ptnNext', 'Pattern ▶', 'button'],
  ['gen', 'Beat würfeln', 'button'], ['shouts', 'Shouts in den Beat', 'button'], ['undo', 'Rückgängig', 'button'], ['full', 'Full Level', 'button'], ['repeat', 'Note Repeat 1/16', 'button'],
  ...range(0, 8).map((k) => [`vol:${k}`, `Level Pad ${k + 1}`, 'abs']),
  ['master', 'Master-Lautstärke', 'abs'], ['swing', 'Swing', 'abs'], ['tempo', 'Tempo (60–180)', 'abs'], ['ptnScroll', 'Pattern (Endlos-Regler)', 'rel'], ['bankScroll', 'Bank (Endlos-Regler)', 'rel'],
];
const KIND = Object.fromEntries(ACTIONS.map(([id, , k]) => [id, k]));
export const actionLabel = (id) => (ACTIONS.find(([a]) => a === id) || [id, id])[1];

const STORE = 'bap50.midi.v2';
function load() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (_) { return {}; } }

export function keyText(key) {
  const m = /^([nc])(\d+):(\d+)$/.exec(key || '');
  if (!m) return key || '–';
  return `${m[1] === 'n' ? 'Note' : 'CC'} ${m[3]} · Kanal ${+m[2] + 1}`;
}

export class MidiHub {
  constructor(api) {
    this.api = api;
    this.store = load();
    this.devs = new Map(); // id → { id, name }
    this.learn = null; // { dev?, action } | { mode: 'pads', k }
    this.last = null;
    this.listeners = new Set();
    this.held = new Map();
    this.lastCc = new Map();
  }

  save() { try { localStorage.setItem(STORE, JSON.stringify(this.store)); } catch (_) { /* egal */ } }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  notify() { for (const fn of this.listeners) { try { fn(); } catch (_) { /* egal */ } } }

  setDevices(list) {
    this.devs = new Map(list.map((d) => [String(d.id), { id: String(d.id), name: d.name || 'MIDI-Gerät' }]));
    this.notify();
  }

  entry(name) { return (this.store[name] = this.store[name] || { profile: 'auto', map: {} }); }
  chosen(name) { return (this.store[name] && this.store[name].profile) || 'auto'; }
  profileOf(name) { const c = this.chosen(name); return c === 'auto' || !PROFILES[c] ? detectProfile(name) : c; }
  setProfile(name, p) { this.entry(name).profile = p; this.save(); this.notify(); }
  mapOf(name) { return (this.store[name] && this.store[name].map) || {}; }
  clearMap(name) { this.entry(name).map = {}; this.save(); this.notify(); }

  startLearn(action) { this.learn = { action }; this.notify(); }
  startPadWizard() { this.learn = { mode: 'pads', k: 0 }; this.notify(); }
  cancelLearn() { this.learn = null; this.notify(); }

  assign(name, key, action) {
    const map = this.entry(name).map;
    // eine Funktion je Taste; Pads und Knöpfe dürfen mehrfach belegt sein (z. B. zwei Geräte)
    map[key] = action;
    this.save();
  }

  // data: [status, d1, d2]; liefert true, wenn verarbeitet (sonst übernimmt die Standardbelegung)
  handle(devId, data) {
    const dev = this.devs.get(String(devId)) || { id: String(devId), name: 'MIDI-Gerät' };
    const st = data[0];
    if (st >= 0xf0) return false;
    const [, d1, d2 = 0] = data;
    const cmd = st & 0xf0;
    const ch = st & 15;
    const on = cmd === 0x90 && d2 > 0;
    const off = cmd === 0x80 || (cmd === 0x90 && d2 === 0);
    const cc = cmd === 0xb0;
    if (!on && !off && !cc) return false;
    const key = `${cc ? 'c' : 'n'}${ch}:${d1}`;
    if (on || cc) { this.last = { dev: dev.name, key, val: d2, at: Date.now() }; this.api.monitor && this.api.monitor(); }
    const prof = this.profileOf(dev.name);

    // Anlernen
    if (this.learn && (on || (cc && d2 > 0))) {
      if (this.learn.mode === 'pads') {
        if (cc) return true; // Pads senden Noten
        this.assign(dev.name, key, `pad:${this.learn.k}`);
        this.api.padDown(this.learn.k, d2, 'learn');
        this.api.padUp('learn');
        this.learn.k++;
        if (this.learn.k >= 16) { this.learn = null; this.api.toast(`${dev.name}: 16 Pads angelernt`); }
        this.notify();
        return true;
      }
      const kind = KIND[this.learn.action];
      if ((kind === 'abs' || kind === 'rel') && !cc) return true; // Regler brauchen CC
      this.assign(dev.name, key, this.learn.action);
      this.api.toast(`${actionLabel(this.learn.action)} ← ${dev.name} ${keyText(key)}`);
      this.learn = null;
      this.notify();
      return true;
    }
    if (this.learn && off) return true;

    // APC: Raster, Tasten und Fader übernimmt die APC-Steuerung
    if (PROFILES[prof] && PROFILES[prof].kind === 'apc' && this.api.apcHandles(dev, prof)) {
      const act = this.mapOf(dev.name)[key];
      if (!act) { this.api.apc(data); return true; }
    }

    const act = this.mapOf(dev.name)[key];
    if (act) return this.run(act, { on, off, cc, val: d2, key: dev.id + key });

    const P = PROFILES[prof];
    if (P && P.notes && !cc) {
      const k = P.notes.indexOf(d1);
      if (k >= 0) {
        if (on) this.api.padDown(k, d2, dev.id + key);
        else this.api.padUp(dev.id + key);
        return true;
      }
    }
    return false;
  }

  run(act, { on, off, cc, val, key }) {
    const A = this.api;
    const kind = KIND[act];
    if (kind === 'pad') {
      const k = +act.split(':')[1];
      const press = on || (cc && val > 0);
      const release = off || (cc && val === 0);
      if (press) A.padDown(k, cc ? 110 : val, key);
      else if (release) A.padUp(key);
      return true;
    }
    if (kind === 'button') {
      // Tasten senden Note-On oder CC 127; Auslösen nur beim Drücken
      const prev = this.lastCc.get(key) || 0;
      if (cc) this.lastCc.set(key, val);
      if (on || (cc && val >= 64 && prev < 64)) A.action(act);
      return true;
    }
    if (kind === 'abs' && cc) { A.value(act, val / 127); return true; }
    if (kind === 'rel' && cc) {
      const d = val === 64 || val === 0 ? 0 : val < 64 ? 1 : -1;
      if (d) A.action(act === 'ptnScroll' ? (d > 0 ? 'ptnNext' : 'ptnPrev') : (d > 0 ? 'bankNext' : 'bankPrev'));
      return true;
    }
    return true;
  }
}
