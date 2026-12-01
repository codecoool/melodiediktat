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
| synth-profil | wie Marlos Probediktate: 4/4, 4 Takte, ohne Pausen/Überbindungen, Dur/harm. Moll, Reihenfolge T1–4, 1, 1, 1–2, 2, 2–3, 3, 3–4, 4, 4, T1–4, meist kleiner Lautsprecher (Resonanz um 1 kHz), Pegel ±11 dB, Ansagen, Stift/Stuhl-Geräusche auch während der Durchgänge (seit 1.12.) |
| echt         | Marlos 8 Probediktate aus `Testdiktate/` (Lösungen aus dem PDF abgeschrieben, nicht im Repo) |

Seit 1.12. übergibt `npm run eval` die Angaben wie die App: Anfangston **mit Oktave**, Taktanzahl,
und „Überbindungen/Pausen“ nur, wenn die Lösung welche enthält (so würde man es einstellen).

## Verlauf

Datensätze seit 28.11.2026 23:45 mit realistischer Artikulation (lange Töne gehalten, Pausen 2–6 s).
Frühere Zeilen sind mit älteren Daten entstanden und nur eingeschränkt vergleichbar.

| Datum | Version | Testmenge | Tonhöhe | Rhythmus | Takte | Diktate | Tonfolge | Laufzeit/min | Bemerkung |
|-------|---------|-----------|---------|----------|-------|---------|----------|--------------|-----------|
| 01.12. | 83dc31d | **echt** | 100 % | 100 % | 100 % | 100 % (8/8) | 100 % | 0,63 s | Entwicklungsdaten! Untertonprüfung, Doppel-Onsets, 4 Takte ohne Überbindungen, Anfangston fest |
| 01.12. | 83dc31d | synth-profil | 93,0 % | 88,5 % | 84,4 % | 75,0 % | 75,0 % | 1,46 s | neue Menge (Lautsprecher-Färbung) |
| 01.12. | 83dc31d | synth-leicht | 98,5 % | 97,7 % | 95,8 % | 91,7 % | 91,7 % | 0,56 s | |
| 01.12. | 83dc31d | synth-mittel | 100 % | 94,7 % | 89,7 % | 62,5 % | 87,5 % | 1,46 s | |
| 01.12. | 83dc31d | synth-schwer | 94,5 % | 79,4 % | 69,9 % | 18,8 % | 43,8 % | 2,49 s | Takte besser, 1 Diktat weniger exakt (Wiederholung bei Sprache im Durchgang) |
| 01.12. | 83dc31d | **synth-holdout** | 96,4 % | 87,5 % | 82,4 % | 68,8 % | 81,3 % | 1,36 s | nicht zum Optimieren benutzt |
| 01.12. | 27067e2 | **echt** | 81,9 % | 55,8 % | 28,1 % | 12,5 % (1/8) | 12,5 % | 0,53 s | Ausgangslage (Version, mit der Marlo getestet hat) |
| 01.12. | 27067e2 | synth-profil | 84,8 % | 70,1 % | 56,3 % | 37,5 % | 37,5 % | 1,05 s | Ausgangslage auf der neuen Menge |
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

### Entwicklungsschritte echte Diktate (1.12., Kennzahl „Diktate komplett richtig“)

| Schritt | echt | synth-leicht | synth-mittel |
|---------|------|--------------|--------------|
| Ausgangslage 27067e2 | 1/8 | 11/12 | 10/16 |
| Untertonprüfung (Rauschen/Umgebung, Oktave nur mit 3. Teilton), Doppel-Onsets mit Oberton | 4/8 | 11/12 | 9/16 |
| + schwacher zweiter Onset < 80 ms ist kein eigener Ton | 6/8 | 11/12 | 9/16 |
| + genau 4 Takte ohne Überbindungen, Anfangston fest | 7/8 | 11/12 | 9/16 |
| + Geistertöne auch bei schwachen Kandidaten (keine Rettung) | 8/8 | 11/12 | 9/16 |
| + Tonwiederholungen im Konsens, Abstände nur aus sauberen Paaren | 8/8 | 11/12 | 10/16 |
| + Untertonprüfung mit gewichteten Belegen (auch bei fehlendem Grundton) | 8/8 | 11/12 | 10/16 |

Zwischendurch probiert und verworfen: alle Onsets unter 80 ms zusammenfassen (Sprache wurde dann
öfter als Klavier eingestuft), Untertonprüfung mit festen relativen Schwellen (Oktavfehler nach
unten bei Klavier-Samples mit leiser Unteroktave), Untertonprüfung auch auf dem Gesamtspektrum
(weiterklingende Töne täuschen einen tieferen Grundton vor: g' + d'' → g).

### Messung Basic Pitch (Vergleich, 28.11.)

Siehe `RECHERCHE.md`: alle Töne gefunden, aber 5 Geistertöne und 1,1 s Rechenzeit pro Sekunde Audio.
