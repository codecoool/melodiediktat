# Entwicklungsstand

**Zuletzt aktualisiert:** 04.12.2026
**Live-Version:** https://codecoool.github.io/melodiediktat/ (Versionskennung unten in der App)
**Repo:** https://github.com/codecoool/melodiediktat

## Kurzfassung

**Neu am 4.12. (Auftrag `docs/PROMPT-COMPUTER.md`):** Die App läuft jetzt auch am Computer
(Windows, Chrome) gut: breites Layout, Maus, Tastatur, Drag & Drop. Audiodateien (auch **M4A mit
AAC**) kommen zuerst auf den neuen Bildschirm **„Datei vorbereiten“**: anhören, mit zwei Griffen
**Anfang und Ende** festlegen, Angaben machen, „Analysieren“. Ausgewertet wird nur der Ausschnitt.
Der Analysekern ist unverändert (gleiche Kennzahlen).

Messung an Marlos 8 echten Diktaten: zugeschnitten (sauber, mitten in Tönen oder genau am Anschlag)
**8 von 8** richtig, als M4A mit 128 kbit/s ebenfalls 8 von 8. Dafür wird der Schnitt-Anfang auf
das Analyse-Raster (256 Samples ≈ 11,6 ms) gelegt; ohne das waren es 7 von 8, weil der Kern bei
Test 3 empfindlich auf kleinste Verschiebungen reagiert (siehe Probleme). Nur **einen** Durchgang
auszuschneiden reicht nicht (1 von 8): Die Wiederholungen der Takte braucht die Auswertung.

Stand der Erkennung (1.12., unverändert): echte Diktate 8 von 8 (Entwicklungsdaten, zu optimistisch),
künstliche Diktate wie Marlos (`synth-profil`) 75 % komplett richtig, Holdout 69 %.

## Fertig

- **App:** Angaben (Tonart, Anfangston mit Oktave als Pflicht – Liste nur mit „e¹“, „fis²“ usw.,
  passend zur Tonart –, Taktart, Auftakt, Takte, Option
  „Überbindungen und Pausen kommen vor“; werden gespeichert, Anfangston nach jedem Diktat neu), Aufnahme über
  AudioWorklet mit 22050 Hz und Wake Lock, Auswertung im Web Worker mit Fortschritt,
  „Fertig“-Bildschirm, Auflösen mit ABC (Kopieren), Notenbild (abcjs), Abspielen,
  Warnungen und unsicheren Takten, Aufnahme als WAV speichern, Mikrofon-Test
- **Datei vorbereiten (4.12.):** Datei per Knopf oder Drag & Drop, Dekodieren mit `decodeAudioData`
  (Mono, 22050 Hz), Wellenform mit Zeitachse, Abspielen/Pause, ±5 s, Klick/Ziehen in der Zeitleiste,
  Griffe A/E (Maus, Finger, Tastatur: Pfeile ±0,1 s, Umschalt ±1 s, Bild ±5 s), Zeitfelder (`m:ss,s`),
  ±0,1 s, „Anfang hier“/„Ende hier“, „Ausschnitt abspielen“, Tastenkürzel (Leertaste, ←/→, A, E),
  Mindestlänge 3 s, Angaben auf demselben Bildschirm, „Analysieren“ prüft den Anfangston,
  Analyse nur des Ausschnitts, „Ausschnitt speichern (WAV)“
- **M4A:** AAC in `.m4a`/`.mp4` (44,1/48 kHz, Mono/Stereo, 64–256 kbit/s) in Chrome geprüft;
  `accept` mit `.m4a/.mp4/.aac`; nicht lesbare Dateien (z. B. Apple Lossless) mit Meldung samt Dateityp
