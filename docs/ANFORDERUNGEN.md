# Anforderungen – Melodiediktat-App

Stand: 28.11.2026, ergänzt 4.12.2026 (Computer, M4A, Datei vorbereiten). Quelle: Absprachen mit Marlo
im Chat. Hier steht, **was** die App können muss. Wie sie es macht, steht in `ARCHITEKTUR.md`.

## 1. Zweck und Rahmen

- Übungs-App für Melodiediktate: Ein Klavier im Raum spielt ein Diktat, das Handy nimmt auf,
  wertet nach dem Stoppen aus und gibt die Melodie als **ABC-Notation** aus.
- Man schreibt erst selbst auf Papier mit. Das Ergebnis der App erscheint erst nach
  Tippen auf **„Auflösen“**, damit man vergleichen kann.
- **Nur ein Gerät** (Handy oder Computer), keine Übertragung zwischen Geräten, keine
  Netzwerkfunktionen zum Verschicken von Ergebnissen. Diese Grenze ist mit Marlo vereinbart.
- Zielgeräte (seit 4.12.): **Galaxy S21 mit Chrome** und **Windows-PC mit Chrome**. Beide müssen
  einwandfrei laufen; am PC wird vor allem mit Audiodateien gearbeitet.
- Web-App (PWA) auf GitHub Pages: https://codecoool.github.io/melodiediktat/
- Ziel: so zuverlässig wie möglich. Tonhöhen sollen praktisch immer stimmen, der Rhythmus so gut,
  wie es das Spiel hergibt. Unsicherheiten zeigt die App offen an.

## 2. Angaben vor dem Diktat

| Angabe      | Pflicht?                 | Voreinstellung                   | Hinweis |
|-------------|--------------------------|----------------------------------|---------|
| Tonart      | wichtig                  | C-Dur                            | Dur sehr wahrscheinlich, Moll möglich |
| Anfangston  | Pflicht, **mit Oktave**  | keine (nach jedem Diktat neu wählen) | Auswahl g bis c³, **nur hochgestellte Schreibweise** (z. B. „e¹“, „fis²“, kleine Oktave „g“), nach Oktaven gruppiert, Namen passend zur Tonart (Marlo 4.12.). Gilt als sicher (seit 1.12.). |
| Taktart     | optional                 | 4/4                              | Fast immer 4/4; andere Taktarten müssen trotzdem eingebbar sein. |
| Auftakt     | optional                 | kein Auftakt                     | Fast immer keiner; eingebbar als Länge (z. B. 1 Viertel). |
| Takte       | optional                 | 4                                | Seit 1.12.; „automatisch“ möglich. |
| Überbindungen und Pausen kommen vor | optional | aus                 | Seit 1.12.; aus = kein Ton über den Taktstrich, Pausen nur bei sehr deutlicher Lücke. |

- Die App ist auf **4/4 ohne Auftakt** optimiert.
- **Neu (Marlo, 1.12., nach 8 echten Probediktaten) – gilt vor allem anderen in diesem Dokument:**
  - Immer **4/4** und immer **genau 4 Takte**. Jeder Takt ergibt genau 4 Viertel.
  - **Keine Überbindungen.** Eine Überbindung in der Ausgabe zeigt einen Fehler an.
  - **Pausen** sind sehr untypisch (kamen bisher nie vor).
  - Der **eingegebene Anfangston ist immer korrekt.** Die App verlässt sich darauf und ersetzt
    ihn nicht durch den gemessenen Ton. Weicht die Messung ab, ist die Messung falsch.
  - Die früher geplante Warnung „Erster Ton klingt wie …“ entfällt damit. Tonart, Taktart und
    Auftakt bleiben einstellbar.
- Übrige Angaben (Tonart): Widerspricht die Messung klar, zeigt die App eine Warnung an,
  statt stillschweigend umzubiegen.

## 3. Ablauf eines Diktats (das muss die App verstehen)

Typische Reihenfolge, wobei `T1` bis `T4` die Takte sind:

1. komplett (`T1–T4`)
2. `T1`
3. `T1–T2`
4. `T2`
5. `T2–T3`
6. `T3`
7. `T3–T4`
8. `T4`
9. eventuell noch einmal komplett

Abweichungen, die vorkommen können und erkannt werden müssen:
- Einzelne Takte werden **mehrfach** einzeln gespielt (z. B. `T1`, `T1`, dann `T1–T2`).
- ~~Meist 4 Takte, es können aber auch mehr sein.~~ **Immer genau 4 Takte** (Marlo, 1.12.).
  Die Taktanzahl bleibt im Code ein Parameter (Vorgabe 4).
