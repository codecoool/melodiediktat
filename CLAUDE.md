# CLAUDE.md – Arbeitsregeln für dieses Repo

Web-App (PWA), die Melodiediktate vom Klavier erkennt und als ABC-Notation ausgibt.
Nutzer: Marlo (Informatik-LK). Sprache im Chat, in Dokumenten und in der Oberfläche: **Deutsch**.
Code-Bezeichner auf Englisch, Kommentare auf Deutsch.

## Zuerst lesen
- `docs/ANFORDERUNGEN.md` – was die App können muss (verbindlich)
- `docs/ARCHITEKTUR.md` – Pipeline, Entscheidungslog
- `docs/ENTWICKLUNGSSTAND.md`, `docs/TODO.md` – wo wir stehen, was als Nächstes kommt

## Feste Grenzen
- **Nur ein Handy.** Keine Funktion, die Ergebnisse oder Audio an andere Geräte bzw. Server schickt.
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
  Nr. 24, 18, 47, 45, 50, 36, 20, 16), dann
  `python3 tools/eval/make_echt.py <…/loesungen.json> <…/Testdiktate> /home/claude/data/echt`.
  Aufnahmen und Lösungen nie ins Repo.
- Auswertung: `npm run eval` (leicht/mittel/schwer), `npm run eval -- echt synth-profil`, `--holdout`,
  `--verbose`, `--only <id>`, `--auto-bars` (Taktanzahl nicht vorgeben).
  Holdout nie zum Optimieren benutzen. Diagnose: `tools/eval/features.ts`, `dbg_cands.ts`, `dbg_bound.ts`, `dbg_env.ts`,
  `dbg_pitch.ts <set/id> <t…>` (Tonhöhe/Untertonprüfung je Anschlag), `dbg_run.ts <set/id> passes|cands t0 t1`.
- `*.github.io` ist aus der Shell nicht erreichbar → zum Prüfen der Live-Seite `WebFetch` nutzen.
- `gh` kann Workflow-Läufe lesen und neu starten (`gh run list/view/rerun`), aber keine Pages-API.
- Chrome ohne Bildschirm mit Fake-Mikrofon:
  `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=<wav>`
  (Playwright, `executable_path=/usr/bin/google-chrome`).

## Kommunikation mit Marlo
- Wichtige Fragen ganz am Anfang fett als **„Wichtige Frage:“**. Unbeantwortete Fragen
  wieder ansprechen.
- Unbelegte Vermutungen als „Vermutung, ungeprüft“ kennzeichnen.
- Alles Wichtige steht in den Dateien, nicht nur im Chat.
