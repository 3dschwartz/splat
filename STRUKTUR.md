# 3DGS Viewer – Struktur

| Datei | Aufgabe | Hier ändern bei |
|---|---|---|
| `index.html` | Oberfläche, Import-Map (PlayCanvas 2.24.4) | neuen Bedienelementen, Engine-Version |
| `css/style.css` | Layout des Panels | Design |
| `js/main.js` | App, Kamera, Datei-Handling, Schalter, Ausrichtung | Ablauf, UI-Logik |
| `js/loaders.js` | PLY/SOG (3DGS) und STL laden | neuen Formaten |
| `js/controls.js` | Maus, Touch, Tastatur, Drehen um Marker, Fahrt zum Punkt | Navigation |
| `js/marker.js` | Drehpunkt-Marker: Ziehen und Anzeige | Marker |
| `js/pick.js` | Weltpunkt im Splat unter dem Zeiger | Treffergenauigkeit |
| `js/collision.js` | Kamera-Kugel gegen STL-Dreiecke | Kollisionsverhalten |
| `js/voxels.js` | Voxel-Kollision aus Splat-Mittelpunkten, Kombination mit Netz | Voxel |
| `js/waypoints.js` | Kamera-Waypoints: Liste, Fahrt, JSON | Kamerafahrten |
| `js/vr.js` | VR-Start (Adressleiste), Kamera-Rig, Teleport | VR |
| `.nojekyll` | GitHub Pages ohne Jekyll | – |

## Datenfluss
`main.open()` → `loaders` → Entity in der Szene → bei STL `new Collider()` in Weltkoordinaten → `controls.update()` nutzt den Collider pro Frame.

## Verhalten
- Kamera startet im Ursprung mit 28 mm (Kleinbild, `main.js` → `lens`).
- Tempo-Regler gilt für WASD, Rad, Pinch und Verschieben; Shift ×3, C ×0,25.
- Marker aus dem Menü ins Splat ziehen: Ziehen dreht die Kamera um ihn, Rad/Pinch/W/S fahren auf ihn zu; Verschieben bleibt frei. Neues Splat oder „Splat drehen“ entfernt ihn.
- Doppelklick/Doppeltipp fährt in 0,9 s auf ein Viertel des Abstands an den Punkt heran (ohne Kollision, mindestens 1,5 × Kameraradius); eigene Eingabe bricht ab.
- Treffer werden aus den Splat-Mittelpunkten berechnet (`pick.js`), ohne Splat gibt es keine.
- PLY und STL müssen im selben Koordinatensystem und Maßstab vorliegen; beide starten mit 180° um Z (SuperSplat-Konvention), Korrektur über die Dreh-Buttons.
- `.sog` (SuperSplat) wird vom SOG-Parser der Engine gelesen und wie PLY ausgerichtet.
- Das Netz liegt auf der UI-Ebene und wird immer über dem Splat gezeichnet; Transparenz-Regler 0–100 %.
- Waypoints speichern Position und Blickrichtung in Weltkoordinaten; die Fahrt folgt einem Catmull-Rom-Spline, ignoriert die Kollision und endet bei eigener Eingabe. Sichern nur per JSON-Export.
- Die Kollision ist unabhängig von der Sichtbarkeit (Schalter „Netz-Kollision aktiv“).
- „Voxel-Kollision aktiv“ (Standard aus) arbeitet allein oder neben dem Netz; fest ist ein Voxel ab 4 Splat-Mittelpunkten (`voxels.js` → `MIN`).
- Der Kameraradius ist in Szeneneinheiten angegeben.

## VR
- `vr.js` bietet die Sitzung per `navigator.xr.offerSession` an („VR starten“ in der Adressleiste, z. B. Meta Quest Browser); ohne `offerSession` erscheint ein Knopf im Panel.
- Dafür wird `app.xr._onStartOptionsReady` (interne Engine-Methode) überschrieben: nach einem Engine-Update prüfen.
- Trigger/Pinch halten zeigt einen Wurfbogen, Loslassen teleportiert. Trifft er Wand oder nichts, gilt der Boden darunter (aktive Kollision, sonst Ebene auf Bodenhöhe).
- Netz-/Voxelflächen zählen nur bis 3 m Höhenunterschied als Boden.
- Knüppel: links gehen (Blickrichtung, Tempo-Regler × 3), rechts seitlich 30°-Drehschritte, vor/zurück Höhe; Kollision wie am Desktop. Nach VR-Ende zeigt die Statuszeile, ob Knüppel erkannt wurden.
- 1 Szeneneinheit = 1 m. Braucht HTTPS (GitHub Pages) oder `localhost`.

## Version
Steht in `index.html` unten im Menü (aktuell 1.3.0); bei jeder Änderung hochzählen.

## Veröffentlichen
1. Inhalt des Ordners in ein GitHub-Repo hochladen (`index.html` im Wurzelverzeichnis).
2. Settings → Pages → „Deploy from a branch“ → `main` / `root`.

## Lokal testen
`python -m http.server` im Ordner, dann `http://localhost:8000` (nicht per Doppelklick öffnen).

## Arbeiten mit KI
Nur `STRUKTUR.md` und die betroffene Datei mitgeben.
