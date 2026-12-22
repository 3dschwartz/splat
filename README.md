# 3DGS Walk & Fly Viewer

## Benötigte Dateien
Stelle sicher, dass sich folgende 3 Dateien im selben Ordner (oder im Root deines GitHub-Repositories) befinden:
1. `index.html` (der Viewer-Code)
2. `example01.sog` (oder `example01.ply`, falls das Format Probleme macht)
3. `Kollision01.stl` (das Mesh für die Bodenkollision)

## Lokales Testen
Aufgrund von Browser-Sicherheitsrichtlinien (CORS) funktionieren 3D-Modelle oft nicht, wenn man die `index.html` einfach per Doppelklick öffnet. 
Nutze stattdessen einen lokalen Server, z.B. mit VS Code (Erweiterung "Live Server") oder Python:
```bash
python -m http.server 8000
