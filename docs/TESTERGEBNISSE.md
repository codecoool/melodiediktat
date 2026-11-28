# Testergebnisse

Wird nach jeder relevanten Änderung am Analysekern mit `npm run eval` ergänzt (neueste oben).
So sieht man, ob eine Änderung wirklich etwas verbessert hat.

## Kennzahlen

| Kennzahl | Bedeutung |
|----------|-----------|
| Tonhöhe  | Anteil der Melodietöne mit richtiger Tonhöhe (nach Zuordnung) |
| Rhythmus | Anteil der Melodietöne mit richtiger Dauer |
| Takte    | Anteil der Takte, die exakt stimmen (Tonhöhen, Dauern, Pausen, Schreibweise) |
| Diktate  | Anteil der Diktate, die komplett exakt stimmen |
| Laufzeit | Analysezeit pro Minute Audio (Container; S21 separat notieren) |

## Testmengen

| Name | Inhalt |
|------|--------|
| synth-leicht | Dur, nur Viertel/Halbe/Ganze, gleichmäßiges Tempo, ohne Störungen |
| synth-mittel | + Achtel, Punktierungen, Pausen, Tempo-Schwankung, Kadenz davor, etwas Sprache |
| synth-schwer | + Moll, fremde Vorzeichen, Triolen, Synkopen, Summen, Hall, Rauschen, Wiederholungen |
| echt         | Marlos Aufnahmen aus `Testdiktate/` |

## Verlauf

| Datum | Version (Commit) | Testmenge | Tonhöhe | Rhythmus | Takte | Diktate | Laufzeit | Bemerkung |
|-------|------------------|-----------|---------|----------|-------|---------|----------|-----------|
| –     | –                | –         | –       | –        | –     | –       | –        | noch keine Messung |
