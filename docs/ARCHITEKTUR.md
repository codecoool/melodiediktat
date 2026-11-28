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

### 1. Vorverarbeitung [Plan]
- Aufnahme direkt als PCM über einen `AudioWorklet` und laufend auf 22050 Hz heruntergerechnet,
  sodass auch 10 Minuten Aufnahme in den Speicher passen.
- Beim Laden einer Datei wird mit `decodeAudioData` dekodiert und dann gleich verarbeitet.

### 2. Notenereignisse [Plan, Kandidat: Basic Pitch]
- Favorit: **Spotify Basic Pitch** (`@spotify/basic-pitch`, Apache-2.0, TF.js). Das Modell liefert
  Wahrscheinlichkeiten für Onset, Frame und Kontur, daraus werden Notenereignisse.
  Zu prüfen: Rechenzeit für mehrere Minuten Audio auf dem S21 und ob es in Node läuft (für die Auswertung).
- Rückfallebene: eigener Onset-Detektor (Spectral Flux bzw. Superflux) und Tonhöhe pro Segment
  mit pitchy oder pYIN.
- Schwierigster Fall: **Tonwiederholungen** (gleicher Ton mehrmals hintereinander), weil sie nur
  am Onset zu erkennen sind.

### 3. Quellen-Filter [Plan]
- **Akkorde**: Mehrere gleichzeitige Töne gelten als Akkord oder Kadenz und gehören nicht zur
  Melodie. Sie dienen aber als Hinweis auf die Tonart.
- **Stimme (Reden/Summen)** und Klavier unterscheiden sich durch:
  - Einschwingen: Klavier hart (wenige ms), Stimme weich
  - Hüllkurve: Klavier klingt ab, Stimme hält oder schwankt
  - Tonhöhenverlauf: Klavier stabil, Stimme mit Vibrato und Gleiten, Sprache springt
  - Inharmonizität: Klaviersaiten haben leicht gespreizte Obertöne
  - Sprache hat stimmlose Anteile (Rauschen)
- Erst regelbasiert mit Merkmalen. Falls nötig später ein kleiner Klassifikator.

### 4. Stimmung & Oktave [Plan]
- Globale Stimmung = Median der Cent-Abweichungen aller Klaviertöne.
- Der Anfangston legt die Oktave fest und prüft die Plausibilität. Passt die Angabe nicht zur
  Messung, gibt es eine Warnung.

### 5. Durchgänge finden [Plan]
- Grenzen liegen an Stellen mit Stille oder Nicht-Klavier-Ereignissen, die länger dauern als ein
  typischer Notenabstand. Die Schwelle passt sich an das Tempo an.

### 6. Struktur erkennen [Plan]
- Paarweiser Abgleich der Durchgänge (Sequenz-Alignment auf Intervallfolgen,
  z. B. Needleman-Wunsch bzw. Smith-Waterman).
- Der längste Durchgang ist die komplette Melodie. Die kurzen Durchgänge werden als Ausschnitte
  zugeordnet (T1, T1–T2, T2, …). Daraus folgen die **Taktgrenzen** und die **Taktanzahl**.
- Das erwartete Muster (komplett, Tk, Tk–Tk+1, …) dient als A-priori-Wissen. Abweichungen
  (Wiederholungen, zusätzlicher kompletter Durchgang) sind erlaubt.

### 7. Konsens [Plan]
- Alle Vorkommen eines Takts werden aufeinander ausgerichtet, dann Mehrheitsentscheid pro Ton.
- Notendauern werden je Durchgang auf das lokale Tempo normiert und gemittelt.

### 8. Rhythmus [Plan]
- Tempo je Durchgang aus den Onset-Abständen. Taktlänge = 4 Schläge (bei 4/4).
- Quantisierung per dynamischer Programmierung bzw. HMM über Raster-Kandidaten (binär und
  triolisch) mit A-priori-Kosten: einfache Werte sind wahrscheinlicher, Triolen nur als ganze Gruppe.
- **Pausen**: Ein Klavierton endet beim Loslassen mit einem deutlichen Energieabfall (Dämpfer),
  ein natürliches Abklingen ist dagegen langsam. Ist die Lücke bis zum nächsten Onset groß genug,
  entsteht eine Pause.
- Überbindungen über den Taktstrich ergeben sich aus der Quantisierung (Synkopen).

### 9. Schreibweise [Plan]
- Tonart → Vorzeichen. Leitereigene Töne werden nach Tonart geschrieben. Fremde Töne: aufwärts
  eher Kreuz, abwärts eher B, nach der Quintenzirkel-Nähe zur Tonart.
- Moll: erhöhte 6. und 7. Stufe als Auflösungszeichen bzw. Kreuz relativ zur Tonart.

### 10. ABC-Ausgabe [Plan]
- `X:1`, `M:4/4`, `L:1/8` (oder 1/16, falls nötig), `K:<Tonart>`, Taktstriche, `|]` am Ende.
- Vorzeichen gelten in ABC bis zum Taktende, also müssen Auflösungszeichen (`=`) korrekt
  gesetzt werden.
- Triolen als `(3abc`, Punktierungen über Längen (`A3 B`), Pausen `z`, Überbindungen `-`.
- Gegenprobe: Das erzeugte ABC wird mit abcjs geparst. Das muss fehlerfrei gelingen.

## Oberfläche [Plan]

Einstellungen → Aufnahme (Wake Lock, Pegel, Zeit) → Auswertung (Web Worker, Fortschritt) →
„Fertig“ → **Auflösen** (ABC, Notenbild und Abspielen mit abcjs, Unsicherheiten) →
Aufnahme speichern / Datei laden / Neu.

## Test-Infrastruktur [Plan]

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
| 28.11.2026 | Vorwissen als Hinweis statt Zwang | falsche Eingaben dürfen nicht unbemerkt zu falschen Ergebnissen führen |
| 28.11.2026 | Mikrofon ohne Echo-/Rauschunterdrückung und automatische Verstärkung | diese Sprachfilter verfälschen Klaviertöne |
