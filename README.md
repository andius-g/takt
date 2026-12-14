# Stempeluhr & Wochenübersicht (Web-App + Android APK mit Pixel-Watch-Steuerung)

Alle 17 Dateien in diesem ZIP liegen **flach ohne Unterordner** und sind **fertig vorkompiliert**.

## 1. Android-App direkt installieren (0 €, kein Play Store & keine Uhr-App nötig!)
Die fertige `mobile-debug.apk` enthält die **Smartwatch-Spiegelung**:
- **Statuskarte auf Handy & Pixel Watch** (mit deinem **7:58**-Icon & deiner App-Farbe) inkl. direkter Buttons **Kommen**, **Gehen** und **Feierabend**.
- **Zuverlässiger Pausenwächter-Alarm (AlarmManager)**: Vibriert vor der 6:30h- und 9:45h-Grenze direkt am Handgelenk – auch wenn das Handy gesperrt in der Tasche liegt.
- **Sekundengenaue Zeitstempel**: Tippst du auf der Uhr auf *Kommen*, *Gehen* oder *Feierabend*, wird exakt diese Uhrzeit gespeichert – auch im gesperrten Zustand.

### So baust du die .apk kostenlos auf GitHub:
1. Alle 17 Dateien aus diesem ZIP bei GitHub hochladen (*Add file → Upload files*, vorhandene Dateien einfach überschreiben) → **Commit changes**.
2. Falls noch nicht vorhanden: **Add file → Create new file** → Dateiname **`.github/workflows/build.yml`** → Inhalt aus **`GITHUB_ACTION_VORLAGE.yml`** einfügen → **Commit changes**.
3. Oben auf den Tab **Actions** tippen → nach ca. 3 Minuten ganz unten unter **Artifacts** **`stempeluhr-android-und-pixel-watch`** herunterladen.
4. Auf dem Android-Handy **`mobile-debug.apk`** antippen & installieren, beim ersten Start **Benachrichtigungen erlauben** – fertig! (In der *Watch*-App auf dem Handy prüfen, dass Benachrichtigungen für „Stempeluhr“ an die Pixel Watch gespiegelt werden.)

## 2. Auch sofort im Browser / auf GitHub Pages nutzbar
Nach dem Hochladen der 17 Dateien läuft die Web-App direkt unter deiner GitHub-Pages-Adresse (z. B. `andius-g.github.io/takt/`).
