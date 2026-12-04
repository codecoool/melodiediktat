# Architektur – Melodiediktat-App

Dieses Dokument beschreibt den geplanten Aufbau. Was davon schon umgesetzt ist, steht in
`ENTWICKLUNGSSTAND.md`. Begründete Entscheidungen werden unten im Entscheidungslog festgehalten.
Markierungen: **[Plan]** = noch nicht gebaut, **[fertig]** = umgesetzt, **[offen]** = noch zu klären.

## Grundprinzipien

1. **Der Analysekern ist plattformunabhängig.** Reine TypeScript-Funktionen auf `Float32Array`
   und Datenstrukturen, ohne DOM. Dadurch läuft derselbe Code im Browser (Web Worker) und in
   Node (Tests, Auswertungsskript).
2. **Jede Stufe hat klare Ein- und Ausgaben** und eigene Unit-Tests.
3. **Vorwissen (Tonart, Anfangston, Taktart, Auftakt) geht als Wahrscheinlichkeit ein**, nicht
   als harte Regel. Konflikte werden gemeldet.
4. **Unsicherheit wird mitgeführt**, jede Stufe liefert eine Konfidenz, und die Oberfläche zeigt
   unsichere Stellen an.
5. **Gemessen statt geraten.** Jede Änderung am Kern wird mit dem Auswertungsskript gegen die
   Testdaten gemessen, die Ergebnisse stehen in `TESTERGEBNISSE.md`.

## Pipeline (Analysekern)

```
Aufnahme (PCM, mono)
  │
  ├─ 1. Vorverarbeitung        Resampling auf 22050 Hz, Normalisierung, Pegelverlauf
  ├─ 2. Notenereignisse        Onset, Offset, Tonhöhe, Lautstärke, Konfidenz je Ton
  ├─ 3. Quellen-Filter         Klavier ↔ Stimme (Reden/Summen) ↔ Akkorde
  ├─ 4. Stimmung & Oktave      Abweichung des Klaviers in Cent, Anfangston-Abgleich
  ├─ 5. Durchgänge finden      Aufteilung in Phrasen (Pausen, Unterbrechungen)
  ├─ 6. Struktur erkennen      Welcher Durchgang ist welcher Taktbereich (komplett, T1, T1–T2 …)
  ├─ 7. Konsens                Abgleich aller Durchgänge → eine Tonfolge, Mehrheitsentscheid
  ├─ 8. Rhythmus               Tempo, Taktgrenzen, Quantisierung (inkl. Triolen/Punktierung/Pausen)
  ├─ 9. Schreibweise           Tonart-abhängige Vorzeichen (fis/ges), Moll-Leittöne
  └─ 10. ABC-Ausgabe            Kopf, Takte, Überbindungen, Triolen, Pausen, Vorzeichen-Regeln
        + Unsicherheiten, Warnungen
```

### 1. Vorverarbeitung [fertig]
- Aufnahme direkt als PCM über einen `AudioWorklet` und laufend auf 22050 Hz heruntergerechnet,
  sodass auch 10 Minuten Aufnahme in den Speicher passen.
- Beim Laden einer Datei wird mit `decodeAudioData` dekodiert und dann gleich verarbeitet.

### 2. Notenereignisse [fertig: eigener DSP-Detektor]
- Favorit: **Spotify Basic Pitch** (`@spotify/basic-pitch`, Apache-2.0, TF.js). Das Modell liefert
  Wahrscheinlichkeiten für Onset, Frame und Kontur, daraus werden Notenereignisse.
  Zu prüfen: Rechenzeit für mehrere Minuten Audio auf dem S21 und ob es in Node läuft (für die Auswertung).
- Rückfallebene: eigener Onset-Detektor (Spectral Flux bzw. Superflux) und Tonhöhe pro Segment
  mit pitchy oder pYIN.
- Schwierigster Fall: **Tonwiederholungen** (gleicher Ton mehrmals hintereinander), weil sie nur
  am Onset zu erkennen sind.

### 3. Quellen-Filter [fertig]
- **Akkorde**: Mehrere gleichzeitige Töne gelten als Akkord oder Kadenz und gehören nicht zur
  Melodie. Sie dienen aber als Hinweis auf die Tonart.
- **Stimme (Reden/Summen)** und Klavier unterscheiden sich durch:
  - Einschwingen: Klavier hart (wenige ms), Stimme weich
  - Hüllkurve: Klavier klingt ab, Stimme hält oder schwankt
  - Tonhöhenverlauf: Klavier stabil, Stimme mit Vibrato und Gleiten, Sprache springt
  - Inharmonizität: Klaviersaiten haben leicht gespreizte Obertöne
  - Sprache hat stimmlose Anteile (Rauschen)
- Erst regelbasiert mit Merkmalen. Falls nötig später ein kleiner Klassifikator.