- **Computer-Layout (ab 900 px):** Startbildschirm zweispaltig (Aufnahme | Datei mit großer
  Ablagefläche), „Datei vorbereiten“ mit Ausschnitt | Angaben, „Analysieren“ bleibt unten sichtbar,
  Hover/Fokus, geräteneutrale Texte, Manifest `orientation: any`. Handy-Layout wie bisher.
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
- **Testumgebung:** Generator für synthetische Diktate (`tools/synth`), `npm run eval` (neu: `--trim`),
  AAC-Testmengen (`tools/eval/make_codec.py`), 76 künstliche + 8 echte Testdiktate, Diagnose
  `tools/eval/dbg_pitch.ts`, `dbg_run.ts`, Ende-zu-Ende-Tests `tools/e2e/` (Datei vorbereiten bei
  1920×1080, 1366×768, 412×915; Aufnahme mit Fake-Mikrofon)

## Noch nicht getestet

- **Am echten Windows-PC** mit Chrome und einer echten M4A-Datei (z. B. aus der Diktiergerät-App
  des Handys). Geprüft ist Chrome ohne Bildschirm unter Linux; dass Windows-Chrome AAC genauso
  dekodiert, ist eine Vermutung, ungeprüft.
- **Die neue Version auf dem S21** (Handy-Ablauf soll unverändert sein; Bildschirm „Datei vorbereiten“
  mit dem Finger)
- Neue echte Diktate, die nicht zum Entwickeln benutzt wurden (der einzige ehrliche Test)
- Echtes Klavier im Raum statt Lautsprecher
- Edge und Firefox (nicht Ziel; Edge ist Chromium und sollte gehen, Vermutung, ungeprüft)

## Bekannte Probleme / Risiken

- **Raster-Empfindlichkeit des Kerns (gefunden 4.12.):** Verschiebt man die ganze Aufnahme von Test 3
  um 1,5–10 ms, wird in 6 von 7 Fällen d'' in Takt 1 doppelt erkannt (3/4 Takte). Die anderen 7 Tests
  sind stabil. 8 von 8 bei `echt` ist also auch etwas Glück. Die App legt den Schnitt-Anfang deshalb auf
  das Raster der Datei (dann sieht die Analyse dieselben Frames wie ohne Schnitt). Den Kern robuster zu
  machen ist eine Kernänderung (nur nach Absprache mit Marlo).
- **Nur ein Durchgang im Ausschnitt** (z. B. nur das erste komplette Vorspielen): 1 von 8 richtig, weil
  Taktgrenzen und Konsens aus den Wiederholungen kommen. In der App steht deshalb ein Tipp.
- **Schwache Kompression:** M4A mit 64 kbit/s Mono: 6 von 8 (128 kbit/s: 8 von 8). Aufnahme-Apps auf
  hohe Qualität stellen.
- **Apple Lossless (ALAC) in M4A** kann Chrome nicht dekodieren; die App meldet das verständlich.
- **Lange Dateien brauchen Speicher:** 30 Minuten M4A ≈ 0,6 GB nach dem Laden und bis ≈ 1,1 GB während
  der Auswertung (Chrome am PC unproblematisch, auf dem Handy eher Dateien bis 10–15 Minuten oder
  zuschneiden). Messwerte in `TESTERGEBNISSE.md`.
- **Schwere Bedingungen** (viel Hall, Rauschen, viel Sprache dazwischen): Töne werden
  verpasst oder Geistertöne erkannt, dann stimmen Struktur und Rhythmus nicht.
- **Tonwiederholungen und kurze Töne** werden manchmal in allen Durchgängen verpasst.
- **Pausen am Taktanfang** verschieben die Zeitmessung der Takte (meist abgefangen).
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
| 04.12.2026 | Computer + M4A + „Datei vorbereiten“ (Anhören, Anfang/Ende, nur Ausschnitt auswerten), Schnitt aufs Analyse-Raster, `eval --trim`, AAC-Testmengen, Ende-zu-Ende-Tests; Kern unverändert |
| 04.12.2026 | Anfangston-Liste übersichtlich: nur „e¹“, „fis²“ usw., Namen passend zur Tonart (Moll mit erhöhter 6./7. Stufe), nach Oktaven gruppiert |
