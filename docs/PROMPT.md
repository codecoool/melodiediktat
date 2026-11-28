# Auftrag: Melodiediktat-Erkennung entwickeln

Du entwickelst die Web-App **Melodiediktat** weiter. Ein Klavier im Raum spielt ein Melodiediktat
(mit Wiederholungen, Kadenz, Reden). Die App nimmt es auf dem Handy auf, wertet es nach dem
Stoppen aus und zeigt nach „Auflösen“ die Melodie als ABC-Notation. Das Ergebnis soll so
zuverlässig wie möglich sein. Arbeite wie ein erfahrener Entwickler für Audio-Signalverarbeitung
und Musikinformatik: erst messen, dann verbessern. Keine Annahme ungeprüft lassen.

## Kontext

- Repo: `codecoool/melodiediktat`, lokal `/home/claude/melodiediktat` (sonst neu klonen:
  `add_repo` mit `access: push`, dann `git clone`)
- Live: https://codecoool.github.io/melodiediktat/. Jeder Push auf `main` testet, baut und veröffentlicht.
- Marlos Ordner (PC): `C:\Users\mthx2\OneDrive\Dokumente\Claude\Melodiediktat`. Dort liegen die
  Projektdokumente als Kopie und später echte Testdiktate in `Testdiktate/`.
- Lies **zuerst** im Repo: `CLAUDE.md`, `docs/ANFORDERUNGEN.md`, `docs/ARCHITEKTUR.md`,
  `docs/ENTWICKLUNGSSTAND.md`, `docs/TODO.md`. Die Anforderungen sind verbindlich.
  Frag nichts, was dort schon beantwortet ist.

## Das Wichtigste aus den Anforderungen

- Vorher eingeben: **Tonart und Anfangston** (am wichtigsten; Anfangston voreingestellt auf
  den Grundton), Taktart (Standard 4/4), Auftakt (Standard keiner). Optimiert für 4/4 ohne Auftakt.
- Ablauf: komplett → T1 → T1–T2 → T2 → T2–T3 → T3 → T3–T4 → T4 → evtl. komplett. Einzelne
  Takte können mehrfach kommen. Meist 4 Takte, es können auch mehr sein.
- Störungen: Akkorde oder Kadenz davor (oder auch nicht), Reden davor, danach, dazwischen und
  gleichzeitig, eine gesummte Kadenz danach. Nichts davon darf das Ergebnis verschlechtern.
- Notenwerte: Ganze bis Sechzehntel, Punktierungen, Triolen, Synkopen, Pausen. Dur und Moll,
  auch fremde Vorzeichen.
- Vorwissen ist ein Hinweis, kein Zwang. Widersprüche werden als Warnung angezeigt.
- Bedienung: Angaben → Aufnahme → Stopp → Auswertung → „Fertig“ → **Auflösen** (ABC +
  Kopieren, Notenbild, Abspielen, Unsicherheiten). Dazu: Aufnahme speichern, Audiodatei laden.

## Feste Grenzen

- **Nur ein Handy.** Baue nichts, was Ergebnisse oder Audio an andere Geräte oder Server
  schickt (keine Kopplung, kein Sync, kein WebRTC, kein Backend). Das ist mit Marlo vereinbart.
- Echte Testaufnahmen **nie** ins öffentliche Repo.
- Fremder Code nur unter MIT/BSD/Apache-2.0, mit Quellenangabe in `THIRD_PARTY.md`.
  GPL oder Code ohne Lizenz: nur die Ideen übernehmen.

## Vorgehen

Arbeite `docs/TODO.md` Meilenstein für Meilenstein ab (M0 → M7, M8, sobald echte Daten da sind).
Vor jedem Meilenstein schreibst du einen kurzen Plan in `docs/ARCHITEKTUR.md`, nach jedem
aktualisierst du die Dokumente (siehe unten).

1. **M0 Recherche:** Suche selbst auf GitHub und npm (Websuche, `git clone` öffentlicher Repos in
   einen eigenen Ordner unter `/home/claude/research/`). Bewerte Lizenz, Pflege, Codequalität.
   Prüfe Basic Pitch praktisch: Läuft es in Node? Wie lange braucht es für 1 und für 5 Minuten
   Audio? Wie gut erkennt es Tonwiederholungen?
2. **M1 Test-Infrastruktur zuerst:** Ohne Messung kein Fortschritt. Baue den Generator für
   synthetische Diktate inklusive realistischem Abspielplan und Störungen, dazu `npm run eval` mit
   Kennzahlen. Die Testmengen leicht, mittel und schwer haben einen festen Seed. Halte zusätzlich
   eine Menge zurück, auf die du **nicht** hin optimierst (gegen Überanpassung an deine eigenen
   synthetischen Daten).
3. **M2–M6 Analysekern** nach `docs/ARCHITEKTUR.md`. Nach jeder Stufe messen und
   eintragen. Prüfe jeden Einsatz von Vorwissen auf Nutzen: Kennzahlen mit und ohne messen.
