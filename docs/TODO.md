# TODO

Reihenfolge = Priorität. Abhaken mit `[x]` und Datum. Neue Erkenntnisse kommen sofort hier rein.
Jeder Meilenstein endet mit grünen Tests, Push und aktualisiertem `ENTWICKLUNGSSTAND.md`.

## M0 – Recherche
- [x] GitHub und npm nach Bausteinen durchsuchen: Klavier-Transkription, Onset-Erkennung,
      Rhythmus-Quantisierung, Pitch Spelling, ABC-Erzeugung, Melodiediktat-Projekte
- [x] Basic Pitch prüfen: Lizenz, Modellgröße, Node-Lauffähigkeit, Laufzeit pro Minute Audio
- [x] Freie Klavier-SoundFont und Werkzeuge für synthetische Testdaten finden
      (FluidSynth, espeak-ng, …)
- [x] Ergebnisse in `RECHERCHE.md`, Entscheidungen in `ARCHITEKTUR.md` → Entscheidungslog

## M1 – Test-Infrastruktur (vor dem eigentlichen Algorithmus)
- [x] Datenmodell: `Melody` (Töne und Dauern in Schlägen), `Dictation` (Tonart, Takt, Auftakt, Melodie)
- [x] Zufallsgenerator für Diktate nach `ANFORDERUNGEN.md` §4
- [x] Abspielplan-Generator (komplett, T1, T1–T2, …, Wiederholungen, optionaler Schlussdurchgang)
- [x] Klangerzeugung: Klavier, Kadenz davor, Sprache, Summen, Hall, Rauschen, Tempo-Schwankung
- [x] ABC-Vergleich (normalisiert) und Kennzahlen
- [x] `npm run eval` mit Bericht → `TESTERGEBNISSE.md`
- [x] Feste Testmenge (mit festem Seed) erzeugen: leicht / mittel / schwer

## M2 – Notenereignisse
- [x] Basic Pitch einbinden (oder Rückfallebene), Ausgabe als `NoteEvent[]`
- [ ] Tonwiederholungen sicher erkennen
- [x] Messen: Onset-F1 und Tonhöhen-Genauigkeit auf der Testmenge

## M3 – Filter, Stimmung, Durchgänge
- [x] Akkorde aussortieren
- [x] Stimme (Reden/Summen) von Klavier trennen
- [x] Stimmung schätzen, Anfangston-Abgleich und Warnungen
- [x] Aufteilung in Durchgänge

## M4 – Struktur und Konsens
- [x] Durchgänge den Taktbereichen zuordnen (inkl. Wiederholungen, mehr als 4 Takte)
- [x] Taktgrenzen und Taktanzahl ableiten
- [x] Konsens-Tonfolge mit Mehrheitsentscheid

## M5 – Rhythmus
- [x] Tempo je Durchgang
- [x] Quantisierung: binär und Triolen, Punktierungen, Synkopen und Überbindungen, Pausen
- [x] Unsicherheiten je Takt

## M6 – Schreibweise und ABC
- [x] Tonartabhängige Schreibweise (Dur/Moll, fremde Vorzeichen)
- [x] ABC-Generator inklusive Auflösungszeichen innerhalb eines Takts
- [x] Gegenprobe mit abcjs-Parser

## M7 – App-Oberfläche
- [x] Einstellungen (Tonart, Anfangston, Taktart, Auftakt) mit Voreinstellungen
- [x] Aufnahme über AudioWorklet, Wake Lock, Pegel, Zeit, Stopp
- [x] Auswertung im Web Worker mit Fortschritt
- [x] „Fertig“-Bildschirm → Auflösen (ABC + Kopieren, Notenbild, Abspielen, Hinweise)
- [x] Aufnahme speichern (WAV), Audiodatei laden
- [x] Prüfung in Chrome ohne Bildschirm mit Fake-Mikrofon (Ende-zu-Ende)

## M8 – Echte Daten
- [ ] Marlos 8 Testdiktate aus `Testdiktate/` auswerten – **Auftrag: `docs/PROMPT-ECHTE-DIKTATE.md`**
- [ ] Neues Vorwissen umsetzen (Marlo, 1.12.): genau 4 Takte, 4/4, keine Überbindungen,
      Pausen sehr selten, Anfangston ist immer richtig (nicht durch die Messung ersetzen)
- [ ] Rätsel „Töne um +11 Halbtöne nach oben versetzt“ klären (v. a. Anfang/Ende, Test 8 Takt 2)
- [ ] Zusätzliche Töne durch Geräusche (Stiftklicken) über Wiederholungen + Taktsumme erkennen
- [ ] Fehler analysieren, verbessern, erneut messen
- [ ] Test auf dem S21 (Marlo)

## Später / Ideen
- [ ] Vergleichsmodus: eigene Lösung eingeben, App markiert Fehler
- [ ] Taktanzahl optional als Hinweis eingeben

## Nächste Verbesserungen (Stand 29.11.)
- [x] Klassifikator mit den aktuellen Merkmalen neu trainieren (29.11.)
- [ ] Schwere Bedingungen: verpasste hohe Töne bei Hall, Sprache mitten im Durchgang (Tonwiederholungen/Geistertöne verbessert 29.11.)
- [ ] Überbindung über den Taktstrich: Ausschnitte beginnen mit neu angeschlagenem Ton → Taktgrenze verrutscht
- [ ] Stimmung des Klaviers (Cent-Abweichung) global schätzen und bei der Tonhöhe berücksichtigen
- [ ] Anfangston aktiv nutzen: bei knapper Entscheidung zwischen zwei Tonhöhen
- [x] Nur ein Durchgang ohne Ausschnitte: Tempo-Vorwissen gegen Verdopplung (29.11., 95 % der Takte)
- [ ] Unsicherheiten genauer (Triole vs. Punktierung) und im Notenbild markieren
- [ ] Echte Testdiktate auswerten (M8)

## Wünsche von Marlo (29.11., noch umzusetzen)
- [ ] **Anfangston mit Oktave auswählbar**: alle Töne inkl. Vorzeichen (cis/des …) in allen sinnvollen
      Oktaven. Jede Option eindeutig beschriften, also deutsch und wissenschaftlich, z. B.
      „e'' = e² (E5)“ und „E (E2)“, damit keine Verwechslung möglich ist.
      Die Oktave dann in der Analyse nutzen (Oktavprüfung, Warnung bei Abweichung).
      Der Anfangston bleibt Pflicht (keine Option „nicht angegeben“, so von Marlo entschieden).
      Da immer Violinschlüssel: Auswahl auf den Violinschlüssel-Bereich beschränken (etwa g bis c''').
      Achtung: „E2“ in Marlos Material bedeutet e² = e'' (E5).
- [ ] **Violinschlüssel als Vorwissen nutzen**: Töne weit unter g (G3) sind fast sicher keine Melodie
      (Sprechstimme, Kadenz-Bass). Den Tonlagen-Filter und die Oktavwahl darauf abstimmen.
