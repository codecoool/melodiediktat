# Recherche – Bausteine und fremde Repositorys

Regeln für fremden Code:
- **MIT / BSD / Apache-2.0**: Übernahme erlaubt, Quelle und Lizenz im Code und in `THIRD_PARTY.md` angeben
- **GPL / AGPL / LGPL**: Code nicht übernehmen, weil sonst das ganze Projekt unter diese Lizenz fällt. Ideen ja.
- **Keine Lizenz**: nur Ideen übernehmen, keinen Code kopieren
- Vor Übernahme prüfen: Wird das Projekt gepflegt? Ist der Code gut? Gibt es Tests?

## Geprüft

| Baustein | Zweck | Lizenz | Version / Stand | Bewertung |
|----------|-------|--------|-----------------|-----------|
| [pitchy](https://github.com/ianprime0509/pitchy) | Tonhöhe (McLeod Pitch Method) | MIT | 4.1.0 | im Einsatz (Setup-Test) |
| [@spotify/basic-pitch](https://github.com/spotify/basic-pitch-ts) | Notentranskription (TF.js) | Apache-2.0 | 1.0.1 | Favorit für Notenereignisse, noch zu testen |
| [abcjs](https://github.com/paulrosen/abcjs) | ABC zeichnen und abspielen | MIT | 6.7.3 | geplant für „Auflösen“ |
| [VexFlow](https://github.com/vexflow/vexflow) | Notensatz | MIT | 5.11.0 | Alternative zu abcjs, vermutlich nicht nötig |

## Zu suchen (M0)

- Projekte zur Melodiediktat- bzw. Rhythmusdiktat-Erkennung
- Onset-Erkennung (Spectral Flux, SuperFlux), Klavier-Transkription
- Rhythmus-Quantisierung / Beat-Tracking (z. B. Ansätze aus music21, madmom, partitura,
  MuseScore-MIDI-Import – Lizenzen beachten)
- Pitch Spelling (Tonart-abhängige Vorzeichen)
- Sequenz-Alignment für Melodien
- Freie Klavier-SoundFonts, FluidSynth und espeak-ng im Container

## Notizen

(hier landen Erkenntnisse aus dem Lesen fremden Codes, mit Link)