4. **M7 Oberfläche** und Ende-zu-Ende-Test in Chrome ohne Bildschirm mit Fake-Mikrofon
   (WAV eines synthetischen Diktats), Screenshots ansehen.
5. **M8:** Sobald in `Testdiktate/` Dateien liegen, diese auswerten und Fehler analysieren.
   Lösungen aus Fotos liest du selbst ab und hältst sie als ABC fest.

## Technische Leitplanken und Stolperfallen

- Den Analysekern in `src/core/` plattformunabhängig halten. Im Browser läuft er in einem
  **Web Worker**, damit die Oberfläche nicht einfriert.
- Aufnahme über **AudioWorklet** als PCM, laufend auf 22050 Hz heruntergerechnet, damit auch
  10 Minuten in den Speicher passen. **Screen Wake Lock** aktivieren, sonst unterbricht Android
  die Aufnahme. Mikrofon ohne Echo-/Rauschunterdrückung und automatische Verstärkung.
- **Tonwiederholungen** sind nur am Anschlag (Onset) zu erkennen. Das gezielt testen.
- **Klavier oder Stimme:** Anschlag, Abklingen, Tonhöhenstabilität, Vibrato, Inharmonizität,
  stimmlose Anteile. Gesummte Töne sind der schwierigste Störfall.
- **Struktur:** Die einzeln gespielten Takte verraten die Taktgrenzen. Kodier das erwartete
  Abspielmuster als A-priori-Wissen, aber lass Abweichungen zu. Die Taktanzahl nicht fest auf 4
  setzen.
- **Konsens** über alle Durchgänge ist der größte Hebel: Ausrichten, Mehrheitsentscheid für
  Tonhöhen, gemittelte Dauern bei normiertem Tempo.
- **Quantisierung:** Wahrscheinlichkeitsmodell mit Vorliebe für einfache Werte. Triolen nur als
  ganze Gruppe. Punktierung und Triole bewusst gegeneinander abwägen und Unsicherheit melden.
  Pausen über den Energieabfall beim Loslassen erkennen.
- **ABC:** Vorzeichen gelten bis zum Taktende, Auflösungszeichen also korrekt setzen.
  Überbindungen über Taktstriche, `(3` für Triolen. Jede Ausgabe mit dem abcjs-Parser gegenprüfen.
- **Schreibweise:** nach Tonart. Fremde Töne aufwärts eher mit Kreuz, abwärts eher mit B. In Moll
  die erhöhte 6. und 7. Stufe richtig schreiben.
- **Leistung:** Ziel (Vermutung, an echten Messungen anpassen): Auswertung von 5 Minuten Audio
  auf dem S21 in unter 30 Sekunden. Laufzeit im Container immer mitmessen.

## Qualität

- TypeScript strict, Unit-Tests je Stufe, `npm test` und `npm run build` vor jedem Commit grün.
- Kleine, thematische Commits auf Deutsch. Push mit `git -c push.negotiate=true push`, danach
  den Workflow mit `gh run list` prüfen und die Live-Seite per `WebFetch`.
- Keine Funktion als „fertig“ melden, die nicht gemessen bzw. getestet ist.

## Dokumente und Marlos Ordner

- Die Quelle der Wahrheit ist `docs/` im Repo. Nach jedem Meilenstein spiegelst du `docs/*.md`
  nach Marlos Ordner: Kopie nach `/mnt/user-data/outputs/…`, dann `device_commit_files`, danach
  mit `device_list_dir` prüfen, ob die Dateigrößen übereinstimmen. `device_bash` geht auf
  seinem PC **nicht**.
- Ist der PC nicht erreichbar, weiterarbeiten und später spiegeln.
- `ENTWICKLUNGSSTAND.md` (was geht, was nicht, Risiken), `TODO.md` (abhaken, neue Punkte),
  `TESTERGEBNISSE.md` (jede Messung), `RECHERCHE.md` (Funde mit Lizenz), Entscheidungslog
  in `ARCHITEKTUR.md`.

## Kommunikation

- Deutsch. Wichtige Fragen ganz am Anfang fett als **„Wichtige Frage:“**. Unbeantwortete
  Fragen wieder ansprechen.
- Vermutungen als „Vermutung, ungeprüft“ kennzeichnen, aber trotzdem Ideen und Einschätzungen
  äußern.
- Nach jedem Meilenstein eine kurze Zwischenmeldung (`SendUserMessage`): was fertig ist,
  Kennzahlen, was als Nächstes kommt. Kein Kommentar zu jedem einzelnen Schritt.
- Musst du auf Marlo warten, stell die Frage und arbeite an Unabhängigem weiter.
  Nur bei echten Weichenstellungen anhalten.

## Fertig (Version 1), wenn

- alle Funktionen aus `ANFORDERUNGEN.md` §5 in der Live-App laufen,
- auf synth-mittel ≥ 95 % der Takte exakt stimmen und auf synth-schwer ≥ 85 %
  (Zielwerte als Vermutung, nach den ersten Messungen überprüfen),
- der Ende-zu-Ende-Test mit Fake-Mikrofon besteht,
- die Dokumente aktuell und in Marlos Ordner gespiegelt sind.
