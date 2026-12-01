# Entwicklungsstand

**Zuletzt aktualisiert:** 01.12.2026
**Live-Version:** https://codecoool.github.io/melodiediktat/ (Versionskennung unten in der App)
**Repo:** https://github.com/codecoool/melodiediktat

## Kurzfassung

Marlos 8 echte Probediktate (30.11./1.12.) sind ausgewertet (`docs/ANALYSE-ECHT.md`). Mit der
Version, mit der er getestet hat, war nur 1 von 8 komplett richtig. Jetzt sind es **8 von 8**.
Das sind aber die Diktate, an denen entwickelt wurde, also ist das zu optimistisch. Hauptursache
war ein Oberton-Fehler: Die Aufnahmen betonen den Bereich um 1 kHz stark (vermutlich Lautsprecher),
dadurch wurde z. B. e' als h'' erkannt (+19 Halbtöne = 11 Stufen auf dem Notenblatt).

Neues Vorwissen (Marlo, 1.12.): immer 4/4, genau 4 Takte, keine Überbindungen, Pausen sehr selten,
Anfangston immer richtig. Die App nutzt das jetzt hart (einstellbar). Der Anfangston wird mit
Oktave gewählt.

Künstliche Diktate wie Marlos (`synth-profil`): 75 % komplett richtig (vorher 37,5 %), 84 % der Takte.
Holdout: 69 % komplett richtig, 82 % der Takte (vorher 63 % / 78 %).

## Fertig

- **App:** Angaben (Tonart, Anfangston mit Oktave als Pflicht, Taktart, Auftakt, Takte, Option
  „Überbindungen und Pausen kommen vor“; werden gespeichert, Anfangston nach jedem Diktat neu), Aufnahme über
  AudioWorklet mit 22050 Hz und Wake Lock, Auswertung im Web Worker mit Fortschritt,
  „Fertig“-Bildschirm, Auflösen mit ABC (Kopieren), Notenbild (abcjs), Abspielen,
  Warnungen und unsicheren Takten, Aufnahme als WAV speichern, Audiodatei laden, Mikrofon-Test
- **Analysekern** (`src/core/`, plattformunabhängig, ca. 0,4–1 s pro Minute Audio in Node):
  - Onsets (SuperFlux), Doppel-Onsets zusammengefasst, Tonhöhe per harmonischer Summe auf dem
    neu hinzugekommenen Spektrum, Untertonprüfung gegen Oberton-Fehler (Lautsprecher-Färbung)
  - Klavier/Stimme/Rauschen: logistische Regression über 9 Merkmale + Tonlagen- und Geisterton-Filter
  - Tonwiederholungen: Tonhöhe aus dem Gesamtspektrum bei erneutem Anschlag, Rettung über
    Anstieg der Teiltöne
  - Loslass-Erkennung (steiler Energieabfall) für Pausen
  - Durchgänge, Referenzmelodie per Mehrheitsentscheid über alle Durchgänge, Verlängern der
    Referenz, Rettung systematisch verpasster Töne, Zuordnung kurzer Ausschnitte nach Spielreihenfolge
  - Taktgrenzen aus Anfängen/Enden der Ausschnitte + Abgleich mit der Zeit
  - Anfangston als feste Größe (Töne davor weg, erster Ton = Angabe)
  - Rhythmus: Viterbi über Raster (1/12 Viertel, also auch Triolen) und Tempo; bei bekannter
    Taktanzahl über die ganze Melodie mit „kein Ton über den Taktstrich“ (jeder Takt = 4 Viertel)
  - Schreibweise nach Tonart (Dur/Moll), ABC mit Überbindungen, Triolen und korrekten Vorzeichen
  - Warnung, wenn die Tonart nicht passt
- **Testumgebung:** Generator für synthetische Diktate (`tools/synth`, neu: `synth-profil`), `npm run eval`,
  76 künstliche + 8 echte Testdiktate, Diagnose `tools/eval/dbg_pitch.ts`, `dbg_run.ts`
- **Ende-zu-Ende geprüft** in Chrome ohne Bildschirm: Datei laden und Aufnahme über Fake-Mikrofon

## Noch nicht getestet

- Neue echte Diktate, die nicht zum Entwickeln benutzt wurden (der einzige ehrliche Test)
- Echtes Klavier im Raum statt Lautsprecher

## Bekannte Probleme / Risiken

- **Schwere Bedingungen** (viel Hall, Rauschen, viel Sprache dazwischen): Töne werden
  verpasst oder Geistertöne erkannt, dann stimmen Struktur und Rhythmus nicht.
- **Tonwiederholungen und kurze Töne** werden manchmal in allen Durchgängen verpasst.
- **Pausen am Taktanfang** verschieben die Zeitmessung der Takte (meist abgefangen).
- **Nur ein kompletter Durchgang ohne Ausschnitte:** Taktgrenzen kommen dann nur aus dem Tempo
  (weniger zuverlässig).
- Der Klavier/Stimme-Klassifikator ist auf synthetischen Daten trainiert. Bei sehr starker
  Lautsprecher-Färbung (2 von 16 künstlichen Profil-Diktaten) stuft er Töne zu schwach ein.
  Nachtraining erst mit mehr echten Daten.
- Bei bekannter Taktanzahl muss die erkannte Tonfolge stimmen: Ein zusätzlicher oder fehlender
  Ton wird in die 4 Takte gequetscht (falscher Rhythmus in diesem Takt).
- Notenbild ohne Balken (nur Optik).

## Verlauf

| Datum      | Was |
|------------|-----|
| 28.11.2026 | Setup: Repo, Deployment, Mikrofon-Testseite, Projektdokumente |
| 28.11.2026 | M0 Recherche (Basic Pitch gemessen, eigener Detektor), M1 Testdaten-Generator + Auswertung |
| 28.11.2026 | M2–M6 Analysekern, M7 App-Oberfläche, Ende-zu-Ende-Test |
| 29.11.2026 | Genauigkeit: Tonwiederholungen, Taktanfänge, Pausen, Tempo-Vorwissen, Klassifikator neu trainiert |
| 30.11.2026 | Fix: Absturz „ungültiger Bruch 13.5/6“ (punktierte Achtel neben Triole im ABC-Schreiber), Sicherheitsnetz, Aufnahme bei Fehler speicherbar (Version ada842d) |
| 01.12.2026 | Echte Diktate ausgewertet: Untertonprüfung, Doppel-Onsets, 4 Takte ohne Überbindungen, Anfangston mit Oktave fest, Tonwiederholungen, Set synth-profil; echt 1/8 → 8/8 |
