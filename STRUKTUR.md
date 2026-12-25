# 3DGS Viewer – Struktur

| Datei | Aufgabe | Hier ändern bei |
|---|---|---|
| `index.html` | Oberfläche, Import-Map (PlayCanvas 2.24.4) | neuen Bedienelementen, Engine-Version |
| `css/style.css` | Layout des Panels | Design |
| `js/main.js` | App, Kamera, Datei-Handling, Schalter, Ausrichtung | Ablauf, UI-Logik |
| `js/loaders.js` | PLY (3DGS) und STL laden | neuen Formaten |
| `js/controls.js` | Maus, Touch, Tastatur | Navigation |
| `js/collision.js` | Kamera-Kugel gegen STL-Dreiecke | Kollisionsverhalten |
| `.nojekyll` | GitHub Pages ohne Jekyll | – |

## Datenfluss
`main.open()` → `loaders` → Entity in der Szene → bei STL `new Collider()` in Weltkoordinaten → `controls.update()` nutzt den Collider pro Frame.

## Verhalten
- PLY und STL müssen im selben Koordinatensystem und Maßstab vorliegen; beide starten mit 180° um Z (SuperSplat-Konvention), Korrektur über die Dreh-Buttons.
- Die Kollision ist unabhängig von der Sichtbarkeit (Schalter „Kollision aktiv“).
- Der Kameraradius ist in Szeneneinheiten angegeben.

## Veröffentlichen
1. Inhalt des Ordners in ein GitHub-Repo hochladen (`index.html` im Wurzelverzeichnis).
2. Settings → Pages → „Deploy from a branch“ → `main` / `root`.

## Lokal testen
`python -m http.server` im Ordner, dann `http://localhost:8000` (nicht per Doppelklick öffnen).

## Arbeiten mit KI
Nur `STRUKTUR.md` und die betroffene Datei mitgeben.
