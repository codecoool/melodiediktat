# Melodiediktat

Web-App (PWA), die ein Melodiediktat vom Klavier erkennt und als **ABC-Notation** ausgibt, also als
eindeutigen Text-Code, aus dem man das Notenbild zeichnen oder die Melodie abspielen kann.

Live: https://codecoool.github.io/melodiediktat/ (Chrome auf dem Handy oder am Computer)

## Was die App kann

- **Aufnehmen** über das Mikrofon (Handy nahe ans Klavier) und danach sofort auswerten
- **Audiodatei auswerten** (Knopf oder am Computer per Drag & Drop): WAV, MP3, **M4A (AAC)**, OGG …
  - vorher anhören (Wellenform, Abspielen, Vor-/Zurückspulen)
  - **Anfang und Ende** des Diktats festlegen: nur dieser Ausschnitt wird ausgewertet
- Angaben: Tonart, Anfangston (mit Oktave), Taktart, Auftakt, Takte, Überbindungen/Pausen
- Ergebnis erst nach „Auflösen“: ABC-Code (kopieren), Notenbild, Abspielen, unsichere Takte

Alles bleibt auf dem Gerät, nichts wird hochgeladen. Stand und Messwerte: `docs/ENTWICKLUNGSSTAND.md`,
`docs/TESTERGEBNISSE.md`.

## Technik

- [Vite](https://vite.dev) + TypeScript (strict), kein Framework
- Eigener Analysekern (`src/core/`, ohne DOM, läuft im Web Worker und in Node)
- Notenbild mit [abcjs](https://github.com/paulrosen/abcjs), Mikrofon-Test mit [pitchy](https://github.com/ianprime0509/pitchy)
- PWA über [vite-plugin-pwa](https://vite-pwa-org.netlify.app), installierbar (Handy: „Zum Startbildschirm“, PC: Chrome-Menü „Installieren“)
- Tests: [Vitest](https://vitest.dev), Auswertung `npm run eval`, Ende-zu-Ende-Tests in `tools/e2e/`
- Deployment: GitHub Actions → GitHub Pages (bei jedem Push auf `main`, nur wenn Tests und Build grün sind)

## Befehle

```bash
npm install        # Abhängigkeiten installieren
npm run dev        # Entwicklungsserver (auch im WLAN erreichbar)
npm test           # Unit-Tests
npm run build      # Typprüfung + Produktions-Build nach dist/
npm run eval       # Erkennung auf den Testmengen messen (Daten in /home/claude/data)
```

Hinweis: Das Mikrofon funktioniert im Browser nur über HTTPS (oder `localhost`). Zum Testen
auf dem Handy daher die GitHub-Pages-Adresse verwenden.

## Aufbau

```
src/
  main.ts               Oberfläche: Bildschirme und Ablauf
  worker.ts             Auswertung im Hintergrund (Web Worker)
  core/                 Analysekern: Onsets, Tonhöhe, Durchgänge, Struktur, Rhythmus, ABC
  audio/recorder.ts     Mikrofon-Aufnahme (AudioWorklet) und Dekodieren von Dateien
  audio/player.ts       Abspielen einer Datei (Web Audio, dieselben Samples wie die Auswertung)
  audio/trim.ts         Ausschnitt Anfang/Ende → Samples (Anfang auf das Analyse-Raster)
  audio/waveform.ts     Hüllkurve für die Wellenform
  audio/sniff.ts        Dateityp/Codec erkennen, Fehlermeldungen
  ui/prepare.ts         Bildschirm „Datei vorbereiten“ (Wellenform, Griffe, Tastatur)
  ui/settings.ts        Angaben, Voreinstellungen
tools/
  eval/                 Auswertung, Testdaten-Werkzeuge (echte Diktate bleiben privat)
  synth/                Generator für künstliche Diktate
  e2e/                  Ende-zu-Ende-Tests in Chrome ohne Bildschirm
docs/                   Anforderungen, Architektur, Stand, TODO, Testergebnisse, Aufträge
```
