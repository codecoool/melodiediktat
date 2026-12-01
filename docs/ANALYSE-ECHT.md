# Analyse der 8 echten Probediktate (1.12.2026)

Marlo hat am 30.11./1.12. acht Melodiediktate mit der App (Version 27067e2) aufgenommen und die
Musterlösungen als PDF dazugelegt. Die Aufnahmen und Lösungen liegen nur in seinem Ordner
`Testdiktate/` (privat). Hier stehen nur Befunde und Kennzahlen.

## Ergebnis in Kürze

| | vorher (27067e2) | jetzt |
|--|--|--|
| Diktate komplett richtig | 1 von 8 | **8 von 8** |
| Töne mit richtiger Tonhöhe | 82 % | 100 % |
| Takte komplett richtig | 28 % | 100 % |

**Wichtig:** Die 8 Diktate wurden zum Entwickeln benutzt. 8 von 8 ist deshalb zu optimistisch.
Ein unabhängiger Test sind erst neue Diktate. Zur Absicherung gibt es die künstliche Testmenge
`synth-profil`, die Marlos Bedingungen nachbildet (37,5 % → 75 % komplett richtig, Takte 56 % → 84 %).

## Die Hauptursache: der Bereich um 1 kHz

Das Langzeitspektrum aller 8 Aufnahmen hat sein Maximum bei 0,8–1,2 kHz. Der Bereich 250–500 Hz
liegt 8–17 dB tiefer. Ein Klavier im Raum klingt nicht so.
Vermutung, ungeprüft: Die Diktate kamen aus einem kleinen Lautsprecher (Handy oder Laptop).

Bei Tönen um e' (es', e', f', dis') liegt der **3. Teilton** genau in diesem Bereich. Er ist dann
15–30 dB lauter als der Grundton. Die harmonische Summe hat deshalb diesen Oberton als Tonhöhe
gewählt, z. B. e' → h'' (+19 Halbtöne). Auf dem Notenblatt sind das **11 Stufen**
(e f g a h c d e f g a h). Das ist die „+11“-Beobachtung. Getroffen hat es genau die Töne
es'/dis', e' und f', also oft Anfang und Ende (e-Moll, Es-Dur) und Test 8 Takt 2 (cis' e').
Bei a' kam derselbe Effekt mit dem 2. Teilton vor (a' → a'', +12).

**Behebung:** Die App prüft nach der Tonhöhenschätzung, ob unterhalb der gefundenen Tonhöhe f die
Teiltöne von f/2, f/3 oder f/4 als neu angeschlagene Spitzen mitklingen (Untertonprüfung). Diese
Teiltöne dürfen keine Teiltöne von f sein, sonst zählen sie nicht als Beleg.

## Aufnahmebedingungen (aus den Aufnahmen geschätzt)

| Test | Lösung | Tonart | Pegel¹ | Abstand zum Rauschen | Betonung 0,8–1,2 kHz² | Marlo |
|------|--------|--------|--------|----------------------|------------------------|-------|
| 1 | Nr. 24 | Es-Dur | −25 dBFS | 52 dB | +13,5 dB | |
| 2 | Nr. 18 | D-Dur | −28 dBFS | 50 dB | +7,8 dB | |
| 3 | Nr. 47 | h-Moll | −28 dBFS | 50 dB | +8,0 dB | |
| 4 | Nr. 45 | g-Moll | −28 dBFS | 51 dB | +10,0 dB | |
| 5 | Nr. 50 | e-Moll | −28 dBFS | 50 dB | +9,2 dB | |
| 6 | Nr. 36 | e-Moll | −26 dBFS | 53 dB | +16,5 dB | „etwas lauter“ |
| 7 | Nr. 20 | G-Dur | **−40 dBFS** | 38 dB | +8,0 dB | „leiser“ |
| 8 | Nr. 16 | D-Dur | **−36 dBFS** | 44 dB | +15,9 dB | „leiser“ |

¹ 95. Perzentil der Kurzzeitpegel. ² Mittleres Spektrum der lauten Abschnitte, 0,8–1,2 kHz gegenüber 250–500 Hz.

Test 7 und 8 sind tatsächlich 8–15 dB leiser, das passt zu Marlos Erinnerung. Das Grundrauschen
ist überall gleich (≈ −78 dBFS, Handy). Bei Test 7 und 8 lag die Melodie also näher am Rauschen.
Vor jedem Durchgang gibt es kurze breitbandige Ereignisse (Ansagen oder Geräusche).

