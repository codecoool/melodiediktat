# Entwicklungsstand

**Zuletzt aktualisiert:** 29.11.2026
**Live-Version:** https://codecoool.github.io/melodiediktat/ (Versionskennung unten in der App)
**Repo:** https://github.com/codecoool/melodiediktat

## Kurzfassung

Version 1 läuft: Angaben eingeben → aufnehmen → auswerten → **Auflösen** (ABC, Notenbild, Abspielen).
Auf synthetischen Diktaten stimmen die Tonhöhen zu 93–100 %. Komplett richtig (jeder Ton, jede Dauer)
sind 92 % der leichten, 63 % der mittleren und 25 % der schweren Diktate; einzelne Takte: 98 / 87 / 63 %.
Holdout-Menge (nie zum Optimieren benutzt): 63 % komplett richtig, 78 % der Takte.
Nur ein einziger Durchgang ohne Ausschnitte: 95 % der Takte richtig.
Echte Aufnahmen fehlen noch. Wie gut es auf dem echten Klavier funktioniert, ist offen.

## Fertig

- **App:** Angaben (Tonart, Anfangston, Taktart, Auftakt; werden gespeichert), Aufnahme über
  AudioWorklet mit 22050 Hz und Wake Lock, Auswertung im Web Worker mit Fortschritt,
  „Fertig“-Bildschirm, Auflösen mit ABC (Kopieren), Notenbild (abcjs), Abspielen,
  Warnungen und unsicheren Takten, Aufnahme als WAV speichern, Audiodatei laden, Mikrofon-Test
- **Analysekern** (`src/core/`, plattformunabhängig, ca. 0,4–1 s pro Minute Audio in Node):
  - Onsets (SuperFlux), Tonhöhe per harmonischer Summe auf dem neu hinzugekommenen Spektrum
  - Klavier/Stimme/Rauschen: logistische Regression über 9 Merkmale + Tonlagen- und Geisterton-Filter
  - Tonwiederholungen: Tonhöhe aus dem Gesamtspektrum bei erneutem Anschlag, Rettung über
    Anstieg der Teiltöne
  - Loslass-Erkennung (steiler Energieabfall) für Pausen
  - Durchgänge, Referenzmelodie per Mehrheitsentscheid über alle Durchgänge, Verlängern der
    Referenz, Rettung systematisch verpasster Töne, Zuordnung kurzer Ausschnitte nach Spielreihenfolge
  - Taktgrenzen aus Anfängen/Enden der Ausschnitte + Abgleich mit der Zeit
  - Rhythmus: Viterbi über Raster (1/12 Viertel, also auch Triolen) und Tempo, mit Taktgrenzen
  - Schreibweise nach Tonart (Dur/Moll), ABC mit Überbindungen, Triolen und korrekten Vorzeichen
  - Warnungen: Anfangston passt nicht, Tonart passt nicht
- **Testumgebung:** Generator für synthetische Diktate (`tools/synth`), `npm run eval`, 60 Testdiktate
- **Ende-zu-Ende geprüft** in Chrome ohne Bildschirm: Datei laden und Aufnahme über Fake-Mikrofon

## Noch nicht getestet

- Auf dem echten S21 mit echtem Klavier (Marlo)
- Echte Aufnahmen mit Lösung (kommen in `Testdiktate/`)

## Bekannte Probleme / Risiken

- **Schwere Bedingungen** (viel Hall, Rauschen, viel Sprache dazwischen): Töne werden
  verpasst oder Geistertöne erkannt, dann stimmen Struktur und Rhythmus nicht.
- **Tonwiederholungen und kurze Töne** werden manchmal in allen Durchgängen verpasst.
- **Pausen am Taktanfang** verschieben die Zeitmessung der Takte (meist abgefangen).
- **Nur ein kompletter Durchgang ohne Ausschnitte:** Taktgrenzen kommen dann nur aus dem Tempo
  (weniger zuverlässig).
- Der Klavier/Stimme-Klassifikator ist auf synthetischen Daten trainiert. Echte Aufnahmen können
  anders aussehen, daher Nachtraining mit echten Daten einplanen.

## Verlauf

| Datum      | Was |
|------------|-----|
| 28.11.2026 | Setup: Repo, Deployment, Mikrofon-Testseite, Projektdokumente |
| 28.11.2026 | M0 Recherche (Basic Pitch gemessen, eigener Detektor), M1 Testdaten-Generator + Auswertung |
| 28.11.2026 | M2–M6 Analysekern, M7 App-Oberfläche, Ende-zu-Ende-Test |
| 29.11.2026 | Genauigkeit: Tonwiederholungen, Taktanfänge, Pausen, Tempo-Vorwissen, Klassifikator neu trainiert |
| 30.11.2026 | Fix: Absturz „ungültiger Bruch 13.5/6“ (punktierte Achtel neben Triole im ABC-Schreiber), Sicherheitsnetz, Aufnahme bei Fehler speicherbar (Version ada842d) |
