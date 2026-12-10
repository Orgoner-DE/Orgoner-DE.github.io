# BAP-50 – Boom-Bap-Sampler im Browser

Version **3.0.0** · läuft unter `/boombap/` dieser Seite, als PWA installierbar und offline nutzbar.

## Neu in 3.0 – Geräte & Audio

Neuer Bereich **„Geräte & Audio“** (Profi: Tab GERÄTE; Einfach-Modus: „⚙ Geräte“ oben rechts):

- **Automatische Erkennung** angesteckter MIDI-Controller am Namen, Profil pro Gerät umstellbar:
  - **Akai APC mini mk2** – RGB-LEDs, 5 Modi, Fader (wie bisher).
  - **Akai APC mini (mk1)** – gleiche Bedienung, LEDs in Grün/Rot/Gelb (Track-Tasten 64–71, Scene 82–89, Shift 98, Fader CC 48–56).
  - **Akai MPC** – Pads in der Notenbelegung „Classic MPC“ (Pad 1 = 37, Pad 2 = 36 …); alternativ **chromatisch ab 36** (MPD/MPK/Pad-Controller).
  - **Native Instruments Traktor Kontrol S3** – MIDI-Modus (linke FLX-Taste beim Einstecken halten, Pads blinken grün). Die Belegung ist fest im Gerät und nicht veröffentlicht, deshalb wird sie angelernt.
  - **M-Audio Trigger Finger** – Voreinstellung Noten 36–51, sonst anlernen; Fader/Regler zuweisbar.
  - **Standard** – Startnote wie bisher.
- **🥁 Pads anlernen:** 16 Pads nacheinander anschlagen – fertig (funktioniert mit jedem Controller, auch den Performance-Pads beider S3-Decks).
- **Tasten & Regler anlernen:** Play/Stop, Stop, Aufnahme, Metronom, Tap, Bank ◀ ▶, Pattern ◀ ▶, Beat würfeln, Shouts in den Beat, Rückgängig, Full Level, Note Repeat, Level Pad 1–8, Master, Swing, Tempo, Endlos-Regler für Pattern/Bank. Gilt pro Gerät, bleibt gespeichert, einzeln löschbar.
- **MIDI-Monitor:** zeigt die zuletzt empfangene Nachricht (Gerät, Note/CC, Kanal, Wert).
- **Audio:** Ausgang wählen (Browser mit Ausgabewahl), Latenz Niedrig/Normal/Stabil, Testton, Anzeige von Abtastrate und Latenz. Android nutzt USB-Audio (z. B. Traktor S3, Audio-Interface) automatisch.

Hinweis: Die APC-mini-mk1-, Trigger-Finger- und MPC-Werte stammen aus Herstellerangaben bzw. verbreiteten Belegungen und wurden mit simulierten Geräten getestet; weicht ein Gerät ab, hilft „Pads anlernen“.

## Neu in 2.4 – mehr Shouts und Sounds

- **Pack „Shouts & Sounds“ (64 echte CC0-Aufnahmen, Bänke U–X, insgesamt 24 Bänke / 384 Pads):**
  - **U Shouts 2:** Ay, Go, Oh, Argh, Hey Tief, Oi Gang, Ey Gang, Yeah Tief, Turn It Up, Move It, All Right, Are You Ready, Light It Up, Here We Go Now, 1-2-3-Go, Drop The Bass (Karoryfer 272 Merry Orks; Liedzitate und Kraftausdrücke der Quelle ausgelassen).
  - **V Vocal Chops:** gesungenes „Ah“ auf C, Eb, F, G, Bb (zwei Oktaven), langes Ah, rückwärts, Stotter-Ah, Oh/Ow/Ay/Ee-Chops, Einatmen.
  - **W Percussion Plus:** Agogo hoch/tief, Woodblock, Triangel, Tamburin, Shaker, Cabasa, Claves, Bongos, Conga, Darbuka, Amboss, Bremstrommel, Vibraslap, Ratsche (VCSL).
  - **X Melodie Plus:** Kuhglocken auf Eb/F/G/Bb (mit der C-Kuhglocke aus S eine Moll-Pentatonik für Memphis-Melodien), Glockenspiel, Röhrenglocke, Marimba, Kalimba, Okarina, Handglocke, Cello-Pizzicato C/G, E-Bass C/G, Flexaton, Windspiel.
  - Alle tonalen Aufnahmen per Tonhöhenmessung exakt auf C-Moll gestimmt (Glocken nach benannter Note).
