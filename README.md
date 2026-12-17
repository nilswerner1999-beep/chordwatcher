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
- **Vorschläge**: naheliegende nächste Akkorde, Zwischendominanten, Tritonus-Ersatz, ii–V davor, geliehene Akkorde, verminderte Durchgänge
- **Geister-Töne**: Maus über einen Vorschlag zeigt auf der Tastatur, welche Töne liegen bleiben und wohin die anderen wandern
- **Verlauf**: Akkorde, die du 300 ms hältst, landen als Druckbögen im Verlauf; Muster wie ii–V–I oder Turnaround werden erkannt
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
| MIDI-Keyboard | einstecken, wird automatisch erkannt (auch im laufenden Betrieb) |
| PC-Tastatur | weiße Tasten A S D F G H J K L Ö Ä, schwarze W E T Z U O P, Oktave Y / X |
| Maus | Klick spielt, ⇧ + Klick hält einen Ton fest |
| Vorschlag anheften | Klick auf die Zeile, Esc löst |

## Entwickeln

```bash
npm install
npm test           # Theorie-Engine und Eingabe, ca. 1.840 Fälle
npm run dev        # Desktop-App mit Hot Reload
npm run build:web  # Webversion nach dist-web/
npm run dist:win   # Windows-Installer nach dist/ (auf Windows)
```

Aufbau: `src/renderer/src/engine` ist die Musiktheorie ohne Oberfläche, `src/renderer/src/input` die Eingabe (MIDI, Tastatur, Pedal, Haltefilter), `src/renderer/src/ui` die Oberfläche, `src/main` der Electron-Hauptprozess.

Lizenz: MIT. Design-Vorlage „Misprint“ von 8B (MIT), siehe [CREDITS.md](CREDITS.md).
