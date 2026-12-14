# Stempeluhr & Wochenübersicht (Flaches GitHub-Paket fürs Smartphone)

Alle Dateien in diesem ZIP liegen **ohne Unterordner** direkt auf oberster Ebene, damit du sie direkt vom Android-Smartphone aus bei GitHub hochladen kannst. Enthalten sind ausschließlich **deine eigenen 7:58-Icons** (Blau & Rosé).

## In 3 einfachen Schritten direkt vom Handy auf GitHub & Pixel Watch

### Schritt 1: Alle Dateien auf GitHub hochladen (keine Ordner nötig!)
1. ZIP auf dem Android-Handy entpacken.
2. Auf **github.com** ein neues Repository erstellen (kann **Privat** sein).
3. Auf **„uploading an existing file“** (oder *Add file → Upload files*) tippen, **alle entpackten Dateien markieren**, hochladen und unten auf **Commit changes** tippen.

### Schritt 2: Automatischen Build aktivieren (einmalig)
*(GitHub erkennt Workflows nur im Pfad `.github/workflows/` – auf dem Handy legst du den Pfad direkt über den Dateinamen an:)*
1. Im Repository auf **Add file → Create new file** tippen.
2. Oben als Dateinamen genau eintippen: **`.github/workflows/build.yml`** (sobald du `/` tippst, legt GitHub die Ordner automatisch an).
3. Den kompletten Text aus der Datei **`GITHUB_ACTION_VORLAGE.yml`** dort einfügen und auf **Commit changes** tippen.

### Schritt 3: Fertige Pixel-Watch- & Smartphone-App herunterladen
1. Oben im Repository auf den Tab **„Actions“** tippen – der Build startet sofort automatisch (dauert ca. 3–4 Minuten).
2. Nach dem grünen Häkchen ganz unten unter **Artifacts** auf **`stempeluhr-android-und-pixel-watch`** tippen.
3. Darin sind deine fertigen Apps (mit deinem eigenen **7:58**-App-Symbol!):
   - **`mobile-debug.apk`** & **`wear-debug.apk`** (zum direkten Testen auf Handy & Pixel Watch)
   - **`mobile-release.aab`** & **`wear-release.aab`** (für Google Play Store „Interner Test“)