## Je Diktat: Fehler, Ursache, Stufe

| Test | Fehler der alten Version | Ursache | Stufe | behoben |
|------|--------------------------|---------|-------|---------|
| 1 | es'/f' als b''/c''' (Duodezime), dadurch Rhythmus/Triolen in Takt 1, 3, 4 durcheinander | 3. Teilton im Resonanzbereich | Tonhöhe | ja |
| 2 | e' in Takt 2 als fis'-Sechzehntel + h'' | Duodezime + Doppel-Onset | Tonhöhe, Onsets | ja |
| 3 | d'' doppelt, Überbindungen, e' als h'' | Duodezime; Überbindungen erlaubt | Tonhöhe, Rhythmus | ja |
| 4 | keiner (war schon richtig) | – | – | – |
| 5 | e'/dis' als h''/ais'' am Anfang und Ende; h' punktierte Viertel als Achtel + Pause | Duodezime; Pause aus Loslass-Lücke | Tonhöhe, Pausen | ja |
| 6 | fast alle e'/dis' als h''/ais'' | Duodezime | Tonhöhe | ja |
| 7 | zusätzlicher erster Takt („as'“ vor jedem kompletten Durchgang), zusätzliche c'''-Sechzehntel in Takt 3/4, d'' als e'' | Geräusch/Ansage vor dem Durchgang; Oberton eines klingenden Tons als „verpasster Ton“ gerettet; Doppel-Onset mit kurzem Analysefenster | Struktur, Filter, Onsets | ja |
| 8 | e' als h'', a' als a'', cis' doppelt, h' als h'+h'', Rhythmus | Duodezime/Oktave; Doppel-Onsets (Anschlag, 70 ms später Anstieg eines starken Obertons); Schwebung auf demselben Ton | Tonhöhe, Onsets | ja |

## Was geändert wurde (allgemein, keine Sonderregeln für einzelne Diktate)

1. **Untertonprüfung** (Oktave, Duodezime, Doppeloktave) auf dem Zuwachs-Spektrum, mit Belegen
   nur aus neu angeschlagenen Spitzen, die über Rauschen und Umgebung stehen.
2. **Vergleichsspektrum** vor dem Onset: Minimum aus zwei Fenstern, falls der Onset hinter dem
   Beginn des Anschlags liegt.
3. **Doppel-Onsets**: zweiter Onset bis 100 ms nach einem stärkeren, mit Oberton-Tonhöhe, oder
   bis 80 ms und deutlich schwächer, gehört zum selben Ton. Schwacher erneuter Onset auf
   demselben klingenden Ton (Schwebung) ist kein neuer Anschlag.
4. **Geistertöne** (Oberton eines klingenden Tons) werden auch bei schwachen Kandidaten
   markiert, damit die Rettung verpasster Töne sie nicht hereinholt.
5. **Anfangston als feste Größe** (mit Oktave): fremde Töne davor fallen weg, der erste Ton bekommt
   die angegebene Tonhöhe, keine Warnung mehr.
6. **Genau 4 Takte, keine Überbindungen**: Der Rhythmus wird in einem Durchgang über alle Töne
   bestimmt. Kein Ton reicht über einen Taktstrich, jeder Takt beginnt mit einem Ton auf der Eins
   und ergibt genau 4 Viertel. Die Anfänge und Enden der Ausschnitte zählen als Stimmen für
   Taktgrenzen. Pausen nur bei Lücken ab 1,5 Schlägen.
7. **Tonwiederholungen** im Konsens robuster: doppelte Töne je Durchgang zählen, eine Stimme je
   Durchgang, kräftige Wiederholungen werden nicht als Einschub gelöscht, Abstände nur aus sauber
   zugeordneten Tonpaaren.
8. **Oberfläche**: Anfangston mit Oktave (g bis c''', z. B. „e'' = e² (E5)“), Pflicht, nach jedem
   Diktat neu wählen. Takte (Standard 4) und die Option „Überbindungen und Pausen kommen vor“
   (Standard aus).

## Offene Punkte

- Neue echte Diktate (am besten andere Melodien und auch mit echtem Klavier im Raum) sind der
  einzige ehrliche Test.
- Bei sehr starker Lautsprecher-Färbung in der künstlichen Testmenge (2 von 16) stuft der
  Klavier/Stimme-Klassifikator Töne zu schwach ein. Nachtrainieren erst mit mehr echten Daten.
- Notenbild: Achtel und Sechzehntel werden noch nicht gebalkt (nur Optik, ABC stimmt).
