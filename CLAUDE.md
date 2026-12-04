# CLAUDE.md – Arbeitsregeln für dieses Repo

Web-App (PWA), die Melodiediktate vom Klavier erkennt und als ABC-Notation ausgibt.
Nutzer: Marlo (Informatik-LK). Sprache im Chat, in Dokumenten und in der Oberfläche: **Deutsch**.
Code-Bezeichner auf Englisch, Kommentare auf Deutsch.

## Zuerst lesen
- `docs/ANFORDERUNGEN.md` – was die App können muss (verbindlich)
- `docs/ARCHITEKTUR.md` – Pipeline, Entscheidungslog
- `docs/ENTWICKLUNGSSTAND.md`, `docs/TODO.md` – wo wir stehen, was als Nächstes kommt

## Feste Grenzen
- **Nur ein Gerät** (Handy oder Computer), keine Übertragung zwischen Geräten. Keine Funktion, die
  Ergebnisse oder Audio an andere Geräte bzw. Server schickt.
- Analysekern `src/core/` nur nach Absprache mit Marlo ändern (seit 4.12.: „der Algorithmus ist sehr gut“).
- Echte Testaufnahmen (`Testdiktate/` in Marlos Ordner) **nie** ins Repo committen (öffentlich).
- Fremder Code nur unter MIT/BSD/Apache, mit Quellenangabe in `THIRD_PARTY.md`.

## Arbeitsweise
- Analysekern in `src/core/` bleibt plattformunabhängig (kein DOM), damit er in Node testbar ist.
- Jede Stufe bekommt Unit-Tests. Jede Kernänderung wird mit `npm run eval` gemessen und in
  `docs/TESTERGEBNISSE.md` eingetragen.
- Vor jedem Commit: `npm test` und `npm run build` grün.
- Kleine, thematische Commits auf Deutsch. Push auf `main` veröffentlicht automatisch.
- Push: `git -c push.negotiate=true push`. Die Warnung „push negotiation failed“ ist harmlos.
- Nach jedem Meilenstein: `docs/ENTWICKLUNGSSTAND.md` und `docs/TODO.md` aktualisieren und
  in Marlos Ordner spiegeln (siehe unten).

## Umgebung
- Marlos Ordner (PC): `C:\Users\mthx2\OneDrive\Dokumente\Claude\Melodiediktat`
  - `device_bash` geht dort **nicht** (zu wenig Speicher). Nur `device_stage_files` /
    `device_commit_files` (Quelle: `/mnt/user-data/outputs/…`), danach mit `device_list_dir`
    prüfen, ob die Dateigrößen stimmen. Frisch kopierte Dateien sind erst nach einigen Sekunden
    lesbar – sonst wird die alte Fassung übertragen (ist am 29.11. passiert).
- Testdaten erzeugen: `cd tools/synth && python3 make_dataset.py <set> <anzahl> <seed> /home/claude/data/<set>`
  (Sets und Seeds: synth-leicht 12 1, synth-mittel 16 2, synth-schwer 16 3, synth-holdout 16 99,
  synth-profil 16 7 = wie Marlos Diktate mit Lautsprecher-Färbung;
  braucht fluidsynth, fluid-soundfont-gm, musescore-general-soundfont-small, espeak-ng, mbrola-de2/-de6).
- Echte Diktate: `Testdiktate/` stagen (WAVs + `loesungen.json` = aus dem PDF abgeschriebene Lösungen,
  Nr. 24, 18, 47, 45, 50, 36, 20, 16; liegt seit 4.12. wirklich dort), dann
  `python3 tools/eval/make_echt.py <…/loesungen.json> <…/Testdiktate> /home/claude/data/echt`.
  Aufnahmen und Lösungen nie ins Repo. Der Dateiname des PDFs ist zerlegt geschrieben
  („LO\u0308SUNGEN …“), beim Stagen den Namen so übergeben.
- Komprimierte Fassungen: `python3 tools/eval/make_codec.py /home/claude/data/echt /home/claude/data/echt-aac128`
  (Standard AAC 128 kbit/s, 48 kHz Stereo; `--bitrate 64k --rate 44100 --channels 1` für schwache Qualität).
- Zuschneiden messen: `npm run eval -- echt --trim` (Fälle a–d wie die App schneidet, `--no-snap`,
  `--fade <ms>`, `--pad <s>` zum Vergleichen).
- Auswertung: `npm run eval` (leicht/mittel/schwer), `npm run eval -- echt synth-profil`, `--holdout`,
  `--verbose`, `--only <id>`, `--auto-bars` (Taktanzahl nicht vorgeben).
  Holdout nie zum Optimieren benutzen. Diagnose: `tools/eval/features.ts`, `dbg_cands.ts`, `dbg_bound.ts`, `dbg_env.ts`,
  `dbg_pitch.ts <set/id> <t…>` (Tonhöhe/Untertonprüfung je Anschlag), `dbg_run.ts <set/id> passes|cands t0 t1`.
- `*.github.io` ist aus der Shell nicht erreichbar → zum Prüfen der Live-Seite `WebFetch` nutzen.
- `gh` kann Workflow-Läufe lesen und neu starten (`gh run list/view/rerun`), aber keine Pages-API.
- Chrome ohne Bildschirm mit Fake-Mikrofon:
  `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=<wav>`
  (Playwright, `executable_path=/usr/bin/google-chrome`; das Chromium von Playwright kann kein AAC).
- Ende-zu-Ende-Tests (`tools/e2e/`): Testfall bauen mit `make_case.py <set-ordner> <id> <ziel>`,
  dann `prepare_e2e.py --case <ziel>` (Datei vorbereiten, 3 Bildschirmgrößen) und
  `mic_e2e.py --wav <kurze wav>` (Aufnahme). Server: `BASE_PATH=/melodiediktat/ npm run build` und
  `BASE_PATH=/melodiediktat/ npx vite preview --port 8123`, oder ohne npm `node tools/e2e/build_local.mjs`
  + `python3 tools/e2e/serve.py` (URL jeweils http://127.0.0.1:8123/melodiediktat/).
- Ohne npm-Zugriff (4.12. so gewesen): Typprüfung mit dem globalen `tsc` (Stub-Typen für vite/vitest/abcjs
  nötig), Unit-Tests mit `bun test` (vitest-Import auf `bun:test` umleiten, `music.test.ts` braucht abcjs),
  Auswertung mit dem globalen `tsx`. Maßgeblich bleibt GitHub Actions (`npm test`, `npm run build`).

## Kommunikation mit Marlo
- Wichtige Fragen ganz am Anfang fett als **„Wichtige Frage:“**. Unbeantwortete Fragen
  wieder ansprechen.
- Unbelegte Vermutungen als „Vermutung, ungeprüft“ kennzeichnen.
- Alles Wichtige steht in den Dateien, nicht nur im Chat.
