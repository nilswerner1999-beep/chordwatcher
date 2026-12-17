# ChordWatcher

Stille Echtzeit-Akkordanalyse für MIDI-Keyboards. Du spielst, ChordWatcher zeigt: welcher Akkord, welche Stufe in der Tonart, welche Funktion und was als Nächstes passt. Kein Ton, nur Anzeige. Im Riso-Look der Vorlage „Misprint“.

![ChordWatcher im Papier-Look](docs/screenshot.png)

| Nachtschicht | Mini-Fenster über der DAW |
| --- | --- |
| ![Nachtschicht](docs/nachtschicht.png) | ![Mini-Fenster](docs/mini.png) |

## Herunterladen (Windows)

Unter [Releases](https://github.com/nilswerner1999-beep/chordwatcher/releases) liegen zwei Dateien:

- **ChordWatcher-Setup-x.y.z.exe**: Installer mit Startmenü- und Desktop-Verknüpfung
- **ChordWatcher-x.y.z-portable.exe**: läuft ohne Installation

Beim ersten Start meldet Windows SmartScreen einen „unbekannten Herausgeber“, weil die App nicht kostenpflichtig signiert ist: „Weitere Informationen“ → „Trotzdem ausführen“.

Ohne Installation im Browser (Chrome, Edge, Firefox): [Webversion](https://nilswerner1999-beep.github.io/chordwatcher/). Safari kann kein Web MIDI.

## Was es kann

- **Akkorderkennung**: Dreiklänge, Septakkorde (maj7, m7, 7, m7b5, °7), sus, add9, 6, 9, 11, 13, alterierte Dominanten, Umkehrungen und Slash-Akkorde, dazu die zweite Deutung (Dm7 = F6/D)
- **Tonart**: automatisch aus den letzten 8 Akkorden mit Sicherheit in %, oder fest aus 24 Tonarten
- **Stufen und Funktion**: Imaj7, ii7, V7/ii, subV7, ♭VII7 … mit Tonika, Subdominante, Dominante oder tonartfremd
- **Was passt jetzt**: drei Karten für den nächsten Akkord, darunter „mehr Farbe“, „mit Spannung“ (Zwischendominanten, Tritonus-Ersatz, ii–V) und „andere Farbe“ (geliehen, Durchgänge)
- **Mehr Farbe**: zeigt auf der Tastatur, welcher Ton z. B. Em7 zu Em9 oder Em11 macht; tonartfremde Erweiterungen sind markiert
- **Griff-Karte**: Maus über einen Vorschlag zeigt den Griff mit Fingersatz, welche Töne liegen bleiben und wohin die anderen wandern
- **Warum**: zu jedem Vorschlag ein, zwei Sätze, warum er passt (Funktion, Leitton, Quintfall, Herkunft)
- **Griff-Varianten**: Grundstellung, Umkehrungen, Drop 2, Shell, Rootless A/B, Bass + Rootless; „andere griffe“ zeigt sie für den gespielten Akkord
- **Akkord nachschlagen**: Namen eintippen (z. B. F#m7b5, Bbmaj7, Dm7/G), Griff mit Fingersatz; spielst du ihn, steht „getroffen ✓“ da
- **Reibungs-Warnung**: Töne, die sich beißen (F über Cmaj7), und zu enge Lagen im Bass, jeweils mit Vorschlag
- **Tonart auf der Tastatur**: sobald die Tonart sicher erkannt ist, sind ihre Töne leicht getönt
- **Tastatur folgt dem Spiel**: der Ausschnitt springt oktavweise mit, auf Wunsch alle 88 Tasten
- **Verlauf**: Akkorde, die du 300 ms hältst, landen als Druckbögen im Verlauf; Muster wie ii–V–I oder Turnaround werden erkannt
- **Verlauf bearbeiten**: Akkorde verschieben (ziehen oder Alt + Pfeil), löschen (mit rückgängig), als Session unter einem Namen speichern und wieder laden
- **Modulation**: Tonartwechsel werden im Verlauf markiert, z. B. „→ G Major, in die Dominante“; die Stufen danach gelten in der neuen Tonart
- **Schreibweise**: # (Standard), ♭ oder nach Tonart

### Zusatzfunktionen

1. **Mini-Fenster**, das über der DAW im Vordergrund bleibt
2. **Split-Modus**: links Akkord, rechts Melodie, z. B. „E = 9 über Dm7“
3. **Skalen-Overlay** zum Improvisieren, z. B. D Dorian zu Dm7
4. **Muster-Erkennung** im Verlauf
5. **Export**: Text, MIDI-Datei, Song fürs Akkord-Labor, Druckbogen als PNG
6. **MIDI-Out**: Klick auf einen Vorschlag schickt ihn an einen virtuellen Port (z. B. loopMIDI) zur DAW
7. **Voicing-Coach**: Bewegung pro Stimme und Summe in Halbtönen

## Bedienung

| Was | Wie |
| --- | --- |
| MIDI-Keyboard | einstecken, wird automatisch erkannt (auch im laufenden Betrieb); DAW- und Steuer-Ports werden standardmäßig ignoriert |
| Maus | Klick spielt, ⇧ + Klick hält einen Ton fest |
| Vorschlag anheften | Klick auf Karte oder Zeile, Esc löst |
| Akkord nachschlagen | Feld über der Tastatur, Taste „/“ springt hinein |
| Griff eines Verlaufs-Akkords | Klick auf den Druckbogen |
| Hängender Ton | „töne lösen“ über dem Akkord; im MIDI-Menü zeigt „letzte Signale“, welcher Port was schickt |

## Entwickeln

```bash
npm install
npm test           # Theorie-Engine und Eingabe, ca. 1.980 Fälle
npm run dev        # Desktop-App mit Hot Reload
npm run build:web  # Webversion nach dist-web/
npm run dist:win   # Windows-Installer nach dist/ (auf Windows)
```

Aufbau: `src/renderer/src/engine` ist die Musiktheorie ohne Oberfläche, `src/renderer/src/input` die Eingabe (MIDI, Maus, Pedal, Haltefilter), `src/renderer/src/ui` die Oberfläche, `src/main` der Electron-Hauptprozess.

Lizenz: MIT. Design-Vorlage „Misprint“ von 8B (MIT), siehe [CREDITS.md](CREDITS.md).
