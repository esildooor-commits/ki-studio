# KI Lokal

Android-App für KI-Modelle, die direkt auf dem Handy rechnen. Ins Internet geht sie nur, um Modelle von Hugging Face herunterzuladen.

- **Rechnen:** [LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM) 0.21 (Apache 2.0) auf Grafikchip oder Prozessor, in einem eigenen Prozess (`Motor.kt`, `MotorDienst.kt`). Stürzt ein Grafiktreiber ab, bleibt die App offen.
- **Tempo:** Modell und Gespräch bleiben geladen, gelesen wird nur die neue Nachricht. Während der Antwort wird selten und ohne Animation gezeichnet.
- **Modelle:** `Lader.kt` lädt sie, setzt Abbrüche fort und vergleicht die Prüfsumme.
- **Oberfläche:** `app/src/main/assets` (`index.html`, `md.js`, `app.js`), ohne Bibliotheken.

## Bauen und testen

`gradle :app:assembleRelease` baut die unsignierte APK. Der Schlüssel liegt nicht hier.
`python3 test/oberflaeche.py` prüft die Oberfläche im Browser, `test/geraet.js` die ganze App auf einem virtuellen Android mit einem echten kleinen Modell.