### 4. Stimmung & Oktave [Anfangston fest (1.12.); Stimmung noch nicht]
- Globale Stimmung = Median der Cent-Abweichungen aller Klaviertöne (noch offen).
- **Untertonprüfung** je Anschlag: Liegt die gefundene Tonhöhe f auf einem Oberton (2., 3. oder
  4. Teilton) eines tieferen Tons, dessen eigene Teiltöne (keine Vielfachen von f) als neu
  angeschlagene Spitzen im Zuwachs-Spektrum stehen, gilt der tiefere Ton. Nötig, weil Lautsprecher
  bzw. Raum einzelne Bereiche um 15–30 dB betonen können (Marlos Aufnahmen: um 1 kHz).
- Der **Anfangston** (mit Oktave) gilt als sicher: Töne davor fallen weg, der erste Ton bekommt
  die angegebene Tonhöhe.

### 5. Durchgänge finden [fertig]
- Grenzen liegen an Stellen mit Stille oder Nicht-Klavier-Ereignissen, die länger dauern als ein
  typischer Notenabstand. Die Schwelle passt sich an das Tempo an.

### 6. Struktur erkennen [fertig]
- Paarweiser Abgleich der Durchgänge (Sequenz-Alignment auf Intervallfolgen,
  z. B. Needleman-Wunsch bzw. Smith-Waterman).
- Der längste Durchgang ist die komplette Melodie. Die kurzen Durchgänge werden als Ausschnitte
  zugeordnet (T1, T1–T2, T2, …). Daraus folgen die **Taktgrenzen** und die **Taktanzahl**.
- Das erwartete Muster (komplett, Tk, Tk–Tk+1, …) dient als A-priori-Wissen. Abweichungen
  (Wiederholungen, zusätzlicher kompletter Durchgang) sind erlaubt.

### 7. Konsens [fertig]
- Alle Vorkommen eines Takts werden aufeinander ausgerichtet, dann Mehrheitsentscheid pro Ton.
- Notendauern werden je Durchgang auf das lokale Tempo normiert und gemittelt.

### 8. Rhythmus [fertig]
- Tempo je Durchgang aus den Onset-Abständen. Taktlänge = 4 Schläge (bei 4/4).
- Quantisierung per dynamischer Programmierung bzw. HMM über Raster-Kandidaten (binär und
  triolisch) mit A-priori-Kosten: einfache Werte sind wahrscheinlicher, Triolen nur als ganze Gruppe.
- **Pausen**: Ein Klavierton endet beim Loslassen mit einem deutlichen Energieabfall (Dämpfer),
  ein natürliches Abklingen ist dagegen langsam. Ist die Lücke bis zum nächsten Onset groß genug,
  entsteht eine Pause.
- Überbindungen über den Taktstrich ergeben sich aus der Quantisierung (Synkopen).
- **Bei bekannter Taktanzahl** (Standard 4): ein Viterbi über die ganze Melodie, Ende genau am
  Ende von Takt 4. Ohne die Option „Überbindungen und Pausen“ darf kein Ton über einen
  Taktstrich reichen, also beginnt jeder Takt mit einem Ton auf der Eins und ergibt genau seine
  Länge. Anfänge/Enden der Ausschnitte sind weiche Stimmen für Taktgrenzen. Pausen nur bei
  Lücken ab 1,5 Schlägen. Konsens-Abstände nur aus Tonpaaren ohne eingeschobene Zusatznote.

### 9. Schreibweise [fertig]
- Tonart → Vorzeichen. Leitereigene Töne werden nach Tonart geschrieben. Fremde Töne: aufwärts
  eher Kreuz, abwärts eher B, nach der Quintenzirkel-Nähe zur Tonart.
- Moll: erhöhte 6. und 7. Stufe als Auflösungszeichen bzw. Kreuz relativ zur Tonart.

### 10. ABC-Ausgabe [fertig]
- `X:1`, `M:4/4`, `L:1/8` (oder 1/16, falls nötig), `K:<Tonart>`, Taktstriche, `|]` am Ende.
- Vorzeichen gelten in ABC bis zum Taktende, also müssen Auflösungszeichen (`=`) korrekt
  gesetzt werden.
- Triolen als `(3abc`, Punktierungen über Längen (`A3 B`), Pausen `z`, Überbindungen `-`.
- Gegenprobe: Das erzeugte ABC wird mit abcjs geparst. Das muss fehlerfrei gelingen.

## Oberfläche [fertig]

Einstellungen → Aufnahme (Wake Lock, Pegel, Zeit) → Auswertung (Web Worker, Fortschritt) →
„Fertig“ → **Auflösen** (ABC, Notenbild und Abspielen mit abcjs, Unsicherheiten) →
Aufnahme speichern / Datei laden / Neu.

