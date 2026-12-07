#!/usr/bin/env python3
"""Build the pack "Shouts & Sounds" (ss) for BAP-50: 64 real CC0 recordings on banks U–X.

  U  Shouts 2        – shouts and short phrases (Karoryfer 272 Merry Orks), gang stacks, low versions
  V  Vocal Chops     – sung "ah" in C minor (Legato Vocal Tutorial), long/reverse/stutter, vowel chops
  W  Percussion Plus – agogo, woodblock, triangle, tambourine, shaker, cabasa, claves, bongos, conga,
                       darbuka, anvil, brake drum, vibraslap, ratchet (VCSL)
  X  Melodie Plus    – cowbell notes for melodies (Cowsynth), glockenspiel, tubular bell, marimba,
                       kalimba, ocarina, hand chime (VCSL), cello pizzicato, bass guitar (Growlybass),
                       flexatone, wind chimes

Every pitched recording is measured (YIN) and tuned exactly to its note (C minor). Phrases that
quote well-known songs and profane lines of the source library are left out on purpose.

Usage: python3 build_pack_ss.py          (needs build_pack_kz.py next to it, ffmpeg, git, curl)
"""
import json
import os
import re
import subprocess

import numpy as np

import build_pack_kz as K
from build_pack_kz import (SR, SAMPLES_DIR, ext, tuned, to_note, shape, compress, reverb, fft_filter, resample, norm,
                           finish, write_wav, drive, crush, mix, vowel, shout)

K.EXT["growly"] = ("https://raw.githubusercontent.com/sfzinstruments/karoryfer.growlybass/master/",
                   "Karoryfer Growlybass – E-Bass (sfzinstruments)", "https://github.com/sfzinstruments/karoryfer.growlybass")
REPO = {"vcsl": "https://github.com/sgossner/VCSL", "growly": "https://github.com/sfzinstruments/karoryfer.growlybass",
        "orks": "https://github.com/sfzinstruments/karoryfer.272-merry-orks"}
_LIST = {}


def find(lib, rx):
    """Erste Datei der Bibliothek, deren Pfad auf `rx` passt (Liste per blobless git clone)."""
    if lib not in _LIST:
        tree = os.path.join(K.CACHE, lib + "-tree")
        if not os.path.isdir(tree):
            subprocess.check_call(["git", "clone", "-q", "--depth", "1", "--filter=blob:none", "--no-checkout", REPO[lib], tree])
        _LIST[lib] = subprocess.check_output(["git", "-C", tree, "ls-tree", "-r", "--name-only", "HEAD"], text=True).splitlines()
    r = re.compile(rx)
    hits = sorted(f for f in _LIST[lib] if r.search(f))
    if not hits:
        raise SystemExit(f"nicht gefunden: {lib} {rx}")
    return hits[0]


def vcsl(rx):
    return ext("vcsl", find("vcsl", rx))


# ---------------- Shouts ----------------
def phrase(name, semis=0.0, grit=0.2, room=0.16):
    return shout(f"samples/predrop/{name}.wav", semis=semis, grit=grit, room=room)


def gang(word, rrs=(1, 2, 3)):
    parts = []
    for k, (rr, semis, d) in enumerate(((rrs[0], 0, 0), (rrs[1], -1.3, 0.011), (rrs[2], 1.1, 0.019), (rrs[1], -3.0, 0.027), (rrs[0], 2.0, 0.007))):
        x = ext("orks", f"samples/misc/{word}_rr{rr}.wav")
        parts.append((resample(x, semis), 0.8 if k < 3 else 0.55, d))
    x = fft_filter(mix(*parts), hp=120, lp=11000)
    return reverb(drive(compress(x, -20, 4), 0.2), 0.3, 1.0)


# ---------------- Vocal Chops ----------------
def ah_reverse():
    x = shape(vowel("C4", short=False), 1.6, attack=0.05)
    return reverb(x, 0.35, 1.4)[::-1]


