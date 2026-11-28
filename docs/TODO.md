# TODO

Reihenfolge = Priorität. Abhaken mit `[x]` und Datum. Neue Erkenntnisse kommen sofort hier rein.
Jeder Meilenstein endet mit grünen Tests, Push und aktualisiertem `ENTWICKLUNGSSTAND.md`.

## M0 – Recherche
- [ ] GitHub und npm nach Bausteinen durchsuchen: Klavier-Transkription, Onset-Erkennung,
      Rhythmus-Quantisierung, Pitch Spelling, ABC-Erzeugung, Melodiediktat-Projekte
- [ ] Basic Pitch prüfen: Lizenz, Modellgröße, Node-Lauffähigkeit, Laufzeit pro Minute Audio
- [ ] Freie Klavier-SoundFont und Werkzeuge für synthetische Testdaten finden
      (FluidSynth, espeak-ng, …)
- [ ] Ergebnisse in `RECHERCHE.md`, Entscheidungen in `ARCHITEKTUR.md` → Entscheidungslog

## M1 – Test-Infrastruktur (vor dem eigentlichen Algorithmus)
- [ ] Datenmodell: `Melody` (Töne und Dauern in Schlägen), `Dictation` (Tonart, Takt, Auftakt, Melodie)
- [ ] Zufallsgenerator für Diktate nach `ANFORDERUNGEN.md` §4
- [ ] Abspielplan-Generator (komplett, T1, T1–T2, …, Wiederholungen, optionaler Schlussdurchgang)
- [ ] Klangerzeugung: Klavier, Kadenz davor, Sprache, Summen, Hall, Rauschen, Tempo-Schwankung
- [ ] ABC-Vergleich (normalisiert) und Kennzahlen
- [ ] `npm run eval` mit Bericht → `TESTERGEBNISSE.md`
- [ ] Feste Testmenge (mit festem Seed) erzeugen: leicht / mittel / schwer

## M2 – Notenereignisse
- [ ] Basic Pitch einbinden (oder Rückfallebene), Ausgabe als `NoteEvent[]`
- [ ] Tonwiederholungen sicher erkennen
- [ ] Messen: Onset-F1 und Tonhöhen-Genauigkeit auf der Testmenge

## M3 – Filter, Stimmung, Durchgänge
- [ ] Akkorde aussortieren
- [ ] Stimme (Reden/Summen) von Klavier trennen
- [ ] Stimmung schätzen, Anfangston-Abgleich und Warnungen
- [ ] Aufteilung in Durchgänge

## M4 – Struktur und Konsens
- [ ] Durchgänge den Taktbereichen zuordnen (inkl. Wiederholungen, mehr als 4 Takte)
- [ ] Taktgrenzen und Taktanzahl ableiten
- [ ] Konsens-Tonfolge mit Mehrheitsentscheid

## M5 – Rhythmus
- [ ] Tempo je Durchgang
- [ ] Quantisierung: binär und Triolen, Punktierungen, Synkopen und Überbindungen, Pausen
- [ ] Unsicherheiten je Takt

## M6 – Schreibweise und ABC
- [ ] Tonartabhängige Schreibweise (Dur/Moll, fremde Vorzeichen)
- [ ] ABC-Generator inklusive Auflösungszeichen innerhalb eines Takts
- [ ] Gegenprobe mit abcjs-Parser

## M7 – App-Oberfläche
- [ ] Einstellungen (Tonart, Anfangston, Taktart, Auftakt) mit Voreinstellungen
- [ ] Aufnahme über AudioWorklet, Wake Lock, Pegel, Zeit, Stopp
- [ ] Auswertung im Web Worker mit Fortschritt
- [ ] „Fertig“-Bildschirm → Auflösen (ABC + Kopieren, Notenbild, Abspielen, Hinweise)
- [ ] Aufnahme speichern (WAV), Audiodatei laden
- [ ] Prüfung in Chrome ohne Bildschirm mit Fake-Mikrofon (Ende-zu-Ende)

## M8 – Echte Daten
- [ ] Marlos Testdiktate aus `Testdiktate/` auswerten
- [ ] Fehler analysieren, verbessern, erneut messen
- [ ] Test auf dem S21 (Marlo)

## Später / Ideen
- [ ] Vergleichsmodus: eigene Lösung eingeben, App markiert Fehler
- [ ] Taktanzahl optional als Hinweis eingeben
