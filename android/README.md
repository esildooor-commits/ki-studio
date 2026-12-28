# KI-Studio als Android-App

Die Oberfläche ist dieselbe `index.html` wie in der Web-App. `android.js` verbindet sie mit Android; im Browser fehlt diese Datei, dort bleibt alles wie bisher.

- `Net.java`: Anfragen ohne CORS, laufende Übertragung. Unverschlüsseltes http nur im eigenen Netz, das Webseiten-Werkzeug nie ins eigene Netz.
- `Vault.java`: API-Schlüssel, verschlüsselt mit dem Android-Keystore.
- `BusyService.java`: hält laufende Antworten im Hintergrund am Leben.
- `projekte.js`: Projekte, Python-Anbindung, Dateikarten und Funktions-Schalter (nur Android).
- `python/`: holt Pyodide und die Office-Pakete mit festen Prüfsummen (`holen.mjs`), Helfer für die KI (`helfer.py`), Worker und Test. Python läuft in einer Sandbox ohne Internet und ohne Zugriff auf App, Schlüssel und Chats.
- `test/`: Netzwerktest und Test der ganzen App im Emulator gegen einen nachgebauten Server.

GitHub Actions baut bei jeder Änderung im Zweig `test-apk` und legt die **unsignierte** APK im Zweig `apk-ausgabe` ab. Der Signaturschlüssel gehört nicht in dieses Repository.

## Was versteht welches Modell?

- `lib/katalog.js` sagt je Anbieter und Modell, ob Bild, Ton, Video und PDF gehen. Die Angaben stammen aus [models.dev](https://models.dev) (MIT). Neu erzeugen: `python3 android/katalog.py <Ordner models.dev> lib/katalog.js`.
- Zur Laufzeit holt `katalogHolen()` die Angaben zu einem Anbieter nach, wenn ein Modell unbekannt oder die Liste älter als 14 Tage ist. Übertragen wird nur der Name des Anbieters.
- `kann(ref, art)` liefert `true`, `false` oder `undefined` (nicht bekannt). Unbekanntes darf man probieren, das Ergebnis merkt sich die App im Feld `lern`. Eigene Angaben (`selbst`) gehen immer vor.
- `callModel()` nimmt heraus, was ein Modell nicht versteht. Stören nur ältere Bilder im Verlauf, fragt es einmal ohne sie nach. `deuten()` übersetzt Fehler.
- Tests: `android/test/oberflaeche.py` (Browser, nachgebaute Anbieter) und der Teil „Formate“ in `android/test/geraet.js`.

## Bereiche

Die Start-Seite zeigt Übersetzer, Wissen, Notizen, Vorlagen, Statistik und Bibliothek. Jeder Bereich ist eine eigene Datei in `lib/bereiche/` und wird erst beim Öffnen geladen, damit der Start schnell bleibt. Eine Datei setzt `KI_B.<name>` mit `seite()` und, wenn es Unterseiten gibt, `zurueck()` für die Zurück-Taste.

- Wissen: Text wird in Abschnitte von etwa 900 Zeichen zerlegt und auf dem Gerät nach Stichwörtern (BM25) durchsucht. An das Modell gehen höchstens sechs passende Abschnitte, die Antwort nennt sie als Quellen.
- Fassungen: Neu erzeugte Antworten ersetzen die alte nicht. Sie liegen bei der Frage in `fass`, `akt` nennt die sichtbare (deren Platz in `fass` ist `null`, sie steht im Verlauf).
- Tests: `python3 android/test/bereiche.py` (Oberfläche), `android/test/geraet.js` (auf dem Emulator).

Die Aufteilung folgt der Idee von [Cherry Studio](https://github.com/CherryHQ/cherry-studio) (AGPL-3.0). Es wurde kein Code daraus übernommen.

## Start ohne Blitzen

`MainActivity` merkt sich das Farbschema und färbt Startbild, Fenster und WebView vor dem ersten Bild. Die Seite bekommt es über `?dark=…&night=…`. `startfilm()` in `android/test/geraet.js` filmt den Kaltstart und meldet jedes falsche Bild; mit der Datei `android/test/nurStart` läuft nur dieser Teil.
