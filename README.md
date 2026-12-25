# KI Lokal

Android-App für KI-Modelle, die direkt auf dem Handy rechnen. Ins Internet geht sie nur, um Modelle von Hugging Face herunterzuladen.

- **Rechnen:** [LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM) 0.21 (Apache 2.0) auf Grafikchip oder Prozessor, in einem eigenen Prozess (`Motor.kt`, `MotorDienst.kt`). Stürzt ein Grafiktreiber ab, bleibt die App offen.
- **Tempo:** Modell und Gespräch bleiben geladen, gelesen wird nur die neue Nachricht. Während der Antwort wird selten und ohne Animation gezeichnet.
- **Modelle:** `Lader.kt` lädt sie, setzt Abbrüche fort und vergleicht die Prüfsumme.
- **Darstellung:** `md.js` setzt Markdown, Tabellen und Listen, Formeln setzt [KaTeX](https://katex.org) 0.16 (MIT, liegt in `katex/`). Mitgelieferte Schriften in `schrift/`: Inter, Atkinson Hyperlegible Next, Literata, Roboto Condensed (alle OFL 1.1). Worttrennung: `trennen.js` erkennt je Absatz die Sprache. Kann die WebView diese Sprache selbst trennen, macht sie es. Sonst setzt die App weiche Trennzeichen nach den TeX-Mustern für 28 Sprachen in `trennung/` (aus dem npm-Paket hyphen, ISC; die Muster haben eigene freie Lizenzen, siehe [hyph-utf8](https://github.com/hyphenation/tex-hyphen)). `vorlesen.js` spricht Formeln aus.
- **Thema:** Automatisch, Hell oder Dunkel. `MainActivity.kt` merkt es sich und färbt Startbild und Fenster vor dem ersten Bild, `thema.js` die Seite. `startfilm()` in `test/geraet.js` filmt den Kaltstart und meldet jedes falsche Bild.
- **Sprache:** Diktieren, Audiodateien und Vorlesen mit [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 2.0 (Apache 2.0) in einem zweiten Prozess (`Sprache.kt`, `SprachDienst.kt`), der sich nach dem Gebrauch beendet. Erkennung: [Parakeet Ultra](https://huggingface.co/moondream/parakeet-ultra) (CC BY 4.0), Stimme: [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) (OpenRAIL-M), Pausen: Silero VAD (MIT). `Zuhoerer.kt` trennt an Sprechpausen, `Tonquelle.kt` liest jedes Format, das Android abspielen kann. `vorlesen.js` schreibt Zahlen und Einheiten aus.
- **Anhänge:** `Anhang.kt` verkleinert Bilder, `Dokument.kt` liest Word, Excel, PowerPoint und OpenDocument, PDF-Text holt [pdf.js](https://github.com/mozilla/pdf.js) 4.10 (Apache 2.0). Passt ein Dokument nicht ins Kontextfenster, sucht `anhang.js` die Stellen heraus, die zur Frage passen.
- **Oberfläche:** `app/src/main/assets` (`index.html`, `md.js`, `app.js`), sonst ohne Bibliotheken.

## Bauen und testen

`bash test/sprachteil.sh` holt die Sprachbibliothek, danach baut `gradle :app:assembleRelease` die unsignierte APK. Der Schlüssel liegt nicht hier.
`python3 test/oberflaeche.py` prüft die Oberfläche im Browser, `test/geraet.js` die ganze App auf einem virtuellen Android mit einem echten kleinen Modell.
