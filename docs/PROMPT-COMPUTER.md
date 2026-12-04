# Auftrag: Melodiediktat für den Computer, M4A, Anhören und Zuschneiden

Du entwickelst die Web-App **Melodiediktat** weiter. Bisher ist sie fürs Handy gebaut (Galaxy S21, Chrome).
Jetzt soll sie zusätzlich drei Dinge können:
- am Computer (Windows, Chrome) einwandfrei laufen,
- M4A-Dateien sicher laden,
- eine Datei vor der Auswertung anhören und zuschneiden lassen.

Der Analysealgorithmus ist sehr gut und bleibt unverändert. Arbeite wie ein erfahrener Frontend- und
Audio-Entwickler: erst prüfen und messen, dann bauen. Keine Annahme ungeprüft lassen.

## Kontext

- Repo `codecoool/melodiediktat`: mit `add_repo` (`access: push`) anhängen und nach
  `/home/claude/melodiediktat` klonen. Live: https://codecoool.github.io/melodiediktat/.
  Jeder Push auf `main` testet, baut und veröffentlicht.
- Lies **zuerst** `CLAUDE.md`, `docs/ANFORDERUNGEN.md`, `docs/ARCHITEKTUR.md`,
  `docs/ENTWICKLUNGSSTAND.md` und `docs/TODO.md`. Was dort steht, gilt, soweit dieser Auftrag nichts anderes sagt.
- Speichere diesen Auftrag als Erstes als `docs/PROMPT-COMPUTER.md`.
- Stand des Codes (am 4.12. vorab gelesen, prüfe es selbst):
  - `src/main.ts`: Die Bildschirme laufen setup → record → analyze → done → result. Eine Datei lässt sich
    erst wählen, wenn der Anfangston gesetzt ist. Danach startet die Auswertung sofort.
  - `src/audio/recorder.ts` → `decodeFile()`: `decodeAudioData` in einem `AudioContext` mit 22050 Hz,
    danach Mischung zu Mono.
  - `index.html`: `<input type="file" accept="audio/*">`.
  - `src/style.css`: `.app { max-width: 560px }`.
  - `vite.config.ts`: Das Manifest hat `orientation: 'portrait'`.
  - `src/worker.ts` ruft `analyze(samples, sampleRate, settings)` aus `src/core/analyze.ts` auf.

## Was Marlo will (Entscheidungen vom 4.12.)

1. **Computer und Handy:** Die App läuft am PC (Chrome, Windows) genauso gut wie auf dem S21.
   Das Handy darf nicht schlechter werden.
2. **M4A (AAC, MPEG-4 Audio)** lässt sich sicher hochladen. Marlo hat es noch nie probiert, laut Code
   sollte es schon gehen. Also: nachweisen, absichern und nur bei Bedarf nachbessern.
3. **Neuer Ablauf für Dateien:** Nach der Dateiwahl kommt ein neuer Bildschirm „Datei vorbereiten“. Er enthält:
   - die Angaben: Tonart, Anfangston, Taktart, Auftakt, Takte, Überbindungen/Pausen
     (dieselben Felder und dieselbe Speicherung wie bisher),
   - einen Player: Play/Pause, Zeitleiste zum Klicken und Ziehen, Vor- und Zurückspulen,
     Anzeige von aktueller Zeit und Gesamtlänge,
   - **zwei Zeitpunkte, Anfang und Ende** (das Wichtigste), die man auf der Zeitleiste verschiebt,
   - einen Knopf **„Analysieren“**.
4. **Ausgewertet wird nur, was zwischen Anfang und Ende liegt.** Alles davor und danach wird
   abgeschnitten und nie an die Analyse übergeben. Tonart, Anfangston usw. nutzt die Analyse genau wie bisher.
5. Danach bleibt alles unverändert: Auswertung mit Fortschritt → „Fertig, schreib deine Lösung auf“
   → „Auflösen“ (ABC, Notenbild, Abspielen, Hinweise).
6. **Die Mikrofon-Aufnahme bleibt, wie sie ist:** „Stopp und auswerten“ wertet sofort alles aus,
   ohne Zuschneiden.

## Feste Grenzen

- **Den Analysekern `src/core/` nicht ändern.** Das Zuschneiden und eine eventuelle Vorbehandlung der
  Schnittkanten gehören in die App-Schicht (`src/audio/`, `src/main.ts`, `src/worker.ts`). Hältst du
  eine Kernänderung für nötig, frag Marlo vorher und begründe es mit Messwerten.
- Ein Gerät, keine Übertragung: Nichts wird hochgeladen oder verschickt. In `CLAUDE.md`,
  `ANFORDERUNGEN.md` und `README.md` wird „Nur ein Handy“ zu „Nur ein Gerät (Handy oder Computer),
  keine Übertragung zwischen Geräten“. Die README ist veraltet: Bring sie insgesamt auf den aktuellen Stand.
- Echte Aufnahmen nie ins Repo. Fremder Code nur unter MIT, BSD oder Apache-2.0, mit Eintrag in `THIRD_PARTY.md`.

## Umsetzung