- **Vorher** können Akkorde oder eine Kadenz gespielt werden, oder auch nicht.
- **Danach** kann die Kadenz bzw. der Akkord **gesummt** werden (Stimme, nicht Klavier).
- **Reden** vor, nach, zwischen den Durchgängen und eventuell auch gleichzeitig.
- **Wechselnde Aufnahmebedingungen** (Marlo, 1.12.): Das Diktat kommt mal leiser, mal lauter
  an. Das Handy ist mal zur Tonquelle gedreht, mal nicht. Dazu kommen Geräusche im Raum
  (Stiftklacken, Aufstehen …), auch mitten in einem Durchgang.

Nichts davon darf das Ergebnis verschlechtern. Die App muss die eigentliche Melodie
herausfiltern.

## 4. Was in der Melodie vorkommen kann

- **Immer Violinschlüssel** (Marlo, 29.11.). Die Melodie liegt also etwa zwischen g (G3) und
  c''' (C6), meist zwischen c' und a''. Folgerung: Ein Anfangston „E2“ in Marlos Material ist das
  zweigestrichene e (e² = e'' = E5) und nicht das tiefe E2 (82 Hz) der wissenschaftlichen
  Schreibweise.
- Notenwerte: Ganze, Halbe, Viertel, Achtel (eher selten), Sechzehntel (unwahrscheinlich, aber möglich)
- Punktierungen, Triolen, Synkopen **innerhalb** des Takts. Keine Überbindungen über den Taktstrich,
  Pausen sehr selten (Marlo, 1.12.)
- Dur (sehr wahrscheinlich) und Moll
- Vorzeichen, die nicht zur Tonart gehören
- Einstimmig (die Melodie selbst ist immer einstimmig)

## 5. Bedienung

1. Angaben eingeben (Voreinstellungen wie oben)
2. Aufnahme starten. Der Bildschirm bleibt an, Pegel und Zeit werden angezeigt.
3. Aufnahme von Hand stoppen
4. Auswertung mit Fortschrittsanzeige, danach nur „Fertig, schreib deine Lösung auf“
5. **Auflösen** zeigt:
   - ABC-Code (mit Kopieren-Knopf)
   - Notenbild
   - Abspielen der erkannten Melodie
   - Hinweise auf Unsicherheiten, z. B. „Takt 3: Triole oder Punktierung?“
   - Warnungen, wenn die Angaben nicht zur Messung passen
6. **Aufnahme speichern** (Audiodatei herunterladen), z. B. für Testdaten
7. **Audiodatei laden** (Knopf oder am PC per Drag & Drop), um eine vorhandene Aufnahme auszuwerten.
   Formate: alles, was Chrome dekodiert, insbesondere **M4A mit AAC** (MPEG-4 Audio), MP3, WAV, OGG.
   Nicht lesbare Dateien (z. B. M4A mit Apple Lossless) ergeben eine verständliche Meldung mit
   Dateityp und dem Vorschlag, in WAV oder MP3 umzuwandeln.
8. Neues Diktat

### 5a. Datei vorbereiten (seit 4.12., nur für Dateien)

Nach dem Laden einer Datei, **vor** der Auswertung:

- **Angaben** wie oben (dieselben Felder und Voreinstellungen; Anfangston Pflicht, geprüft beim Analysieren)
- **Abspielen** mit Play/Pause, **Zeitleiste** (Wellenform) zum Klicken und Ziehen, Vor-/Zurückspulen,
  aktuelle Zeit und Gesamtlänge
- **Zwei Zeitpunkte: Anfang und Ende** des relevanten Teils (Griffe auf der Zeitleiste, Zeitfelder,
  Feinschritte, „Anfang hier“/„Ende hier“), „Ausschnitt abspielen“
- **Analysieren**: ausgewertet wird **nur** der Ausschnitt zwischen Anfang und Ende; alles davor und
  danach wird abgeschnitten. Der Analysealgorithmus bleibt derselbe und nutzt die Angaben wie bisher.
- Danach unverändert: Auswertung → „Fertig“ → „Auflösen“. „Aufnahme speichern“ speichert hier den
  ausgewerteten Ausschnitt.
- Mikrofon-Aufnahmen werden weiterhin sofort nach „Stopp“ ausgewertet (kein Zuschneiden, Marlo 4.12.).

## 6. Sonstiges

- Aufnahmen und Dateien bleiben auf dem Gerät. Es wird nichts hochgeladen.
- Ausgabe: gültiges ABC 2.1 mit Kopf (`X:`, `M:`, `L:`, `K:`), Taktstrichen und gegebenenfalls Auftakt.
- Oberfläche auf Deutsch.
- Muss auf dem S21 (aktueller Chrome) und am Windows-PC (aktueller Chrome) flüssig laufen, am PC
  mit Maus und Tastatur, auf dem Handy mit dem Finger. Das S8 spielt keine Rolle mehr.
