# Testergebnisse

Wird nach jeder relevanten Änderung am Analysekern mit `npm run eval` ergänzt (neueste oben).
So sieht man, ob eine Änderung wirklich etwas verbessert hat.

Am 4.12. konnten die künstlichen Mengen nicht neu erzeugt werden (fluidsynth, espeak-ng und zwei
SoundFonts fehlten in der Umgebung, keine Installation möglich). Da der Kern unverändert ist, gelten
deren Zahlen vom 1.12. weiter; gemessen wurde an den echten Diktaten.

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
| echt-aac128  | dieselben 8 als M4A (AAC 128 kbit/s, 48 kHz Stereo) und zurück (`tools/eval/make_codec.py`, seit 4.12.) |
| echt-aac64   | dieselben 8 als M4A (AAC 64 kbit/s, 44,1 kHz Mono), schwache Qualität (seit 4.12.) |

Seit 1.12. übergibt `npm run eval` die Angaben wie die App: Anfangston **mit Oktave**, Taktanzahl,
und „Überbindungen/Pausen“ nur, wenn die Lösung welche enthält (so würde man es einstellen).

## Verlauf

Datensätze seit 28.11.2026 23:45 mit realistischer Artikulation (lange Töne gehalten, Pausen 2–6 s).
Frühere Zeilen sind mit älteren Daten entstanden und nur eingeschränkt vergleichbar.

| Datum | Version | Testmenge | Tonhöhe | Rhythmus | Takte | Diktate | Tonfolge | Laufzeit/min | Bemerkung |
|-------|---------|-----------|---------|----------|-------|---------|----------|--------------|-----------|
| 04.12. | 6d16347 | **echt** | 100 % | 100 % | 100 % | 100 % (8/8) | 100 % | 0,67 s | Kern unverändert seit 83dc31d; Lösungen neu aus dem PDF abgelesen |
| 04.12. | 6d16347 | echt, zugeschnitten (a, b, c) | 100 % | 100 % | 100 % | 100 % (je 8/8) | 100 % | 0,65 s | `--trim`, Schnitt wie die App (Anfang aufs Raster), siehe unten |
| 04.12. | 6d16347 | echt, nur 1. Durchgang (d) | 94,0 % | 74,9 % | 56,3 % | 12,5 % (1/8) | 25,0 % | 0,67 s | ein Durchgang reicht nicht |
| 04.12. | 6d16347 | echt-aac128 | 100 % | 100 % | 100 % | 100 % (8/8) | 100 % | 0,68 s | M4A 128 kbit/s; zugeschnitten a/b/c ebenfalls je 8/8 |
| 04.12. | 6d16347 | echt-aac64 | 100 % | 97,5 % | 93,8 % | 75,0 % (6/8) | 87,5 % | 0,70 s | echt-3 und echt-7 je 1 Takt falsch |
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

### Zuschneiden (4.12., `npm run eval -- echt --trim`)

Fälle: **a** sauber 0,5 s vor dem ersten Melodieton bis 0,5 s nach dem Verklingen des letzten,
**b** absichtlich mitten in Tönen (Anfang mitten im ersten Ton, Ende 0,4 s nach dem letzten Anschlag),
**c** genau am ersten Anschlag, **d** nur der erste komplette Durchgang. Zeiten aus der Erkennung der
ganzen Datei (die Lösungen der echten Diktate haben keine Zeiten). Kennzahl: Diktate komplett richtig.

| Schnitt-Vorbehandlung (App-Schicht) | a sauber | b mitten | c Anschlag | d 1 Durchgang |
|-------------------------------------|----------|----------|------------|---------------|
| harter Schnitt | 7/8 | 7/8 | 8/8 | 1/8 |
| harter Schnitt + 20 ms Ein-/Ausblenden | 7/8 | 7/8 | 8/8 | 1/8 |
| harter Schnitt + 0,5 s Stille vorn/hinten | 7/8 | 6/8 | 7/8 | 1/8 |
| **Anfang aufs Analyse-Raster (256 Samples), so schneidet die App** | **8/8** | **8/8** | **8/8** | 1/8 |
| dasselbe mit M4A 128 kbit/s (echt-aac128) | 8/8 | 8/8 | 8/8 | 1/8 |

Ursache der Fehler ohne Raster (immer Test 3): Der Kern reagiert auf die Lage des Frame-Rasters.
Die **ganze** Aufnahme um k Samples verschoben (k = 32, 64, …, 224, also 1,5–10 ms): Test 3 ist nur bei
k = 0 und 192 exakt, sonst 3/4 Takte (d'' in Takt 1 doppelt). Alle anderen Tests sind bei jeder
Verschiebung exakt. Mit dem Raster sieht die Analyse im Ausschnitt dieselben Frames wie in der ganzen
Datei. Ein-/Ausblenden und Stille helfen nicht (Stille verschiebt das Raster sogar).

### M4A in Chrome (4.12., Chrome for Testing 158 ohne Bildschirm, Logik wie `decodeFile`)

30 s aus echt-1, mit ffmpeg kodiert, in Chrome dekodiert und mit dem Original verglichen
(Versatz per Kreuzkorrelation, 22050 Hz).

| Datei | Chrome | Länge | Versatz | Korrelation |
|-------|--------|-------|---------|-------------|
| AAC-LC .m4a, 44,1 kHz Mono, 64 kbit/s | ok | 30,000 s | 0 ms | 0,9996 |
| AAC-LC .m4a, 44,1 kHz Stereo, 128 kbit/s | ok | 30,000 s | 0 ms | 0,9999 |
| AAC-LC .m4a, 48 kHz Stereo, 256 kbit/s | ok | 30,000 s | 0 ms | 1,0000 |
| AAC-LC .m4a, 48 kHz Mono, 128 kbit/s | ok | 30,000 s | 0 ms | 1,0000 |
| AAC-LC .mp4 (nur Ton), 48 kHz Stereo, 128 kbit/s | ok | 30,000 s | 0 ms | 0,9999 |
| AAC .aac (ADTS, ohne Container) | ok | 30,023 s | 23 ms | 1,0000 |
| Apple Lossless (ALAC) .m4a | **nicht lesbar** → Meldung | – | – | – |
| MP3 128 kbit/s (Vergleich) | ok | 30,000 s | 0 ms | 1,0000 |

Chrome wertet die Vorlauf-Angabe (Edit List) von M4A aus: kein Versatz. Dass Chrome unter Windows
genauso dekodiert, ist eine Vermutung, ungeprüft (Marlo testet).

### Lange Dateien (4.12., Chrome ohne Bildschirm, lokaler Build, ganze Datei ausgewertet)

| Datei (M4A, 128 kbit/s) | Laden + Dekodieren | Auswertung | Speicher nach dem Laden | Spitze bei der Auswertung |
|-------------------------|--------------------|------------|-------------------------|---------------------------|
| 10,9 min (11 MB) | 2,1 s | 7,5 s | +0,30 GB | +0,46 GB |
| 29,8 min (28 MB) | 5,7 s | 20,7 s | +0,59 GB | +1,02 GB |

Speicher = alle Chrome-Prozesse gegenüber der leeren Seite. Beim Analysieren gibt die App den Puffer
fürs Abspielen frei. Der Ausschnitt verkleinert die Auswertung entsprechend.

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
