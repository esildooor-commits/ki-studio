# KI-Studio als Android-App

Die Oberfläche ist dieselbe `index.html` wie in der Web-App. `android.js` verbindet sie mit Android; im Browser fehlt diese Datei, dort bleibt alles wie bisher.

- `Net.java`: Anfragen ohne CORS, laufende Übertragung. Unverschlüsseltes http nur im eigenen Netz, das Webseiten-Werkzeug nie ins eigene Netz.
- `Vault.java`: API-Schlüssel, verschlüsselt mit dem Android-Keystore.
- `BusyService.java`: hält laufende Antworten im Hintergrund am Leben.
- `test/`: Netzwerktest und Test der ganzen App im Emulator gegen einen nachgebauten Server.

GitHub Actions baut bei jeder Änderung im Zweig `test-apk` und legt die **unsignierte** APK im Zweig `apk-ausgabe` ab. Der Signaturschlüssel gehört nicht in dieses Repository.
