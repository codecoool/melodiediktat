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
| Tonfolge | Anteil der Diktate, deren Tonhöhenfolge komplett stimmt (unabhängig vom Rhythmus) |
| Laufzeit | Analysezeit pro Minute Audio (Container, Node; S21 separat notieren) |

## Testmengen

| Name | Inhalt |
|------|--------|
| synth-leicht | Dur, nur Viertel/Halbe/Ganze, gleichmäßiges Tempo, ohne Störungen |
| synth-mittel | + Achtel, Punktierungen, Pausen, Tempo-Schwankung, Kadenz davor, etwas Sprache |
| synth-schwer | + Moll, fremde Vorzeichen, Triolen, Synkopen, Summen, Hall, Rauschen, Wiederholungen |
| echt         | Marlos Aufnahmen aus `Testdiktate/` |

## Verlauf

Datensätze seit 28.11.2026 23:45 mit realistischer Artikulation (lange Töne gehalten, Pausen 2–6 s).
Frühere Zeilen sind mit älteren Daten entstanden und nur eingeschränkt vergleichbar.

| Datum | Version | Testmenge | Tonhöhe | Rhythmus | Takte | Diktate | Tonfolge | Laufzeit/min | Bemerkung |
|-------|---------|-----------|---------|----------|-------|---------|----------|--------------|-----------|
| 29.11. | 0b5c5b2 | synth-leicht | 99,2 % | 99,2 % | 97,9 % | 91,7 % | 91,7 % | 0,49 s | Tonwiederholungen, Taktanfänge, Tempo-Vorwissen, kurze Takte zusammenführen |
| 29.11. | 0b5c5b2 | synth-mittel | 100 % | 92,1 % | 86,8 % | 62,5 % | 81,3 % | 1,04 s | |
| 29.11. | 0b5c5b2 | synth-schwer | 93,0 % | 70,2 % | 63,0 % | 25,0 % | 50,0 % | 1,57 s | |
| 29.11. | 0b5c5b2 | **synth-holdout** | 96,0 % | 83,9 % | 77,9 % | 62,5 % | 75,0 % | 0,98 s | nicht zum Optimieren benutzt |
| 29.11. | 0b5c5b2 | einzeln (5× nur 1 Durchgang) | 100 % | 98,4 % | 95,0 % | 80,0 % | 100 % | 1,17 s | ohne Ausschnitte, Takte nur über das Tempo |
| 28.11. | bcbd3e7 | synth-leicht | 99,2 % | 93,1 % | 89,6 % | 83,3 % | 91,7 % | 0,41 s | erste vollständige Version (App + Kern) |
| 28.11. | bcbd3e7 | synth-mittel | 99,6 % | 81,9 % | 75,0 % | 56,3 % | 87,5 % | 0,74 s | |
| 28.11. | bcbd3e7 | synth-schwer | 94,9 % | 49,3 % | 39,7 % | 25,0 % | 37,5 % | 1,05 s | starker Hall/Rauschen, viele Störungen |
| 28.11. | bcbd3e7 | **synth-holdout** | 96,4 % | 69,2 % | 64,7 % | 50,0 % | 81,3 % | 0,70 s | nicht zum Optimieren benutzt |

### Entwicklungsschritte (synth-leicht/-mittel/-schwer, Kennzahl „Tonfolge“)

| Schritt | leicht | mittel | schwer |
|---------|--------|--------|--------|
| Konsens + Struktur, erste Version | 58 % | 19 % | 6 % |
| + Pausenregel, Tonlagen-Filter, Ränder kürzen, Zusammenfügen | 100 % | 50 % | 19 % |
| + Rettung systematisch verpasster Töne, Verlängern der Referenz | 100 % | 56 % | 44 % |
| + Zuordnung nach Spielreihenfolge, Taktgrenzen über Zeit | 100 % | 63 % | 38 % |
| neue Datensätze (realistischere Artikulation), Loslass-Erkennung, Geistertöne | 92 % | 88 % | 38 % |

### Messung Basic Pitch (Vergleich, 28.11.)

Siehe `RECHERCHE.md`: alle Töne gefunden, aber 5 Geistertöne und 1,1 s Rechenzeit pro Sekunde Audio.