### 1. M4A
- Erzeuge Testdateien mit `ffmpeg` aus synthetischen Diktaten: AAC-LC in `.m4a` mit 44,1 und 48 kHz,
  Mono und Stereo, 64, 128 und 256 kbit/s, dazu `.mp4` (nur Audio). Lade sie Ende-zu-Ende in Chrome
  ohne Bildschirm. **Stolperfalle:** Nimm `/usr/bin/google-chrome`, nicht das Chromium von Playwright,
  denn das dekodiert kein AAC.
- Erweitere `accept`, damit M4A in jedem Auswahlfenster erscheint:
  `audio/*,.m4a,.mp4,.aac,audio/mp4,audio/x-m4a,audio/aac`.
- Miss den Einfluss des Codecs: Lass dieselben Diktate als WAV und als AAC durch `npm run eval` laufen
  (128 und 64 kbit/s, mit ffmpeg zurück in WAV gewandelt). Erwartung: praktisch gleiche Kennzahlen.
- Wenn das Dekodieren fehlschlägt, zeigt die App eine verständliche Meldung: Sie nennt den Dateityp
  und schlägt vor, die Datei in WAV oder MP3 umzuwandeln. Kein Absturz. Einen Fallback (z. B. WebCodecs
  mit Demuxer) baust du nur, wenn ein Test zeigt, dass Chrome eine übliche M4A-Variante nicht liest.

### 2. Zuschneiden (reine Logik, mit Unit-Tests)
- Eigenes Modul, z. B. `src/audio/trim.ts`: Zeit in Sample-Index umrechnen (runden, begrenzen),
  Ausschnitt kopieren, Mindestlänge prüfen (Vorschlag 3 s), Anfang < Ende sicherstellen.
- Prüfe per Test, dass im Worker genau `(Ende − Anfang) · Abtastrate` Samples ankommen.
- **Schnittkanten messen (Vermutung, ungeprüft):** Ein harter Schnitt mitten in einem klingenden Ton
  kann einen künstlichen Anschlag erzeugen. Ein Schnitt direkt am ersten Anschlag kann diesen
  verschlucken, weil die Onset-Erkennung Vorlauf braucht. Baue in `tools/eval` eine Option
  (z. B. `--trim`) mit drei Fällen:
  - (a) sauber vor dem ersten und nach dem letzten Klavierton schneiden (Kadenz und Reden fallen weg),
  - (b) absichtlich mitten in Tönen schneiden,
  - (c) genau am ersten Anschlag schneiden.

  Vergleiche jeden Fall mit der ungeschnittenen Datei. Wenn nötig, hilf nur in der App-Schicht ab,
  z. B. mit kurzem Ein- und Ausblenden (etwa 10–20 ms) oder angehängter Stille vorn und hinten.
  Nimm die kleinste Lösung, die wirkt.
- Ziel: Fall (a) ist mindestens so gut wie ungeschnitten. Die Fälle (b) und (c) laufen ohne Absturz und
  mit sinnvollem Ergebnis. Alle Messungen kommen in `docs/TESTERGEBNISSE.md`.

### 3. Bildschirm „Datei vorbereiten“
- Eine Datei lässt sich ohne vorherige Angaben wählen. Der Anfangston wird erst bei „Analysieren“
  geprüft, mit Meldung und Fokus wie bisher.
- Zeige Dateiname und Länge an. Zeichne die Wellenform (Hüllkurve) über die ganze Datei als Canvas:
  scharf bei hoher Pixeldichte, neu gezeichnet bei Größenänderung. Der Bereich außerhalb von
  Anfang–Ende ist abgedunkelt.
- Ein Abspielkopf zeigt die Position. Klick oder Ziehen auf der Zeitleiste springt dorthin.
  Dazu Knöpfe für ±5 s. Zeitformat: `m:ss,s`.
- Anfang und Ende bekommen je einen Griff auf der Wellenform, mit Maus und Finger ziehbar
  (Pointer Events). Zusätzlich gibt es je:
  - ein Zeitfeld zum Eintippen,
  - Feinschritte von ±0,1 s,
  - einen Knopf „Anfang hier“ bzw. „Ende hier“ (setzt die aktuelle Abspielposition).

  Voreinstellung ist die ganze Datei. Die Griffe können sich nicht überholen.
- „Ausschnitt abspielen“ spielt von Anfang bis Ende und stoppt dort.
- Tastatur, nur wenn kein Eingabefeld den Fokus hat:
  - Leertaste: Play/Pause
  - ←/→: 1 s zurück/vor (mit Umschalt 5 s)
  - A: Anfang hier, E: Ende hier

  Ein kurzer Hinweis unter dem Player nennt die Tasten.
- **Was man hört, wird auch ausgewertet:** Spiele über Web Audio aus genau dem dekodierten Puffer ab,
  der auch ausgewertet wird, nicht über ein separates `<audio>`-Element. Dann passt die Zeitleiste
  exakt zu den analysierten Samples. AAC hat einen Encoder-Vorlauf, deshalb könnten zwei Dekoder
  um einige zehn Millisekunden versetzt sein.
