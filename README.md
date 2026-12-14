# Stempeluhr & Wochenübersicht (Sofort lauffähig auf GitHub Pages + Pixel Watch Build)

Alle 17 Dateien in diesem ZIP liegen **flach ohne Unterordner** und sind **fertig vorkompiliert** – kein weißer Bildschirm mehr!

## 1. Sofort auf GitHub Pages nutzen (z. B. `andius-g.github.io/takt/`)
1. ZIP auf dem Handy entpacken.
2. Alle 17 Dateien bei GitHub hochladen (*Add file → Upload files*, bestehende `index.html` & `sw.js` einfach überschreiben) → **Commit changes**.
3. Nach ca. 1 Minute deine GitHub-Pages-Seite neu laden (einmal komplett aktualisieren). Fertig!
   - *(Hinweis für Google Cloud-Sync auf GitHub Pages: In der Firebase Console unter Authentication → Settings → Authorized domains einmalig `andius-g.github.io` eintragen. Lokal & offline funktioniert alles sofort ohne Einrichtung.)*

## 2. Native Android- & Pixel-Watch-App (`.apk` / `.aab`) auf GitHub bauen
1. Im GitHub-Repository auf **Add file → Create new file** tippen.
2. Als Dateinamen genau eintippen: **`.github/workflows/build.yml`**
3. Inhalt aus **`GITHUB_ACTION_VORLAGE.yml`** einfügen → **Commit changes**.
4. Oben auf den Tab **Actions** tippen → nach ~3 Minuten ganz unten unter **Artifacts** **`stempeluhr-android-und-pixel-watch`** herunterladen (`mobile-debug.apk`, `wear-debug.apk`, `mobile-release.aab`, `wear-release.aab` – alle mit deinem eigenen **7:58**-Icon!).