- **Einfach-Modus:** neuer Bereich „Shouts“ mit großen Tasten (antippen = abspielen), „📢 Shouts in den Beat“ (setzt passende Shouts ins Pattern: Phrase am Anfang, Ruf auf Zählzeit 4), „🎤 Eigener Shout“ (bis 3 s per Mikrofon, automatisch geschnitten und gemastert, landet auf Bank T und erscheint zuerst in der Liste). Schnellwahl der Klanggruppen über den Pads (Drums, Kiez Drums, 808 & Hits, Shouts, Shouts 2, Vocal, Percussion, Melodie, Eigene).
- **Profi-Modus:** „📢 Shouts“ im Sequencer, Menü Pattern/Pads → „Shouts in den Beat“ und „Eigenen Shout aufnehmen“; Beat-Generator (Kiez) nimmt Shouts 2 mit; APC mini mk2 mit sechs Bankseiten.

## Neu in 2.3 – Einfach-Modus

Die App startet jetzt in einem **Einfach-Modus** mit vier großen Schritten auf einem Bildschirm:

1. **Stil antippen** (Boom Bap, Lo-Fi, Dark Hill, Phonk, Kiez Bounce, Crunk) – der Beat-Generator baut sofort einen Beat mit passenden Klängen und spielt ihn.
2. **Hören:** großes Play/Stop, „Neuer Beat“, „Zurück“ (Rückgängig), Tempo −/+.
3. **Selbst spielen:** 16 große Pads, Bank mit ◀ ▶ wechseln.
4. **Drauf rappen und speichern:** „Rap aufnehmen“ (Vorzähler, dann Aufnahme über den Beat), „Als WAV speichern“ (mit Rap als Mixdown, sonst Beat ×4).

Alle anderen Funktionen bleiben unter „Profi-Modus ›“; zurück geht es mit „⭐ Einfach“ oben links oder Ansicht → Einfach-Modus. Die Wahl wird gespeichert.

## Neu in 2.2 – Klang-Update: alles gestimmt, alles gleich laut

