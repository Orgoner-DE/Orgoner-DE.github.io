# 2H4Y FormWerk

Parametrisches 3D-CAD im Browser. Läuft am PC und Handy, offline, ohne Konto.

- **Skizzen** mit Zwangsbedingungen und Maßen, eigener Löser
- **Körper**: Extrudieren, Rotieren, Sweep, Übergang, Quader, Zylinder, Kugel, Vieleck, Zahnrad, Gewinde, Text
- **Ändern**: Bohrungen M2–M8, Rundung, Fase, Aushöhlen, Reihe, Kreismuster, Spiegeln, Bewegen, Verknüpfen, Teilen
- **Parameter** und Rechnungen in jedem Feld, änderbare Zeitleiste
- **Foto zu CAD**: Fotos auf der gedruckten Matte werden zu einem 3D-Modell und daraus zu Skizzen, Extrusionen oder einem Drehteil. Alles rechnet auf dem eigenen Gerät
- **Export** 3MF, STL, STEP; **Import** STEP

## Aufbau
| Datei | Aufgabe |
|---|---|
| `src/kernel.js` | Modellkern im Worker, inhaltsadressierter Zwischenspeicher |
| `src/sketch.js` | Löser und Profil-Erkennung |
| `src/sketcher.js` | Skizzen-Editor |
| `src/view.js` | 3D-Ansicht, zeichnet nur bei Änderung |
| `src/app.js` | Oberfläche, Projekte, Update |
| `src/photoui.js` | Ablauf Foto zu CAD |
| `src/photoworker.js` | rechnet die Fotos im Hintergrund, lädt OpenCV erst bei Bedarf |
| `src/photo.js` | Matte erkennen, Kamera bestimmen, Teil freistellen |
| `src/photocad.js` | Raum ausschneiden, Konturen in Linien, Bögen, Kreise zerlegen |
| `src/photobuild.js` | Höhen, Stufen, Drehteile, Lochbilder, Übergabe an die Zeitleiste |
| `src/mat.js` | Druckvorlage der Matte |
| `src/features.js` | Tabelle aller Werkzeuge |

## Neue Version veröffentlichen
Versionsnummer an drei Stellen erhöhen: `src/app.js` (VERSION), `sw.js` (V), `version.json`.

## Lizenzen
Funktionsumfang und Arbeitsweise orientieren sich an [SolidCraft](https://github.com/tangency-labs/solidcraft), Code, Name und Symbole sind eigenständig. OpenCV.js (Apache-2.0), Open CASCADE Technology / replicad-opencascadejs (LGPL-2.1), replicad, three.js, three-mesh-bvh, fflate (MIT), Schriften Saira, Orbitron, Barlow Condensed (SIL OFL 1.1).
