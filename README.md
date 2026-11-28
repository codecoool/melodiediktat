# Melodiediktat

Web-App (PWA), die ein Melodiediktat vom Klavier im Raum über das Handy-Mikrofon erkennt
und als **ABC-Notation** ausgibt, also als eindeutigen Text-Code, aus dem man das Notenbild
zeichnen oder die Melodie abspielen kann.

Später: Ergebnis vom ersten Handy (Galaxy S21, Erkennung) live an ein zweites Handy
(Galaxy S8, Anzeige) schicken.

## Stand

Setup-Test: Die App öffnet das Mikrofon und zeigt live den erkannten Ton
(deutscher Name, wissenschaftlicher Name, ABC-Tonhöhe, Frequenz, Abweichung in Cent).

## Technik

- [Vite](https://vite.dev) + TypeScript (strict), kein Framework
- Tonhöhenerkennung: [pitchy](https://github.com/ianprime0509/pitchy) (McLeod Pitch Method)
- PWA über [vite-plugin-pwa](https://vite-pwa-org.netlify.app), installierbar per „Zum Startbildschirm hinzufügen“
- Tests: [Vitest](https://vitest.dev)
- Deployment: GitHub Actions → GitHub Pages (bei jedem Push auf `main`)

## Befehle

```bash
npm install        # Abhängigkeiten installieren
npm run dev        # Entwicklungsserver (auch im WLAN erreichbar)
npm test           # Unit-Tests
npm run build      # Typprüfung + Produktions-Build nach dist/
```

Hinweis: Das Mikrofon funktioniert im Browser nur über HTTPS (oder `localhost`). Zum Testen
auf dem Handy daher die GitHub-Pages-Adresse verwenden.

## Aufbau

```
src/
  audio/microphone.ts   Mikrofonzugriff (ohne Sprachfilter), Pegelberechnung
  music/notes.ts        Frequenz ↔ MIDI ↔ Notennamen (deutsch, wissenschaftlich, ABC)
  main.ts               Oberfläche des Setup-Tests
```
