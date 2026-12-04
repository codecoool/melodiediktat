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
- [x] Marlos 8 Testdiktate ausgewertet (1.12., `docs/ANALYSE-ECHT.md`): 1/8 → 8/8 komplett richtig
- [x] Vorwissen umgesetzt: genau 4 Takte, keine Überbindungen, Pausen selten, Anfangston fest
- [x] Rätsel „+11“ geklärt: 3. Teilton (Duodezime = 11 Stufen) durch Lautsprecher-Färbung um 1 kHz
- [x] Zusatztöne: Doppel-Onsets, Geistertöne, Ansage vor dem Durchgang (über den Anfangston)
- [x] Test auf dem S21 mit 8 Diktaten (Marlo, 30.11./1.12.)
- [ ] **Neue echte Diktate** (nicht zum Entwickeln benutzt) als ehrlicher Test, gern auch mit
      echtem Klavier im Raum
- [ ] Klassifikator mit echten Daten nachtrainieren, sobald es mehr davon gibt

## M9 – Computer, M4A, Datei vorbereiten (4.12., `docs/PROMPT-COMPUTER.md`)
- [x] M4A (AAC) in Chrome nachgewiesen (44,1/48 kHz, Mono/Stereo, 64–256 kbit/s, auch .mp4), `accept` erweitert (4.12.)
- [x] Verständliche Meldung bei nicht lesbaren Dateien (Dateityp, z. B. Apple Lossless; Vorschlag WAV/MP3) (4.12.)
- [x] Zuschneiden als reine App-Logik (`src/audio/trim.ts`), Anfang aufs Analyse-Raster, Unit-Tests (4.12.)
- [x] `npm run eval -- … --trim` (Fälle a–d) und AAC-Testmengen gemessen → `TESTERGEBNISSE.md` (4.12.)
- [x] Bildschirm „Datei vorbereiten“: Wellenform, Abspielen, Griffe, Zeitfelder, Tastatur, Angaben (4.12.)
- [x] Computer-Layout, Drag & Drop, Hover/Fokus, geräteneutrale Texte, Manifest `orientation: any` (4.12.)
- [x] Ende-zu-Ende-Tests `tools/e2e/` (3 Bildschirmgrößen, Fake-Mikrofon), Speicher bei 10/30 min gemessen (4.12.)
- [x] Anfangston-Liste: nur hochgestellte Namen (e¹, fis²), passend zur Tonart, nach Oktaven gruppiert (4.12.)
- [ ] **Marlo testet am Windows-PC** (Chrome) mit einer echten M4A-Datei und auf dem S21
- [ ] Rückmeldung zur Bedienung einarbeiten (z. B. Zoom in der Wellenform, Knopf „Ausschnitt ändern“
      nach dem Auflösen – nur falls gewünscht)

## Später / Ideen
- [ ] Vergleichsmodus: eigene Lösung eingeben, App markiert Fehler
- [ ] Taktanzahl optional als Hinweis eingeben

## Nächste Verbesserungen am Kern (nur nach Absprache mit Marlo)
- [ ] **Raster-Empfindlichkeit:** echt-3 kippt bei Verschiebung der Aufnahme um 1,5–10 ms in 6 von 7
      Fällen (d'' in Takt 1 doppelt, Doppel-Onset). Ziel: Ergebnis unabhängig von der Lage des Frame-Rasters
      (Messung: `dbg`-Skript mit `samples.subarray(k)`, siehe `TESTERGEBNISSE.md` 4.12.)
- [ ] Schwache Kompression (AAC 64 kbit/s: 6/8, Test 3 und 7) robuster machen

## Nächste Verbesserungen (Stand 29.11.)
- [x] Klassifikator mit den aktuellen Merkmalen neu trainieren (29.11.)
- [ ] Schwere Bedingungen: verpasste hohe Töne bei Hall, Sprache mitten im Durchgang (Tonwiederholungen/Geistertöne verbessert 29.11.)
- [ ] Überbindung über den Taktstrich: Ausschnitte beginnen mit neu angeschlagenem Ton → Taktgrenze verrutscht
- [ ] Stimmung des Klaviers (Cent-Abweichung) global schätzen und bei der Tonhöhe berücksichtigen
- [x] Anfangston aktiv nutzen (1.12.: fest, mit Oktave)
- [ ] Notenbild: Achtel/Sechzehntel innerhalb eines Schlags balken (ABC ohne Leerzeichen)
- [ ] Bei bekannter Taktanzahl: Tonfolge über die Taktsummen prüfen (zusätzlicher/fehlender Ton)
- [x] Nur ein Durchgang ohne Ausschnitte: Tempo-Vorwissen gegen Verdopplung (29.11., 95 % der Takte)
- [ ] Unsicherheiten genauer (Triole vs. Punktierung) und im Notenbild markieren
- [ ] Echte Testdiktate auswerten (M8)

## Wünsche von Marlo (29.11.)
- [x] **Anfangston mit Oktave auswählbar** (umgesetzt 1.12.): alle Töne inkl. Vorzeichen (cis/des …) in allen sinnvollen
      Oktaven. Jede Option eindeutig beschriften, also deutsch und wissenschaftlich, z. B.
      „e'' = e² (E5)“ und „E (E2)“, damit keine Verwechslung möglich ist.
      Die Oktave dann in der Analyse nutzen (Oktavprüfung, Warnung bei Abweichung).
      Der Anfangston bleibt Pflicht (keine Option „nicht angegeben“, so von Marlo entschieden).
      Da immer Violinschlüssel: Auswahl auf den Violinschlüssel-Bereich beschränken (etwa g bis c''').
      Achtung: „E2“ in Marlos Material bedeutet e² = e'' (E5).
- [x] **Violinschlüssel als Vorwissen nutzen** (1.12.: Anfangston-Auswahl g bis c''', Untertöne nicht unter c): Töne weit unter g (G3) sind fast sicher keine Melodie
      (Sprechstimme, Kadenz-Bass). Den Tonlagen-Filter und die Oktavwahl darauf abstimmen.