def ah_stutter(bpm=92):
    x = shape(vowel("C4", short=False), 1.4)
    step = 60 / bpm / 4
    t = np.arange(len(x)) / SR
    gate = ((t // step) % 2 == 0).astype(float)
    gate = fft_filter(gate, lp=300)
    return x * np.clip(gate, 0, 1)


def vowel_chop(name):
    x = ext("orks", find("orks", rf"/{name}_rr1\.wav$"))
    x = to_note(x, "C4", pcs=["C"])
    return reverb(compress(fft_filter(x, hp=120), -18, 3), 0.2, 0.9)


# ---------------- Percussion ----------------
def perc(rx, hp=60, room=0.0):
    x = vcsl(rx)
    x = fft_filter(x, hp=hp)
    return reverb(x, room, 0.8) if room else x


# ---------------- Melodie ----------------
def cowbell(note, src):
    """Cowsynth-Kuhglocke (gestimmte Aufnahme) auf `note` transponiert und exakt nachgestimmt."""
    x = ext("cows", f"tuned/{src}.wav")
    base = {"c4": "C4", "d4": "D4", "e4": "E4", "f3": "F3", "g3": "G3", "a3": "A3"}[src]
    x = tuned(x, base, tol=1.0)
    names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    def midi(n):
        m = re.match(r"([A-G]#?)(-?\d)", n)
        return names.index(m.group(1)) + 12 * (int(m.group(2)) + 1)
    return fft_filter(resample(x, midi(note) - midi(base)), hp=250)


def pitched(lib_rx, note, base_note=None, lib="vcsl", sec=None, measure=True):
    """measure=False: Glocken (unharmonische Teiltöne) – benannte Note der Aufnahme gilt, nur transponieren."""
    x = ext(lib, find(lib, lib_rx)) if lib in REPO else ext(lib, lib_rx)
    if base_note:
        if measure:
            x = tuned(x, base_note, tol=1.0)
        names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
        def midi(n):
            m = re.match(r"([A-G]#?)(-?\d)", n)
            return names.index(m.group(1)) + 12 * (int(m.group(2)) + 1)
        x = resample(x, midi(note) - midi(base_note))
    if measure:
        x = tuned(x, note, tol=0.8)
    return shape(x, sec) if sec else x


def S(sid, name, cat, fn, maxs=None, root=None, notune=False):
    return {"id": sid, "name": name, "cat": cat, "fn": fn, "max": maxs, "root": root, "choke": None, "notune": notune}


SPECS = [
    # U – Shouts 2
    S("ss01", "Shout Ay", "vox", lambda: shout("samples/misc/ay_rr1.wav"), 1.0),
    S("ss02", "Shout Go", "vox", lambda: shout("samples/misc/go_rr1.wav"), 1.0),
    S("ss03", "Shout Oh", "vox", lambda: shout("samples/misc/oh_rr1.wav"), 1.0),
    S("ss04", "Shout Argh", "vox", lambda: shout("samples/misc/argh_rr1.wav", grit=0.35), 1.4),
    S("ss05", "Hey Tief", "vox", lambda: crush(shout("samples/misc/hey_rr3.wav", semis=-4, grit=0.4, room=0.25)), 1.2),
    S("ss06", "Oi Gang", "vox", lambda: gang("oi"), 1.2),
    S("ss07", "Ey Gang", "vox", lambda: gang("ey"), 1.2),
    S("ss08", "Yeah Tief", "vox", lambda: crush(phrase("yeah", semis=-4, grit=0.35, room=0.25)), 1.6),
    S("ss09", "Turn It Up", "vox", lambda: phrase("turn_it_up"), 2.0),
    S("ss10", "Move It", "vox", lambda: phrase("move_it"), 1.6),
    S("ss11", "All Right", "vox", lambda: phrase("all_right"), 1.6),
    S("ss12", "Are You Ready", "vox", lambda: phrase("are_you_ready"), 2.0),
    S("ss13", "Light It Up", "vox", lambda: phrase("light_it_up"), 2.0),
    S("ss14", "Here We Go Now", "vox", lambda: phrase("here_we_go_now"), 2.2),
    S("ss15", "Count 1-2-3-Go", "vox", lambda: phrase("one_two_three_go", grit=0.15), 2.5),
    S("ss16", "Drop The Bass", "vox", lambda: phrase("drop_the_bass"), 2.2),
    # V – Vocal Chops (gesungen, C-Moll)
    S("ss17", "Vocal Ah C3", "vox", lambda: shape(vowel("C3", short=False), 0.75, 0.3), 0.8, root="C"),
    S("ss18", "Vocal Ah Eb3", "vox", lambda: shape(vowel("D#3", short=False), 0.75, 0.3), 0.8, root="D#"),
    S("ss19", "Vocal Ah F3", "vox", lambda: shape(vowel("F3", short=False), 0.75, 0.3), 0.8, root="F"),
    S("ss20", "Vocal Ah G3", "vox", lambda: shape(vowel("G3", short=False), 0.75, 0.3), 0.8, root="G"),
    S("ss21", "Vocal Ah Bb3", "vox", lambda: shape(vowel("A#3", short=False), 0.75, 0.3), 0.8, root="A#"),
    S("ss22", "Vocal Ah C4", "vox", lambda: shape(vowel("C4", short=False), 0.75, 0.3), 0.8, root="C"),
    S("ss23", "Vocal Ah Eb4", "vox", lambda: shape(vowel("D#4", short=False), 0.75, 0.3), 0.8, root="D#"),
    S("ss24", "Vocal Ah G4", "vox", lambda: shape(vowel("G4", short=False), 0.75, 0.3), 0.8, root="G"),
    S("ss25", "Vocal Ah Lang C", "vox", lambda: reverb(shape(vowel("C4", short=False), 3.0, attack=0.04), 0.3, 1.6), 3.5, root="C"),
    S("ss26", "Vocal Ah Rückwärts", "vox", ah_reverse, 3.0),
    S("ss27", "Vocal Ah Stotter", "vox", ah_stutter, 1.5),
    S("ss28", "Vocal Chop Oh", "vox", lambda: vowel_chop("o_from_go"), 1.2, root="C"),
    S("ss29", "Vocal Chop Ow", "vox", lambda: vowel_chop("ow_from_cow"), 1.2, root="C"),
    S("ss30", "Vocal Chop Ay", "vox", lambda: vowel_chop("ay_from_day"), 1.2, root="C"),
    S("ss31", "Vocal Chop Ee", "vox", lambda: vowel_chop("ee_from_beer"), 1.2, root="C"),
    S("ss32", "Einatmen", "vox", lambda: fft_filter(ext("orks", "samples/misc/inhale_rr1.wav"), hp=150), 1.5),
    # W – Percussion Plus
    S("ss33", "Agogo Hoch", "perc", lambda: perc(r"/Agogo_High_v3_rr1"), 0.8),
    S("ss34", "Agogo Tief", "perc", lambda: perc(r"/Agogo_Low_v2_rr1"), 0.8),
    S("ss35", "Woodblock", "perc", lambda: perc(r"/wood_click3_vl2"), 0.4),
    S("ss36", "Triangel", "perc", lambda: perc(r"/triangle1_hit_mf_pt2"), 2.5),
    S("ss37", "Tamburin", "perc", lambda: perc(r"/Tamb1_Hit_v2_rr1"), 0.8),
    S("ss38", "Shaker", "perc", lambda: perc(r"/Mid_ShakerDouble_Down_rr1", hp=400), 0.5),
    S("ss39", "Cabasa", "perc", lambda: perc(r"/Cabasa1_Hit_rr1", hp=400), 0.5),
    S("ss40", "Claves Echt", "perc", lambda: perc(r"/Claves1_Hit_v3_rr1"), 0.5),
    S("ss41", "Bongo Hoch", "perc", lambda: perc(r"/BongoH_Hit1_v3_rr1"), 0.6),
    S("ss42", "Bongo Tief", "perc", lambda: perc(r"/BongoL_Hit1_v3_rr1"), 0.7),
    S("ss43", "Conga Echt", "perc", lambda: perc(r"/Conga_HitN_v3_rr1"), 0.8),
    S("ss44", "Darbuka", "perc", lambda: perc(r"/Darbuka_1_hit_vl2_rr1"), 0.8),
    S("ss45", "Amboss", "perc", lambda: perc(r"/Anvil_Hit1_v3_rr1"), 1.5),
    S("ss46", "Bremstrommel", "perc", lambda: perc(r"/BrakeDrum1_Hammer_v3_rr1"), 1.5),
    S("ss47", "Vibraslap", "perc", lambda: perc(r"/vibraslap_rr1"), 2.0),
    S("ss48", "Ratsche", "perc", lambda: perc(r"/Ratchet1_Fast_rr1"), 1.5),
    # X – Melodie Plus (C-Moll)
    S("ss49", "Kuhglocke Eb", "perc", lambda: cowbell("D#4", "d4"), 1.0, root="D#"),
    S("ss50", "Kuhglocke F", "perc", lambda: cowbell("F4", "e4"), 1.0, root="F"),
    S("ss51", "Kuhglocke G", "perc", lambda: cowbell("G4", "e4"), 1.0, root="G"),
    S("ss52", "Kuhglocke Bb", "perc", lambda: cowbell("A#3", "a3"), 1.0, root="A#"),
    S("ss53", "Glockenspiel C", "keys", lambda: pitched(r"/glock_medium_C6_01", "C6", measure=False), 2.5, root="C", notune=True),
    S("ss54", "Röhrenglocke C", "keys", lambda: pitched(r"/chimes_C4_ff_rr2", "C4", measure=False), 4.0, root="C", notune=True),
    S("ss55", "Marimba C", "keys", lambda: pitched(r"/Marimba_hit_Outrigger_C4_med_01", "C4"), 1.5, root="C"),
    S("ss56", "Kalimba C", "keys", lambda: pitched(r"/MBira3_pluck_Main_C#4", "C4", base_note="C#4", measure=False), 2.0, root="C"),
    S("ss57", "Okarina C", "keys", lambda: pitched(r"/StdOcarina_SusVib_C5\.wav", "C5", sec=2.0), 2.0, root="C"),
    S("ss58", "Handglocke C", "keys", lambda: pitched(r"/sus_C5_r01_main", "C5", measure=False), 3.5, root="C", notune=True),
    S("ss59", "Cello Pizz C", "bass", lambda: pitched("Samples/pizzcato/C2_1.wav", "C2", lib="cello"), 1.5, root="C"),
    S("ss60", "Cello Pizz G", "bass", lambda: pitched("Samples/pizzcato/Gb2_1.wav", "G2", base_note="F#2", lib="cello"), 1.5, root="G"),
    S("ss61", "E-Bass C", "bass", lambda: pitched(r"/e2_staccato_rr1", "C2", base_note="E2", lib="growly"), 1.5, root="C"),
    S("ss62", "E-Bass G", "bass", lambda: pitched(r"/a2_staccato_rr1", "G2", base_note="A2", lib="growly"), 1.5, root="G"),
    S("ss63", "Flexaton", "fx", lambda: reverb(perc(r"/flexatone1"), 0.2, 1.2), 3.0),
    S("ss64", "Windspiel", "fx", lambda: perc(r"/windchimes_desc1", hp=1500), 3.0),
]


def main():
    path = os.path.join(SAMPLES_DIR, "samples.json")
    doc = json.load(open(path, encoding="utf-8"))
    doc["samples"] = [s for s in doc["samples"] if s.get("pack") != "ss"]
    assert len(SPECS) == len({s["id"] for s in SPECS}) == 64
    rows = []
    for sp in SPECS:
        K._USED.clear()
        print(f"… {sp['id']} {sp['name']}", flush=True)
        x = finish(sp["fn"](), sp["max"] or 3.0)
        slug = re.sub(r"[^a-z0-9]+", "-", sp["name"].lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue")).strip("-")
        fname = f"{sp['id']}-{slug}.wav"
        write_wav(os.path.join(SAMPLES_DIR, fname), x)
        layers = sorted(set(K._USED))
        src = [{"lib": l.partition(": ")[0], "file": l.partition(": ")[2]} for l in layers]
        e = {"id": sp["id"], "name": sp["name"], "cat": sp["cat"], "pack": "ss", "file": "samples/" + fname,
             "dur": round(len(x) / SR, 3), "tags": "shouts sounds " + ("vocal shout" if sp["cat"] == "vox" else sp["cat"]), "src": src, "layers": layers}
        if sp["root"]:
            e["root"] = sp["root"]
        if sp["notune"]:
            e["notune"] = True  # Glocken: unharmonische Teiltöne, benannte Note gilt (keine Feinstimmung aus Messung)
        doc["samples"].append(e)
        rows.append(e)
        print(f"{sp['id']} {sp['name']:22s} {len(x)/SR:5.2f}s  {', '.join(layers)}")
    doc["packs"] = {**doc.get("packs", {}), "ss": "Shouts & Sounds"}
    doc["libraries"] = {**doc.get("libraries", {}), **{k: {"name": v[1], "url": v[2], "license": "CC0-1.0"} for k, v in K.EXT.items()}}
    keep = {os.path.basename(e["file"]) for e in doc["samples"] if e.get("pack") == "ss"}
    for f in os.listdir(SAMPLES_DIR):
        if re.match(r"ss\d+-.*\.wav$", f) and f not in keep:
            os.remove(os.path.join(SAMPLES_DIR, f))
    with open(path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    # Lizenz-Abschnitt
    lic = os.path.join(SAMPLES_DIR, "LICENSE.md")
    txt = open(lic, encoding="utf-8").read()
    head = "## Shouts & Sounds"
    if head in txt:
        txt = txt[: txt.index(head)].rstrip() + "\n"
    out = ["", head, "", "64 echte CC0-Aufnahmen (Bänke U–X), gebaut mit `../tools/build_pack_ss.py`: Shouts und Phrasen (Karoryfer 272 Merry Orks; "
           "Liedzitate und Kraftausdrücke der Quelle bewusst ausgelassen), gesungene Vokale (Legato Vocal Tutorial), Percussion und Melodie-"
           "instrumente (VCSL, Cowsynth, Karoryfer & Bigcat Cello, Karoryfer Growlybass – https://github.com/sfzinstruments/karoryfer.growlybass). "
           "Tonale Aufnahmen sind per Tonhöhenmessung exakt auf C-Moll-Töne gestimmt. Ergebnis: CC0 1.0.", "",
           "| ID | Name | Kategorie | Dauer | Quelle |", "|---|---|---|---|---|"]
    for e in rows:
        out.append(f"| {e['id']} | {e['name']} | {e['cat']} | {e['dur']:.2f} s | {', '.join(e['layers'])} |")
    open(lic, "w", encoding="utf-8").write(txt + "\n".join(out) + "\n")
    print("samples total", len(doc["samples"]))


if __name__ == "__main__":
    main()
