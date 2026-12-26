# Paulines Welt – Teil 1: Tanzen und Lachen

Tanz- und Rhythmusspiel ab 8 Jahren. Pauline und ihr Hund Marli tanzen sich in 10 Leveln vom Bergwerk bis zum Gipfelkreuz. Unterwegs braucht Marli Futter und Wasser, das man sich ertanzt.

**App:** https://orgoner-de.github.io/paulines-welt/

**Android-APK (immer neueste):** https://github.com/Orgoner-DE/OrgonerKit/releases/download/paulines-welt-latest/PaulinesWelt.apk – gebaut im Repo OrgonerKit, Zweig `paulines-welt-apk`

- Karte mit 10 Leveln, Vorschaubildern und Story: Bergwerk, Morgenrot, Fachwerkdorf, Kuhwiese, Bergbach, Nebel-Fichtenwald, Talsperre, Alm, Felsenklippen, Sternenfest am Gipfel
- Eigene Musik (Phonk, Trap, Tanz, Kuhglocken, Alm-Polka, Eurodance), live im Browser erzeugt
- Hund Marli: Futter- und Wasseranzeige, Knochen-/Tropfen-Kacheln, Tricks bei Combos
- Freies Tanzen ohne Hunger-Anzeige
- Eigene Lieder laden: Takt wird automatisch erkannt, Lieder bleiben nur auf dem Gerät (IndexedDB)
- **KI-Kamera** (MediaPipe Pose, Ordner `ki/`, Apache-2.0): erkennt Körper und Hände, ein Hand-Schlag in eine Farbbahn ersetzt das Antippen. Läuft komplett auf dem Gerät, Kamerabilder werden nicht gespeichert oder verschickt. Antippen geht weiterhin.
- **Tanz-Aufgaben** mit der KI-Kamera: Arme hoch, Hampelmann, Hüpfen, Klatschen, Winken, Drehen, Kniebeuge – erkannt am Skelett, +500 Punkte und ein Marli-Trick pro geschaffter Aufgabe; Bewegungs-Test in den Einstellungen
- Name der Hauptfigur einstellbar
- Installierbar (Chrome → „Zum Startbildschirm hinzufügen“), offline, Update-Funktion über `version.json`

Neue Version: `VERSION` in `index.html` und `version` in `version.json` gleich setzen, committen, pushen.

- **Grafik-Engine 2.4:** prozedurale, nahtlose Texturen (Gras, Blumenwiese, Waldboden, Kopfsteinpflaster, Holzbohlen, Fels, Wasser, Schnee), perspektivisch zeilenweise gezeichnet; Lichtstrahlen, Bloom, Vignette, Schatten, Tiefenunschärfe; Grafikstufen Automatisch/Ultra/Hoch/Sparsam
- **2.5:** freundlicheres Layout, KI-Kamera als Streifen unter den Bahnen, Symbol-Hände folgen den echten Händen, „Auf den Fernseher“ (automatisch auf TV/zweiten Bildschirm), Windows-App: https://github.com/Orgoner-DE/OrgonerKit/releases/download/paulines-welt-latest/PaulinesWelt-Setup.exe