- Wäge selbst ab, ob für den Klang eine höhere Abtastrate als 22050 Hz nötig ist. Miss den Speicher
  für eine 10- und eine 30-Minuten-Datei.
- Die Wiedergabe stoppt beim Analysieren und beim Verlassen des Bildschirms. Es gibt die Knöpfe
  „Andere Datei“ und „Zurück“.
- Bei einer neuen Datei springen Anfang und Ende wieder auf die ganze Länge. Der Anfangston wird wie
  bisher nach jedem Diktat zurückgesetzt.
- „Aufnahme speichern“ speichert bei Dateien den analysierten Ausschnitt als WAV. Passe die Beschriftung an.

### 4. Computer-tauglich
- Nutze breite Bildschirme (ab etwa 900 px), z. B. Player und Wellenform über die volle Breite,
  Angaben daneben oder darüber, größeres Notenbild. Das Handy-Layout (S21, ca. 412 px breit) bleibt, wie es ist.
- Eine Datei lässt sich per **Drag & Drop** aufs Fenster ziehen, mit derselben Wirkung wie der Knopf.
  Am PC ist der Weg über eine Datei mindestens so sichtbar wie die Aufnahme.
- Maus und Tastatur: Hover- und Fokuszustände, passende Cursor an den Griffen, sinnvolle Tab-Reihenfolge.
- Formuliere die Texte geräteneutral (bisher z. B. „tippe“, „Handy nahe ans Klavier“).
- Setze im Manifest `orientation` auf `any` oder entferne es. Die Installierbarkeit als App am PC
  darf dabei nicht kaputtgehen.
- Die Mikrofon-Aufnahme muss auch am PC funktionieren (Fake-Mikrofon-Test wie bisher).

## Prüfen
- `npm test` und `npm run build` sind grün. Unit-Tests gibt es für Zeitformat, Griff-Logik,
  Schnitt-Indizes und Hüllkurve.
- Weise nach, dass der Kern unverändert ist: `git diff --stat` auf `src/core/` ist leer, und
  `npm run eval` (leicht/mittel/schwer, `echt synth-profil`) liefert vorher und nachher dieselben Zahlen.
- Ende-zu-Ende-Test in Chrome ohne Bildschirm bei 1920×1080, 1366×768 und 412×915:
  - M4A per Knopf und per Drag & Drop laden,
  - abspielen und prüfen, dass die Zeit läuft,
  - die Griffe per Maus und per Tastatur setzen,
  - analysieren, „Fertig“, „Auflösen“, ABC mit der Lösung vergleichen.

  Sieh dir die Screenshots selbst an.
- Echte Diktate: Werte Marlos 8 WAVs zusätzlich als M4A und auf den Diktat-Teil zugeschnitten aus.
  Es soll bei 8 von 8 bleiben.
- Nach dem Push: `gh run list` prüfen und die Live-Seite per `WebFetch` ansehen (neue Version sichtbar?).

## Vorgehen und Kommunikation
- Reihenfolge:
  1. Plan ins Entscheidungslog von `ARCHITEKTUR.md`
  2. M4A
  3. Zuschneiden und Messung
  4. Bildschirm „Datei vorbereiten“
  5. Computer-Layout
  6. Ende-zu-Ende-Test
  7. Dokumente

  Nach jedem Schritt ein kleiner Commit auf Deutsch, Push mit `git -c push.negotiate=true push`.
- Danach `ENTWICKLUNGSSTAND.md`, `TODO.md` und `ANFORDERUNGEN.md` (neuer Ablauf in §5) aktualisieren
  und `docs/*.md` in Marlos Ordner spiegeln (siehe `CLAUDE.md`).
- Kleine Gestaltungsfragen entscheidest du selbst und hältst sie im Entscheidungslog fest. Halte nur
  bei echten Weichenstellungen an, z. B. wenn der Kern geändert werden müsste.
- Sprache: Deutsch. Wichtige Fragen fett als **„Wichtige Frage:“**, Vermutungen als
  „Vermutung, ungeprüft“. Nach jedem Schritt eine kurze Zwischenmeldung mit `SendUserMessage`.
- Marlo spart gern Credits: Um einfache Handgriffe an seinem PC (Dateien kopieren, etwas anklicken)
  bittest du ihn, statt den Computer selbst zu steuern.
- Am Ende schreibst du Marlo eine kurze Testanleitung:
  - am PC (Chrome) mit einer echten M4A-Datei,
  - auf dem S21: Läuft der Handy-Ablauf unverändert?

## Fertig, wenn
- sich in der Live-App am PC eine M4A-Datei laden, anhören und zuschneiden lässt und nachweislich
  nur der Ausschnitt ausgewertet wird (per Test belegt),
- der Bildschirm „Datei vorbereiten“ mit Maus, Tastatur und Finger bedienbar ist,
- `src/core/` unverändert ist und die Kennzahlen gleich geblieben sind,
- der Handy-Ablauf unverändert funktioniert (Screenshots bei 412 px, Fake-Mikrofon-Test),
- die Dokumente aktuell und in Marlos Ordner gespiegelt sind.
