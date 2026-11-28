# Recherche – Bausteine und fremde Repositorys

Regeln für fremden Code:
- **MIT / BSD / Apache-2.0**: Übernahme erlaubt, Quelle und Lizenz im Code und in `THIRD_PARTY.md` angeben
- **GPL / AGPL / LGPL**: Code nicht übernehmen, weil sonst das ganze Projekt unter diese Lizenz fällt. Ideen ja.
- **Keine Lizenz**: nur Ideen übernehmen, keinen Code kopieren
- Vor Übernahme prüfen: Wird das Projekt gepflegt? Ist der Code gut? Gibt es Tests?

## Geprüft

| Baustein | Zweck | Lizenz | Stand | Bewertung |
|----------|-------|--------|-------|-----------|
| [pitchy](https://github.com/ianprime0509/pitchy) | Tonhöhe (McLeod Pitch Method) | MIT | 4.1.0 | im Setup-Test; für die Analyse nicht mehr nötig |
| [@spotify/basic-pitch](https://github.com/spotify/basic-pitch-ts) | Notentranskription (TF.js) | Apache-2.0 | 1.0.1, TF.js 3.x | **gemessen** (siehe unten); vorerst nicht im Einsatz |
| [abcjs](https://github.com/paulrosen/abcjs) | ABC zeichnen und abspielen | MIT | 6.7.3 | für „Auflösen“ (Notenbild) und ABC-Gegenprobe |
| [VexFlow](https://github.com/vexflow/vexflow) | Notensatz | MIT | 5.11.0 | nicht nötig, abcjs reicht |
| [scorpiano](https://github.com/BojanSof/scorpiano) | Monophone Klavier-Transkription mit DSP (Python) | **keine Lizenz** | 2021 | Nur Ideen. Recht einfacher Ansatz: Energie-Novelty-Onsets, YIN, Tempo aus IOIs. Enthält 10 echte Digitalpiano-Aufnahmen bekannter Melodien, die lokal als Zusatztest nutzbar sind (nicht weitergeben). |
| [openmusic-project/RQ](https://github.com/openmusic-project/RQ) | Rhythmus-Quantisierung mit Rhythmusbäumen und DP | nicht geprüft | – | nur Idee: rekursive Unterteilung + DP |
| [ntrocado/music-spelling](https://github.com/ntrocado/music-spelling) | Tonnamen-Schreibweise (Common Lisp) | Apache-2.0 | 2023 | Idee übernommen: Strafpunkte für unnötige Vorzeichen, übermäßige/verminderte Schritte, Eis/Fes/His/Ces, aufwärts mit B und abwärts mit Kreuz |
| MuseScore `pitchspelling.cpp` | Cambouropoulos-Algorithmus | GPL | – | nur Idee |

### Messung Basic Pitch (28.11.2026)

Testmelodie, 17 Töne, mit Tonwiederholungen, Achteln, Punktierung, Triole und Pause, FluidSynth-Klavier:
- Alle 17 Töne wurden gefunden, Onsets auf ±15 ms genau, Tonwiederholungen sauber getrennt.
- Dazu kamen **5 zusätzliche Töne**: Obertöne bzw. Geistertöne (Amplitude ≈ 0,3) und ein Ton nach
  dem Ende mit hoher Amplitude.
- Rechenzeit in Node (TF.js-CPU-Backend, 2 Kerne): **1,1 s pro Sekunde Audio**. Ein Diktat von
  2 Minuten braucht damit rund 2 Minuten. Das WASM-Backend scheitert ohne Anpassung
  (`tf.fill` ohne dtype). Hängt von TF.js 3.x ab (veraltet).
- **Entscheidung:** eigener DSP-Detektor (schnell, kontrollierbar, liefert gleich die Merkmale
  für den Klavier/Stimme-Filter). Basic Pitch bleibt Kandidat, falls der DSP-Detektor an
  echten Aufnahmen scheitert (Vergleich in M8).

## Ansätze aus der Literatur (nur Ideen)

- **Rhythmus und Tempo gemeinsam schätzen**: Raphael, „Automated Rhythm Transcription“
  (ISMIR 2001) und Cemgil u. a. Ein Wahrscheinlichkeitsmodell aus Rhythmus-Prozess und
  Tempo-Prozess, gelöst mit dynamischer Programmierung. Basis für unsere Quantisierung,
  erweitert um mehrere Durchgänge desselben Takts.
- **Onsets**: SuperFlux (Böck & Widmer 2013): spektraler Fluss mit Maximumfilter über die
  Frequenz, robust gegen Vibrato.
- **Tonhöhe**: harmonische Summe auf dem Spektrum. Bei überlappenden Tönen auf der
  *Zunahme* des Spektrums seit dem Onset arbeiten (betont den neuen Ton).
- **Pitch Spelling**: Kostenfunktion nach Tonart (Quintenzirkel-Abstand) plus melodischer Kontext.

## Werkzeuge für synthetische Testdaten (im Container installiert)

- FluidSynth 2 mit drei Klavierklängen: FluidR3_GM, TimGM6mb, MuseScore_General_Lite
- espeak-ng mit MBROLA-Stimmen `mb-de2`, `mb-de6` (deutsche Sprache)
- sox, ffmpeg, numpy/scipy, pretty_midi/mido

## Notizen

- Weitere gefundene Projekte (Melodfy/ByteDance, piano_transcription) sind große
  PyTorch-Modelle für polyphones Klavier. Für das Handy zu schwer.