### Datei vorbereiten: Anhören und Zuschneiden [fertig, 4.12.]

Auftrag: `docs/PROMPT-COMPUTER.md`. Für Dateien (nicht für Mikrofon-Aufnahmen):

```
Datei wählen / hineinziehen ─→ dekodieren (decodeAudioData, Mono, 22050 Hz)
  └─ „Datei vorbereiten“: Angaben · Wellenform · Abspielen · Griffe Anfang/Ende
       └─ „Analysieren“: nur Samples [Anfang, Ende) → Web Worker → analyze() (unverändert)
            └─ wie bisher: „Fertig“ → „Auflösen“
```

- **Kern unverändert.** Zuschneiden ist reine App-Logik (`src/audio/trim.ts`, testbar ohne DOM).
  Gemessen mit `npm run eval -- echt --trim`: ein harter Schnitt genügt, aber der **Anfang wird auf das
  Analyse-Raster aufgerundet** (Vielfaches von 256 Samples bei 22050 Hz, höchstens 11,6 ms später als
  gewählt). Dann sieht die Analyse im Ausschnitt dieselben Frames wie in der ganzen Datei.
- **Was man hört, wird ausgewertet:** Abspielen über Web Audio (`src/audio/player.ts`) aus denselben
  dekodierten Samples (Mono, 22050 Hz), kein zweites `<audio>`-Element mit eigenem Dekoder. Der Puffer
  fürs Abspielen entsteht beim ersten Abspielen und wird beim Analysieren freigegeben.
- Wellenform (`src/audio/waveform.ts`): Minimum/Maximum je 256 Samples einmal berechnen, je Breite zu
  Spalten zusammenfassen, auf einem Canvas zeichnen (Zwischenebene + Abspielkopf je Frame).
- Bedienung (`src/ui/prepare.ts`): Griffe sind DOM-Elemente über dem Canvas (Pointer Events, `role=slider`,
  Pfeiltasten), Zeitfelder `m:ss,s`, Tastenkürzel nur auf diesem Bildschirm und nicht beim Tippen.
- Die Angaben gibt es nur einmal: Das Formular wird zwischen Start- und Vorbereiten-Bildschirm verschoben.
- Breite Bildschirme (ab 900 px) bekommen ein eigenes Layout; das Handy-Layout bleibt.

## Test-Infrastruktur [fertig]

- **Synthetische Diktate**: Zufallsmelodien nach den Regeln aus `ANFORDERUNGEN.md` →
  Abspielplan (komplett, T1, T1–T2 …, mit zufälligen Wiederholungen) → MIDI → Klavierklang
  (FluidSynth mit freier Klavier-SoundFont, Rückfallebene: additive Synthese mit
  Inharmonizität) → Störungen: Tempo-Schwankung je Durchgang, Rubato, Ritardando, Kadenz
  davor, Sprache (z. B. espeak-ng), Summen (Stimm-Synthese mit Vibrato), Hall, Rauschen.
- **Echte Diktate**: aus Marlos Ordner `Testdiktate/`. Sie kommen **nicht** ins öffentliche Repo
  (Stimmen anderer Personen).
- **Auswertungsskript** `npm run eval`: Pipeline auf alle Testfälle anwenden. Kennzahlen:
  Tonhöhen-Genauigkeit, Rhythmus-Genauigkeit, Anteil exakt richtiger Takte, Anteil exakt
  richtiger Diktate, Laufzeit.

## Entscheidungslog

