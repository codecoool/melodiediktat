# Entwicklungsstand

**Zuletzt aktualisiert:** 28.11.2026
**Live-Version:** https://codecoool.github.io/melodiediktat/ (Build-Kennung steht in der App unter „Diagnose“)
**Repo:** https://github.com/codecoool/melodiediktat

## Kurzfassung

Das Setup ist fertig, die Entwicklung der eigentlichen Erkennung hat noch nicht begonnen.

## Fertig

- Projektgerüst: Vite + TypeScript (strict), Vitest, PWA (installierbar), GitHub Actions →
  GitHub Pages (Tests, Build und Veröffentlichung bei jedem Push auf `main`)
- Setup-Testseite: Mikrofon ohne Sprachfilter, live erkannter Ton (deutsch, wissenschaftlich,
  ABC), Frequenz, Cent-Abweichung, Pegel, Diagnose-Infos
- `src/music/notes.ts`: Umrechnungen Frequenz ↔ MIDI ↔ Notennamen (getestet)
- Lokal geprüft: Ein künstlicher Klavierton als Fake-Mikrofon in Chrome ohne Bildschirm wird
  richtig erkannt (a', c', fis')

## In Arbeit

- (nichts)

## Noch nicht getestet

- Setup-Testseite auf dem echten S21 mit echtem Klavier (macht Marlo später)

## Bekannte Probleme / Risiken

- Basic Pitch: Laufzeit auf dem S21 bei mehreren Minuten Audio ist unbekannt.
- Gesummte Kadenz nach dem Diktat ist tonal klar und könnte mit Klavier verwechselt werden.
- Bei ungleichmäßigem Spiel lassen sich Triolen und Punktierungen schwer unterscheiden.
- Noch keine echten Testaufnahmen vorhanden.

## Verlauf

| Datum      | Was |
|------------|-----|
| 28.11.2026 | Setup: Repo, Deployment, Mikrofon-Testseite, Projektdokumente |
