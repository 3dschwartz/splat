# 3DGS Viewer – Struktur

| Datei | Aufgabe | Hier ändern bei |
|---|---|---|
| `index.html` | Oberfläche, Import-Map (PlayCanvas 2.24.4) | neuen Bedienelementen, Engine-Version |
| `css/style.css` | Layout des Panels | Design |
| `js/main.js` | App, Kamera, Datei-Handling, Schalter, Ausrichtung | Ablauf, UI-Logik |
| `js/loaders.js` | PLY/SOG (3DGS) und STL laden | neuen Formaten |
| `js/controls.js` | Maus, Touch, Tastatur | Navigation |
| `js/collision.js` | Kamera-Kugel gegen STL-Dreiecke | Kollisionsverhalten |
| `js/waypoints.js` | Kamera-Waypoints: Liste, Fahrt, JSON | Kamerafahrten |
| `.nojekyll` | GitHub Pages ohne Jekyll | – |

## Datenfluss
`main.open()` → `loaders` → Entity in der Szene → bei STL `new Collider()` in Weltkoordinaten → `controls.update()` nutzt den Collider pro Frame.

## Verhalten
- Kamera startet im Ursprung mit 28 mm (Kleinbild, `main.js` → `lens`).
- Tempo-Regler gilt für WASD, Rad, Pinch und Verschieben; Shift ×3, C ×0,25.
- Orbit-Schalter: Ziehen kreist um einen Punkt vor der Kamera (`controls.js` → `setOrbit`).
- PLY und STL müssen im selben Koordinatensystem und Maßstab vorliegen; beide starten mit 180° um Z (SuperSplat-Konvention), Korrektur über die Dreh-Buttons.
- `.sog` (SuperSplat) wird vom SOG-Parser der Engine gelesen und wie PLY ausgerichtet.
- Das Netz liegt auf der UI-Ebene und wird immer über dem Splat gezeichnet; Transparenz-Regler 0–100 %.
- Waypoints speichern Position und Blickrichtung in Weltkoordinaten; die Fahrt folgt einem Catmull-Rom-Spline, ignoriert die Kollision und endet bei eigener Eingabe. Sichern nur per JSON-Export.
- Die Kollision ist unabhängig von der Sichtbarkeit (Schalter „Kollision aktiv“).
- Der Kameraradius ist in Szeneneinheiten angegeben.

## Veröffentlichen
1. Inhalt des Ordners in ein GitHub-Repo hochladen (`index.html` im Wurzelverzeichnis).
2. Settings → Pages → „Deploy from a branch“ → `main` / `root`.

## Lokal testen
`python -m http.server` im Ordner, dann `http://localhost:8000` (nicht per Doppelklick öffnen).

## Arbeiten mit KI
Nur `STRUKTUR.md` und die betroffene Datei mitgeben.