| Datum      | Entscheidung | Grund |
|------------|--------------|-------|
| 28.11.2026 | Web-App (PWA) statt nativer App oder Unity | läuft auf jedem Handy ohne App Store, einfach zu veröffentlichen, Marlos Wunsch |
| 28.11.2026 | Vite + TypeScript strict, kein UI-Framework | schlank, wenig Abhängigkeiten. Neu bewerten, falls die Oberfläche wächst. |
| 28.11.2026 | Ausgabe als ABC-Notation | eindeutiger Standard-Textcode, abcjs kann ihn zeichnen und abspielen |
| 28.11.2026 | Auswertung erst nach dem Stoppen | ganze Aufnahme verfügbar, daher genauer (Tempo, Stimmung, Konsens) |
| 28.11.2026 | Nur ein Handy, keine Übertragung | mit Marlo vereinbart, Fokus auf Üben |
| 28.11.2026 | Ergebnis erst nach „Auflösen“ | Übungsmodus: erst selbst schreiben, dann vergleichen |
| 28.11.2026 | Vorwissen als Hinweis statt Zwang | falsche Eingaben dürfen nicht unbemerkt zu falschen Ergebnissen führen (für den Anfangston am 1.12. geändert, s. u.) |
| 28.11.2026 | Mikrofon ohne Echo-/Rauschunterdrückung und automatische Verstärkung | diese Sprachfilter verfälschen Klaviertöne |
| 28.11.2026 | Eigener DSP-Detektor statt Basic Pitch | Basic Pitch: 1,1 s Rechenzeit pro s Audio in Node, Geistertöne, TF.js 3.x; DSP: 0,4–1 s pro **Minute**, Merkmale direkt verfügbar |
| 28.11.2026 | Klavier/Stimme per logistischer Regression (9 Merkmale) | Handregeln trennten Sprache schlecht; Gewichte auf synthetischen Daten, Holdout geprüft |
| 28.11.2026 | Durchgänge erst grob trennen, dann über die Struktur zusammenfügen | lange Töne/Pausen und Sprache machen feste Schwellen unzuverlässig |
| 28.11.2026 | Referenz = Durchgang, in den die anderen am besten passen; Konsens per Mehrheit | einzelne Erkennungsfehler werden durch 4–5 Wiederholungen je Takt ausgeglichen |
| 28.11.2026 | Rettung schwacher Kandidaten nur bei Übereinstimmung über ≥ 2 Durchgänge | Sprache wiederholt sich nicht an derselben Stelle, verpasste Töne schon |
| 01.12.2026 | Anfangston ist ein hartes Faktum (mit Oktave, Pflicht, nach jedem Diktat neu) | Marlo: „immer korrekt“; die Warnung + gemessener Ton war in den Tests oft falsch. Ersetzt „Vorwissen als Hinweis“ für den Anfangston |
| 01.12.2026 | Feste Taktanzahl (Standard 4) und „keine Überbindungen“ als Standard, abschaltbar | Marlos Diktate: immer 4/4, 4 Takte, keine Überbindungen; jeder Takt = 4 Viertel klärt z. B. Triole vs. Punktierung |
| 01.12.2026 | Untertonprüfung statt Änderung der Salienz-Gewichte | gezielt gegen Oberton-Fehler, Merkmale des Klassifikators bleiben unverändert |
| 01.12.2026 | Doppel-Onsets nur bei Oberton-Tonhöhe oder deutlich schwächerem zweiten Onset zusammenfassen | pauschales Zusammenfassen < 80 ms ließ Sprache öfter als Klavier durchgehen |
| 01.12.2026 | Neues Testset synth-profil, Klassifikator nicht nachtrainiert | Bedingungen wie bei Marlo nachbilden; mit nur 8 echten Diktaten droht Überanpassung |
| 28.11.2026 | Taktgrenzen aus Ausschnitt-Grenzen + Zeitabgleich (Taktdauer D, Vielfache) | einzelne verpasste Ausschnitte würden sonst Takte verschlucken |
| 28.11.2026 | Rhythmus: Viterbi über absolute Position (Raster 1/12 Viertel) × Tempo, Taktgrenzen als harte Nebenbedingung | löst Verdopplungs-/Halbierungsfehler und Triolen/Punktierung gemeinsam |
| 28.11.2026 | ABC: Vorzeichen auch bei Wiederholung im Takt setzen, Überbindungen über Taktstriche mit erneutem Vorzeichen | eindeutig für jeden ABC-Leser |
| 28.11.2026 | Abspielen mit eigenem Klang statt abcjs-Synth | abcjs lädt Klänge aus dem Netz; eigener Klang funktioniert offline |
| 04.12.2026 | Zuschneiden in der App-Schicht, Analysekern unverändert | Marlos Vorgabe: der Algorithmus ist gut; die Analyse bekommt einfach nur den gewählten Ausschnitt |
| 04.12.2026 | Datei-Wiedergabe über Web Audio aus dem dekodierten Puffer, nicht über `<audio>` | Zeitleiste und analysierte Samples stammen aus demselben Dekoder; bei AAC könnten zwei Dekoder um einige 10 ms versetzt sein |
| 04.12.2026 | Neuer Ablauf nur für Dateien; Mikrofon-Aufnahme wertet weiter sofort aus | Marlos Entscheidung (4.12.) |
| 04.12.2026 | Schnitt-Anfang aufs Analyse-Raster aufrunden statt Ein-/Ausblenden oder Stille | echt zugeschnitten 7/8 → 8/8 (a, b, c); Ein-/Ausblenden änderte nichts, Stille verschlechterte; Ursache ist die Raster-Empfindlichkeit des Kerns (Test 3) |
| 04.12.2026 | Abspielen mit 22050 Hz Mono statt einer zweiten Fassung in voller Qualität | zum Finden von Anfang und Ende reicht 11 kHz Bandbreite; spart bei 30 min ≈ 0,5 GB und garantiert dieselben Samples |
| 04.12.2026 | Kein eigener M4A-Dekoder (WebCodecs/Demuxer) | Chrome dekodiert alle üblichen AAC-Varianten; nur ALAC nicht, dafür eine klare Meldung |
