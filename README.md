# Takt (Wear OS)

Native Smartwatch-App (**Takt**) für Wear OS – ein schlanker, hardwarebeschleunigter Vollbild-WebView-Wrapper für [Stempeluhr Watch Mode](https://andius-g.github.io/Stempeluhr/?mode=watch).

## Features
- **Standalone Wear OS App** (`android.hardware.type.watch`, `com.google.android.wearable.standalone=true`)
- **Vollbild & AMOLED-Schwarz** (`#000000` Start- und Systemhintergrund, keine Systemleisten)
- **Kein versehentliches Beenden**: Swipe-to-Dismiss deaktiviert + Double-Back-to-Exit-Schutz
- **Persistenz**: JavaScript, DOM-Storage/`localStorage` und Cookies bleiben gespeichert
- **Drehkronen-Unterstützung** (`SOURCE_ROTARY_ENCODER`) sowie Offline-Fehleransicht mit *Neu laden*

## Flacher Smartphone-Upload (ohne lokale Ordner)

Alle Dateien in Unterordnern sind im Repository flach mit doppeltem Unterstrich (`__`) benannt (z. B. `app__src__main__AndroidManifest.xml`). Es gibt keine Binärdateien (`.jar`, `.png`).

### Einrichtung in `andius-g/takt`
1. Alle flachen Projektdateien per GitHub-Web-Upload in das Root-Verzeichnis des Repositories hochladen.
2. Im GitHub-Web-Editor unter `.github/workflows/build.yml` die Workflow-Datei einmalig anlegen.
3. Bei jedem Push auf `main` entpackt GitHub Actions automatisch die `__`-Dateien in echte Ordner, erzeugt den Gradle-Wrapper (`gradle 8.7`) und baut die signierte `app-debug.apk`.

## APK herunterladen
- **GitHub Releases (`latest-debug`):** Direkt als `takt-debug.apk` unter **Releases** auf das Smartphone laden.
- **GitHub Actions Artifacts:** Unter dem jeweiligen Workflow-Run als `takt-debug-apk`.
