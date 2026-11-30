# Auftrag: Echte Testdiktate auswerten und die App verbessern

Marlo hat die App am 30.11./1.12.2026 mit **8 echten Melodiediktaten** getestet. Deine Aufgabe:
Jedes Diktat selbst gründlich analysieren (Aufnahme, Ergebnis der App, Musterlösung), alle
Fehlerursachen finden und die App so umbauen, dass diese Fehler nicht mehr passieren. Echte
Aufnahmen sind jetzt der Maßstab, die synthetischen Daten nur noch die Absicherung gegen
Rückschritte. Arbeite gründlich und messend: erst verstehen, dann ändern, jede Änderung messen.

## Kontext

- Repo `codecoool/melodiediktat`, lokal `/home/claude/melodiediktat`. Lies zuerst `CLAUDE.md`,
  `docs/ANFORDERUNGEN.md`, `docs/ARCHITEKTUR.md`, `docs/ENTWICKLUNGSSTAND.md`, `docs/TODO.md`.
- Live: https://codecoool.github.io/melodiediktat/ (Marlo hat mit Version 27067e2 getestet)
- Marlos Ordner `C:\Users\mthx2\OneDrive\Dokumente\Claude\Melodiediktat\Testdiktate\`:
  - `diktat-Test1.wav` … `diktat-Test8.wav`: Aufnahmen aus der App (WAV, 22050 Hz, je ca. 3–4 min)
  - `ABC-Test1.txt` … `ABC-Test8.txt`: was die App damals als Lösung ausgegeben hat
  - `LÖSUNGEN Melodiedikate.pdf`: Musterlösungen (Notenbild). Tonart, Anfangston und Zuordnung
    zu den Test-Nummern daraus entnehmen.
  - `LIESMICH.md`: Marlos Notizen zu den Tests, zuerst lesen.
- Die Aufnahmen und Lösungen sind privat: **nie ins Repo** (öffentlich). Arbeitskopien nach
  `/home/claude/data/echt/`. Ins Repo kommen nur Code, Kennzahlen und Beschreibungen.

## Neue verbindliche Fakten (Marlo, 1.12.) – gelten ab jetzt als hartes Vorwissen

1. **Immer 4/4-Takt.**
2. **Immer genau 4 Takte.**
3. **Keine Bindebögen bzw. Überbindungen.** Erkennt die App eine Überbindung, ist irgendwo ein Fehler.
4. **Pausen sind sehr untypisch** (bisher in keiner Übung). Möglich, aber nur bei sehr klarer Evidenz.
5. **Der eingegebene Anfangston ist immer korrekt.** Die App darf ihn nicht durch die Messung
   ersetzen. Weicht die Messung ab, ist die Messung falsch, und das ist sogar ein Hinweis auf
   einen systematischen Fehler, z. B. Oktave oder Stimmung.
6. **Immer Violinschlüssel** (Tonumfang etwa g bis c'''). „E2“ in Marlos Material = e² = e'' (E5).
7. **Summenprüfung:** Jeder Takt ergibt genau 4 Viertel. Damit lassen sich z. B. Triole und
   punktierte Achtel+Sechzehntel unterscheiden und zusätzliche Töne erkennen.

Taktart, Auftakt und Taktanzahl bleiben im Code als Parameter (Vorgabe 4/4, kein Auftakt,
4 Takte). Optimiert wird aber konsequent auf Marlos Fall.

## Aufnahmebedingungen (Marlo, 1.12.) – schwankten zwischen den Tests

- **Lautstärke** des Diktats am Handy: mal leiser, mal lauter.
- **Ausrichtung des Handys:** mal zur Tonquelle gedreht, mal nicht. Das kann Höhen dämpfen,
  das Verhältnis der Teiltöne und das Verhältnis von Direktschall zu Hall verschieben.
- **Geräusche im Raum:** mal Stiftklacken, Aufstehen o. Ä., mal nicht.

Welches Diktat unter welchen Bedingungen aufgenommen wurde, ist (noch) nicht bekannt. Steht es
nicht in `LIESMICH.md`, die Bedingungen aus den Aufnahmen schätzen: Pegel, Rauschboden,
Höhenanteil bzw. spektraler Schwerpunkt der Klaviertöne, Nachhall, Anzahl der Geräusch-Ereignisse.
Pro Diktat in einer Tabelle festhalten und prüfen, ob Fehlerarten damit zusammenhängen
(z. B. leise/abgewandt → Oktav- bzw. „+11“-Fehler oder verpasste Töne; Geräusche → Zusatztöne).
Daraus folgt: Die Erkennung muss **pegelunabhängig** sein (Schwellen relativ zum Signal, nicht
absolut), darf sich nicht auf hohe Teiltöne verlassen, die bei abgewandtem Handy fehlen, und muss
Geräusche zuverlässig verwerfen. Dieselben Schwankungen in den Generator für `synth-profil`
einbauen (Pegel ±15 dB, Höhendämpfung bzw. Tiefpass für „abgewandt“, mehr Hall, Klicks und
Poltern zu zufälligen Zeiten, auch mitten in einem Durchgang).

## Marlos Beobachtungen (als Hypothesen prüfen, nicht blind übernehmen)

- **Töne nach oben versetzt**, nie nach unten. Einmal hat er **11 Halbtöne** gezählt, andere
  versetzte Töne im selben Diktat um denselben Betrag. Oft die ersten drei und die letzten drei
  Töne des Diktats, manchmal einzelne Töne mittendrin. Gehäuft in **Test 8, Takt 2**.
- **Zusätzliche Töne**, die nicht gespielt wurden. Er vermutet Geräusche wie Stiftklicken.
- **Anfangston-Warnung** kam oft, und die App hat dann fälschlich den gemessenen Ton genommen.
- Manche Takte ergeben in der Ausgabe nicht 4 Viertel oder enthalten Überbindungen.
- Einige Diktate hat er nicht selbst kontrolliert. Analysiere also alle 8 selbst.

## Vorgehen

1. **Daten holen:** Die Dateien mit `device_stage_files` holen (je Aufruf ≤ 50 Dateien,
   ≤ 500 MB) und nach `/home/claude/data/echt/` kopieren. Das PDF mit dem pdf-reading-Skill
   lesen (Seiten als Bild ansehen) und jede Musterlösung sorgfältig als ABC abschreiben. Dazu
   für jedes Diktat eine `testN.json` im Format der synthetischen Daten anlegen (settings mit
   Tonart, Anfangston, 4/4, Auftakt 0; melody; abc). Zuordnung Test-Nr ↔ Lösung prüfen. Ist sie
   unklar oder ein Notenbild nicht lesbar: als **Wichtige Frage** an Marlo und mit dem Rest
   weitermachen.
2. **Ist-Zustand messen:** `npm run eval -- echt --data /home/claude/data` mit dem aktuellen Stand
   laufen lassen. Mit den `ABC-TestN.txt` von Marlo vergleichen: Kommt dasselbe heraus? (Er hat
   eventuell andere Angaben gemacht, z. B. Anfangston auf Grundton.) Ergebnis als Tabelle.
3. **Fehleranalyse je Diktat** (hören geht nicht, also Spektrogramme und Plots ansehen):
   Kandidaten, Klassifikation, Durchgänge, Struktur, Taktgrenzen, Rhythmus, Schreibweise. Jeden
   Fehler der Stufe zuordnen, an der er entsteht. Werkzeuge: `tools/eval/dbg_cands.ts`,
   `dbg_bound.ts`, `dbg_env.ts`, `features.ts`; bei Bedarf neue Werkzeuge bauen (z. B.
   Spektrogramm mit erkannten Tönen und Lösung übereinandergelegt).
   **Besonders das Rätsel „+11 Halbtöne“ klären.** Mögliche Ursachen, alle mit Daten prüfen:
   - Oktavfehler (2. Teilton gewählt) zusammen mit einer Stimmung knapp einen Halbton zu tief:
     Weicht das Instrument global ab? Cent-Abweichung aller Töne messen.
   - Ein Tonhöhenfehler in einer bestimmten Stufe: Tonwiederholungs-Korrektur über das
     Gesamtspektrum, Rettung schwacher Kandidaten oder Tonwiederholungen (setzt `midi`),
     Geisterton-Logik
   - Abtastrate bzw. Umrechnung bei Aufnahme oder Laden
   - Warum gerade Anfang und Ende? Dort gibt es weniger Wiederholungen im Konsens, und die
     Referenz-Ränder werden gekürzt bzw. verlängert.
   Für jedes Diktat Ton für Ton: gemessene Frequenz, gewählte Tonhöhe, richtige Tonhöhe.
4. **Verbessern**, Reihenfolge nach Wirkung, nur allgemeine Ursachen beheben (keine
   Sonderregeln für einzelne Diktate, 8 Diktate sind wenig):
   - **Vorwissen als harte Nebenbedingungen:** genau 4 Takte (Grenzsuche mit genau 3 inneren
     Grenzen, bestes Paar aus Ausschnitt-Stimmen + Zeit). Rhythmus-Viterbi ohne Überbindungen:
     jeder Takt beginnt mit einem Ton auf der Eins, kein Ton über den Taktstrich, Taktsumme =
     4 Viertel garantiert. Pausen stark bestrafen.
   - **Anfangston als feste Größe:** Die Tonklasse des ersten Tons steht fest. Die Oktave ist die,
     die im Violinschlüssel am nächsten an der Messung liegt. Weicht die Messung systematisch
     ab, die Korrektur auf alle Töne anwenden, wo sinnvoll (z. B. Stimmung/Oktave). Die Warnung
     zum Anfangston entfällt.
   - **Tonhöhenfehler** an der Wurzel beheben (Ergebnis aus Schritt 3).
   - **Zusätzliche Töne/Geräusche:** Konsens über die Wiederholungen eines Takts + Taktsumme +
     Merkmale (Klick: breitbandig, ohne Harmonik, ohne Abklingen).
   - **Triole oder punktiert:** über die Taktsumme und alle Wiederholungen entscheiden.
   - Klassifikator nur nachtrainieren, wenn sinnvoll. Labels über die Ausrichtung an der Lösung
     gewinnen, Kreuzvalidierung (leave-one-out über die 8 Diktate), keine Überanpassung.
   - **Generator realistischer machen:** Was ist an den echten Aufnahmen anders (Klang, Pegel,
     Raum, Geräusche, Tempo, Abstände)? Eine neue synthetische Menge `synth-profil` passend zu
     Marlos Diktaten anlegen (4/4, 4 Takte, keine Überbindungen, kaum Pausen).
   - **Oberfläche:** Anfangston mit Oktave (TODO vom 29.11.: alle Töne im Violinschlüssel-Bereich,
     eindeutig beschriftet, z. B. „e'' = e² (E5)“). Die Oktave in der Analyse nutzen. Taktart und
     Auftakt bleiben einstellbar mit Vorgabe 4/4 und kein Auftakt.
5. **Messen:** nach jeder Änderung `echt` (Hauptziel) und `synth-*` (keine Verschlechterung,
   oder bewusst in Kauf genommen, weil die Profil-Annahmen dort nicht gelten: begründen).
   Holdout nur am Ende. Alles in `docs/TESTERGEBNISSE.md`.
6. **Ende-zu-Ende:** eine echte Aufnahme in Chrome ohne Bildschirm über das Fake-Mikrofon und
   über „Audiodatei laden“, Screenshot des Ergebnisses ansehen.
7. **Dokumentieren und ausliefern:** `docs/ANALYSE-ECHT.md` (je Diktat: geschätzte
   Aufnahmebedingungen, Fehler, Ursache, Stufe, behoben ja/nein, ohne Audio). Dieselbe Analyse in Marlos Ordner als `Testdiktate/ANALYSE.md`.
   `ENTWICKLUNGSSTAND.md`, `TODO.md` und Entscheidungslog aktualisieren, spiegeln, Größen prüfen.
   Pushen und den Deploy prüfen.

## Grenzen (unverändert)

- Nur ein Handy, keine Übertragung an andere Geräte oder Server.
- Echte Aufnahmen und Lösungen nie ins Repo.
- Fremder Code nur unter MIT/BSD/Apache.

## Kommunikation

- Deutsch. Wichtige Fragen ganz am Anfang fett als **„Wichtige Frage:“**. Vermutungen kennzeichnen.
- Eine kurze Zwischenmeldung nach der Analyse (Ist-Zustand + Hauptursachen) und eine nach den
  Verbesserungen. Nicht jeden Schritt kommentieren.
- Alles Wichtige steht in den Dateien (vor allem `ANALYSE.md` in seinem Ordner).

## Fertig, wenn

- alle 8 Diktate analysiert und die Ursachen dokumentiert sind (das „+11“ eingeschlossen),
- das Vorwissen (4 Takte, 4/4, keine Überbindungen, Anfangston fest, Pausen selten) umgesetzt ist,
- die echten Diktate deutlich besser erkannt werden. Ziel (Vermutung): mindestens 6 von 8 komplett
  richtig. Ehrlich berichten, was nicht klappt und warum,
- die Erkennung bei leiser/lauter Aufnahme, abgewandtem Handy und Geräuschen gleich gut
  funktioniert (an den echten Diktaten und an `synth-profil` gezeigt),
- die synthetischen Mengen nicht ohne Begründung schlechter geworden sind,
- alles gepusht, veröffentlicht, dokumentiert und in Marlos Ordner gespiegelt ist.