- **Alle tonalen Samples gestimmt (A = 440 Hz):** `tools/retune_samples.py` misst jede Aufnahme mit Grundton zweifach (Grundfrequenz-Verfolgung YIN und Teiltöne relativ zu den Akkordtönen) und resampelt nur, wenn beide Messungen übereinstimmen. 20 Samples korrigiert, u. a. Dusty-Bap-Keys (−15 bis −20 Cent), Sax-Hits (+19 bis +39 Cent), Tuba C (−25 Cent). Ergebnis: kein gemessenes Sample weicht mehr als 15 Cent ab.
- **Gleiche Lautheit:** `tools/analyze_samples.py` misst die Lautheit jedes Klangs (K-gewichtet, Anschlag bzw. eingeschwungener Teil). Neue Pads werden danach eingepegelt – je Kategorie gleich laut, egal aus welchem Pack. Für bestehende Projekte: Menü Pads → „Pegel & Stimmung angleichen“ (Bank oder alle) oder im Mixer „⚖ Bank angleichen“.
- **Kiez 808 neu gebaut (66 Klänge):** 808-Drums, Toms, Congas, Cowbells und Clave auf C-Moll gestimmt; bandbegrenzte 808-Metallklänge (klarere Hats/Becken); 808-Bässe mit Obertönen für Handy-Lautsprecher. Orchester-Hit jetzt aus echtem Cello-Staccato-Akkord, gesungenem „Ah“, Pauke, Crash und Konzert-Bassdrum; Bläser-Stab mit echtem Tenorsax-Akkord; Klavier-Stab aus vier Flügeltönen; Streicher-Pad mit String-Cyborgs-Streichern; Chor „Ah“ aus gesungenen Tönen; Scratch auf einem gesungenen „Ahh“. Neu: **Bank S „Kiez Shouts & Extras“** mit echten Shouts (Hey, Ey, Oi, Ugh, Yeah, Let's Go, Here We Go, Gang Hey, Ey Tief, 1-2-3-4), Streicher-Stab, echter Kuhglocke, Pauke, Konzert-Bassdrum, Crash und Sirene. Alle Aufnahmen werden vor dem Schichten exakt gestimmt.
- **Pattern-Pegel und gleich laute Patterns:** jedes Pattern hat einen eigenen Pegel (SEQ → „Pegel“). „⚖“ misst das Pattern (K-gewichtet, gegatet wie Streaming-Lautheit) und bringt es auf −13; Menü Pattern → „Alle Patterns angleichen“. Die 15 Werks-Grooves liegen damit innerhalb von etwa 2 dB statt vorher 9 dB.
- **Mix-Verhältnisse:** Pads werden relativ zur Kick eingepegelt (Snare/Clap −1, Bass −2, Tom/Shouts −4, Keys −6, Perc −8, FX −9, Hats −10, Becken −12 dB, gemessen als lautestes 100-ms-Fenster). Synth-Klänge und eigene Samples misst die App selbst (gleiche Methode, ±0,4 dB zum Python-Werkzeug).
- **Neue Kategorie „Vocal“** (Sample-Bank-Filter, Import erkennt „vocal/shout/hey …“).
- **Beat-Generator mit Tonart:** Bass, Keys, Stabs und Melodie werden anhand ihres gemessenen Grundtons (plus Pad-Tune) in die gewählte Moll-Tonart gesetzt; Kiez nimmt automatisch Q + R + S; Crunk/Bounce setzen Gang-Shouts.
- **Presets mit Shouts:** Kiez Bounce und Hinterhof Crunk mit „Hey“/„Yeah“/„Ugh“, Plattenbau Nacht mit Streicher-Stab, Pauke und „Ey Tief“.

## Neu in 2.1 – Kiez 808

- **Pack „Kiez 808“ (50 Klänge)** im Sound des Großstadt-Straßenraps der 2000er: 808-Boom-Kicks, 808-Snares, Claps, Snaps, Rim, Clave, Cowbells, Hats, Toms, Congas, 808-Subbässe mit Slide und Distortion, Miami Boom, Orchester-Hits, Bläser-Stabs, Crunk-Stabs, Electro- und Pluck-Lead, Klavier-Stab, Streicher- und Chor-Pad, Air Horn, Martinshorn, Sirene, Laser, Peitsche, Scratches, Tape Stop, Sub Drop. Eigene Klänge (`tools/build_pack_kz.py`): 808-Synthese, Hits und Stabs zusätzlich mit vorhandenen CC0-Aufnahmen geschichtet. Keine Samples von Platten, keine nachgebauten Songs, keine Künstlernamen.
- **20 Bänke (A–T, 320 Pads):** Q = Kiez 808 Drums, R = Kiez 808 Hits & Bass, S (ab 2.2 Kiez Shouts & Extras), T frei. Bestehende Projekte bekommen Q/R automatisch dazu; der Pack-Import überspringt belegte Bänke.
- **Style-Presets** (Pattern 13–15, Menü Pattern → Style-Presets): „Kiez Bounce“ (128 BPM, Miami-Bass-Bounce), „Hinterhof Crunk“ (78 BPM), „Plattenbau Nacht“ (92 BPM, düster).
- **Beat-Generator:** neue Stile „Kiez Bounce“ und „Crunk“; nimmt automatisch die Nachbarbank dazu (Q + R, M + N), Zusatz-Bank frei wählbar.
- **APC mini mk2:** fünfte Bankseite (Q–T) im PADS-Modus, im MENÜ mit Shift Bänke E–T.

## Neu in 2.0

- **Vocals (VOCALS / VOX):** Rap und Gesang über den Beat aufnehmen. 4 Spuren mit Takes, Vorzähler (aus/1/2 Takte), Mithören mit Effekten (Kopfhörer), Latenz-Ausgleich. Nach dem Vorzähler startet der Beat von vorn und die Stimme wird sample-genau mitgeschnitten (AudioWorklet). Je Spur Level, Pan, Press (Kompressor), Hall, Delay, Telefon-Sound, Mute/Solo, Take-Auswahl, Take per Ziehen oder in 10-ms-Schritten verschieben, Take an Chop schicken. Takes landen in der Sample-Bank (Gruppe „Vocals“) und im Komplett-Backup.
- **Mixdown Beat + Vocals:** Pattern oder Song läuft weiter, bis alle Takes zu Ende sind. Vocals auch in Pattern-/Song-WAV (abschaltbar) und als eigene Stems.
- **Beat-Generator 🎲:** würfelt aus den Klängen einer Bank ein Pattern im Stil Boom Bap, Dark Hill, Phonk oder Lo-Fi (Dichte, 1/2/4 Takte, optional Tempo & Swing des Stils). Regeln je Stil: Kick-Figuren, Backbeat, Ghost-Notes, Hat-Akzente und -Rolls, Fills, Bass folgt der Kick, Akkordfolgen bzw. Cowbell-Melodie. Am APC: MENÜ-Modus, Shift + „×2“.
- **Step-Chance:** jeder Step spielt mit 100/75/50/25 % Wahrscheinlichkeit (gestrichelt im Raster) – auch im Export, dort reproduzierbar.
- **Feel (Humanize):** leichte Zeit- und Anschlagsschwankungen für weniger starre Beats.
- **Pump (Sidechain):** jede Kick duckt Bass und Keys; Stärke im Mixer (Master → Pump), je Pad im Pad-Editor umschaltbar. Wirkt auch in Export und Stems.
- **Kit-Speicher:** Bank als Kit sichern (alle 16 Pads mit Einstellungen) und in jedes Projekt/jede Bank laden; Kits wandern im Komplett-Backup mit.
- **Handy:** untere Leiste PADS · SEQ · EDIT · MIX · BANK · VOX · SONG · MEHR (Synth, Chop, Import/Export, APC, Beat-Generator, Hilfe).

## Funktionen

- **Übersichtliche Bereiche:** Tabs gruppiert in *Spielen* (Sequencer, Pad-Edit, Mixer, Song), *Klänge* (Sample-Bank, Synth, Chop) und *Daten* (Import / Export); am Handy dieselben Bereiche unten in der Leiste.
- **Sample-Bank:** alle Klänge mit Filterspalte (Packs, importierte Packs, Kategorien), Suche, Sortierung, Mini-Wellenform, Gruppierung nach Kategorie. Klang antippen (hören & auswählen) → Ziel-Pad antippen; Klänge lassen sich auch auf Pads ziehen. Reiter „Bänke A–P“ zeigt alle 16 Bänke mit Inhalt, Umbenennen, ZIP-Export und Leeren.
- **Import / Export:** eine Seite für alles. Import erkennt automatisch Audio, Sample-Pack-ZIP, BAP-50-Backup (.bap50.zip) und Projekt-JSON. Export: Pattern/Song als WAV, **Stems** (jede Spur einzeln + Mix als ZIP), **Bank als ZIP** (16 WAVs), **eigene Samples als ZIP**, **Komplett-Backup** (Projekt + eigene Samples, auf anderem Gerät wieder einlesbar), Projekt-JSON, Resample.
- **Menüleiste** oben mit allen Funktionen: Datei (Projekt neu/speichern/import/export, WAV-Export, Resample), Bearbeiten (Undo/Redo, Pad kopieren/einfügen/zurücksetzen), Pattern (Wechsel, Länge, Verdoppeln, Kopieren, Spur verschieben, Grooves), Pads (Bänke A–H, Full Level, 16 Levels, Note Repeat), Transport (Play, Aufnahme, Metronom, Song-Modus, Tempo, Swing), Ansicht, MIDI und Hilfe. Bedienbar mit Maus, Touch und Tastatur (Alt, Pfeiltasten, Esc).
- **Synth-Sampler (SYNTH):** zwei Oszillatoren (Sinus/Dreieck/Säge/Rechteck), Sub, Rauschen, Metallic-Cluster, Unison 1/3/5, Akkorde, Pitch-Hüllkurve, Glide für 808-Slides, ADSR, LP/HP/BP-Filter mit Hüllkurve, LFO auf Tonhöhe/Filter/Pegel, Drive, 12-Bit/8-Bit, Clap-Bursts, Tape-Stop. Auto-Play, Zufall, Keyboard zum Vorhören, „→ Pad“ speichert den Klang samt Einstellungen; über PAD → „Im Synth bearbeiten“ wieder änderbar. 20 Werks-Klänge (808s, Reese, Trap-Kicks, Clap, Hats, Memphis-Cowbell, Glocken, Spieluhr, Horror-Pad, Choir, Drone, Riser, Tape-Drop) werden beim Start berechnet (Pack „Synth“, Bank L).
- **Style-Presets (dunkler Phonk/Trap):** „Grey Fog“ (145 BPM), „Memphis Grave“ (130 BPM, Cowbell-Melodie), „Coffin Choir“ (150 BPM) – jeweils Kit (Bank I/J/K), Groove mit 808-Melodie und Hi-Hat-Rolls sowie Master-Einstellung. Laden über Pattern → Style-Presets; vorbelegt in Pattern 9–11. Eigene Namen, keine Samples fremder Songs.
- **Sample-Pack-Import (ZIP oder Ordner):** heruntergeladene Packs werden lokal entpackt (ZIP gespeichert/Deflate, ohne ZIP64), Loops sauber gechoppt (Drum-Loops an Transienten, Melodie-Loops im Beat-Raster aus der BPM-Angabe im Dateinamen, Schnitte an Nulldurchgängen), One-Shots getrimmt und alles nachgemastert (DC/Rumpeln weg, Stille trimmen, Fades, Lautheit je Kategorie, Soft-Limiter bis −1 dBFS). Danach sortiert auf die Import-Bänke M–P gelegt (Kick, Snare, Clap, Hats, Becken, Perc, 808/Bass, Melodie, FX) und im Sample-Browser als eigenes Pack filterbar. Nichts wird hochgeladen; fremde Packs werden nicht mit der App verteilt.
- **Step-Rolls:** 2, 3 oder 4 Schläge pro Step (lange drücken / Rechtsklick auf den Step → Roll).
- **Eigene Samples hinzufügen:** „+ Samples hinzufügen“ (SAMPLES, Menü Datei) lädt mehrere Audiodateien auf einmal (WAV, MP3, AIFF, FLAC, OGG, M4A, bis 60 s), erkennt die Kategorie am Dateinamen (kick, snare, hat, 808 …) und legt sie auf Wunsch der Reihe nach auf Pads. Dateien lassen sich auch ins Fenster oder direkt auf ein Pad ziehen; „+ Datei“ im Pad-Editor lädt direkt aufs Pad. Eigene Samples bleiben im Browser gespeichert (IndexedDB) und sind umbenennbar.
- **Handy/Tablet:** feste Navigationsleiste unten (siehe oben); jede Ansicht bekommt den ganzen Bildschirm.

- **250 echte Samples** (CC0) in vier Packs, Quellen und Bearbeitung je Datei in `samples/LICENSE.md`:
  - **Core 50**: akustisches Jazz-Kit mit Close-, Overhead-, Raum- und Lofi-Mikrofon, Claps, Hand-Percussion, Klavier, Vibraphon, Tenorsaxophon.
  - **Dusty Bap** (50): gealterte Boom-Bap-Drums (12 Bit, gepitcht, Snare+Clap-Layer), Piano-, Vibes- und E-Piano-Akkorde, Bläser-Stabs, Piano-Bass.
  - **Crate Diggers** (100): weitere echte Drumkits (Karoryfer Big Rusty, Swirly, Unruly, Frankensnare, The Hat With The Phat), Body-Percussion (Claps, Snaps, Stomps, Brust/Bauch), gezupfter und gestrichener Kontrabass, Horror-Piano einzeln und als Akkorde, Jazzgitarren-Akkorde, Saxophon-Stabs, Tuba-Stöße. Vorbelegt auf Bank M (Drums) und N (Bass & Keys), Groove „Crate Diggers“ in Pattern 12.
  - **Dark Hill** (50): dunkler Westcoast-Boom-Bap – schwere Drums mit Raum, Timbales, Congas, Guiro, Cuica, Sirenen-/Pfeifen-Quietscher, Flexaton, Gong, Orgel, düsteres Piano, Mundharmonika, Saxophon.
- **320 Pads** in 20 Bänken (A Boom-Bap-Kern, B Drums 2, C Hats/Becken/Toms/Perc, D Keys, E Dusty-Bap-Drums, F Dusty-Bap-Chops, G Dark-Hill-Drums & Latin, H Dark-Hill-Keys & FX, I–K Style-Presets, L Synth, M–N Crate Diggers, O–P Import, Q–R Kiez 808, S–T Import), anschlagdynamisch (Tipp-Höhe im Pad), Full Level.
- **16 Levels** (Tune / Velocity) und **Note Repeat** (1/8, 1/16, 1/16T, 1/32), beide auch in der Aufnahme.
- **Step-Sequencer**: 16 Patterns, 1–4 Takte, Swing 50–75 %, Velocity und Tonhöhe pro Step, Live-Aufnahme quantisiert, Pattern-Wechsel am Pattern-Ende, Spur verschieben, Verdoppeln, Kopieren, Undo/Redo, 8 eigene Grooves (u. a. „Dusty Crate“, „Dark Hill“, „Hill Latin Smoke“).
- **Song-Modus**: Pattern-Kette mit Wiederholungen.
- **Sampler je Pad**: Tune/Fein (Pitch ändert die Länge wie bei Hardware-Samplern), Start/Ende in der Wellenform, Attack, Decay, Reverse, Filter LP/HP/BP mit Resonanz, Drive, Choke-Gruppen, Mono.
- **Vintage-Wandler je Pad**: 12 Bit / 40 kHz, 12 Bit / 26,04 kHz (Sample-and-Hold ohne Anti-Alias) und 8 Bit / 11 kHz.
- **Mixer**: 16 Kanäle je Bank mit Fader, Pegelanzeige, Pan, Hall- und Delay-Send, Mute/Solo; Master-Bus mit Kompressor, Tape-Sättigung, Warm-Filter, Vinyl-Rauschen, Crunch (Bit/Rate auf dem Mix) und Limiter.
- **Chop**: Audiodatei laden oder per Mikrofon aufnehmen, in 4/8/16 Slices oder nach Transienten schneiden, Marker setzen/löschen, Slices auf die Pads einer Bank legen.
- **Resample**: Pattern als Loop auf ein Pad rendern.
- **Export**: Pattern, Pattern ×4 oder Song als WAV (44,1 kHz, 16 Bit, Stereo); Projekt als JSON exportieren/importieren; Autosave und Projekt-Slots im Browser; eigene Samples in IndexedDB.
- **Sample-Browser** mit Pack-Filter, Kategorien, Suche (Name, Tags wie `lofi`, `room`, `siren`, `organ`) und Vorhören.
- **MIDI-Eingang** (Web MIDI, Chrome/Edge/Android): Startnote wählbar (36 für Pad-Controller, 0 für Grid-Controller), Start/Stop.
- **APC mini mk2 mit LED-Rückmeldung** (Web MIDI in Chrome/Edge, Android-App über USB): die App setzt die RGB-Pads, Track- und Scene-LEDs selbst (Palette laut öffentlichem Herstellerprotokoll). Fünf Modi über Scene 1–5, Scene 6 blättert, Scene 7 Play/Stop, Scene 8 Aufnahme, Shift + Pad wählt ohne zu spielen:
  - **PADS** – 64 Pads = 4 Bänke gleichzeitig in Kategorie-Farben, gewähltes Pad pulsiert, Anschläge und Sequencer-Wiedergabe blitzen weiß; Track 1–4 Bank, 5 Full Level, 6 Note Repeat, 7/8 Bänke blättern.
  - **SEQ** – 8 Spuren × 8 Steps mit Lauflicht, Helligkeit = Anschlag; Track 1–8 = Step-Seiten (bis 4 Takte).
  - **LANE** – eine Spur mit allen 64 Steps auf dem ganzen Raster.
  - **MIX** – Mute/Solo je Kanal und Live-Pegelanzeige in Grün/Gelb/Rot, Stufe antippen = Level.
  - **MENÜ** – Bedienmenü am Gerät: Pattern 1–16, Bänke A–P, Note Repeat/Full Level/16 Levels, Transport (Play, Stop, Rec, Metronom, Song, Tap, BPM ∓), Länge/Verdoppeln/Leeren (mit Shift)/Undo/Redo, Swing, Vinyl, Crunch, Panik.
  - Fader 1–8 wahlweise Level, Pan, Hall, Delay, Filter oder Tune der 8 Kanäle, Fader 9 Master.
  - In der App: Bereich **CONTROLLER** mit antippbarem LED-Spiegel, Einstellungen (Modus, Fader-Funktion, Anschlag, Helligkeit, LED-Test) und Belegungsliste je Modus; Einträge auch im MIDI-Menü.
- **Tastatur**: `Z X C V / A S D F / Q W E R / 1 2 3 4` = Pads (wie das 4×4-Raster), Leertaste Play/Stop, `,` `.` Bank A–H, `[` `]` Pattern, `T` Aufnahme, Strg+Z / Strg+Umschalt+Z, Strg+S speichern, Strg+C / Strg+V Pad kopieren/einfügen, `?` Hilfe.

## Starten

ES-Module und Service Worker brauchen HTTP(S):

```bash
python3 -m http.server 8000   # im Repo-Wurzelordner
# dann http://localhost:8000/boombap/
```

## Samples neu bauen

```bash
python3 boombap/tools/build_samples.py --cache /tmp/bap-cache   # Core 50
python3 boombap/tools/build_packs.py --cache /tmp/bap-cache     # Dusty Bap + Dark Hill
python3 boombap/tools/build_pack_cd.py --cache /tmp/bap-cache   # Crate Diggers
python3 boombap/tools/retune_samples.py                         # tonale Samples stimmen (vor Kiez 808)
python3 boombap/tools/build_pack_kz.py                          # Kiez 808 (Synthese + gestimmte CC0-Aufnahmen)
python3 boombap/tools/build_pack_ss.py                          # Shouts & Sounds (nach Kiez 808)
python3 boombap/tools/analyze_samples.py --report               # Lautheit + Stimmung messen → samples.json
```

Das Skript lädt die Originale von raw.githubusercontent.com, braucht `ffmpeg` und `numpy`.

## Hinweise

- Eigene Gestaltung; keine Herstellerlogos oder Firmware. Gerätenamen wie APC mini mk2 nennen nur die Kompatibilität, keine Verbindung zum Hersteller. Der Workflow (Pads, 16 Levels, Note Repeat, Swing, 12-Bit-Wandler) ist an klassische Pad-Sampler angelehnt.
- Getestet in Chromium (Desktop und Telefon-Emulation). Die APC-Ansteuerung wurde mit simulierten MIDI-Ports getestet, nicht am echten Gerät; in Safari/iOS wurde diese Version nicht abgenommen; Web MIDI fehlt in Safari.
- Chop/Mikrofon/Vocals: Nur Material verwenden, an dem du die Rechte hast. Bei Vocal-Aufnahmen Kopfhörer benutzen; liegt die Stimme hörbar versetzt, den Versatz-Regler anpassen (Bluetooth-Kopfhörer haben hohe Latenz).

## Android-App

`native/Android` ist eine WebView-App, die die Web-App aus den Assets lädt (virtuelle HTTPS-Adresse, offline). Export über den System-Dateidialog, Mikrofon für Chop, USB-MIDI über `android.media.midi` (Eingang und Ausgang für die LEDs). Der Workflow `.github/workflows/boombap-android.yml` baut bei Änderungen an `boombap/` ein Debug-APK und legt es unter `boombap/download/` ab.

## Windows-App

`native/Windows` ist eine Electron-Hülle (64 Bit), die die Web-App offline aus dem Paket lädt (eigenes `app://`-Protokoll; Mikrofon, Web MIDI und Audioausgang-Wahl freigegeben). Die Samples liegen dort als FLAC. Der Installer `download/BAP-50-<version>-Setup.exe` installiert ohne Adminrechte nach `%LOCALAPPDATA%\Programs\BAP-50`, legt Desktop- und Startmenü-Verknüpfungen an und lässt sich über „Apps & Features“ entfernen (Einstellungen und eigene Samples unter `%APPDATA%\BAP-50` bleiben erhalten). Der Installer ist nicht signiert, Windows SmartScreen warnt deshalb beim ersten Start.

Bauen unter Linux: `cd native/Windows && ./build.sh` (braucht Node.js, ffmpeg, Python mit Pillow und `makensis` aus dem Paket `nsis`; kein Wine nötig).
