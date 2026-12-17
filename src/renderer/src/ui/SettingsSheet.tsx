import { useEffect, useState } from 'react'
import { midiName } from '@/engine'
import { appVersion, isDesktop, openExternal } from '@/platform'
import { useStore } from '@/state/store'
import { DEFAULT_SETTINGS } from '@/state/settings'

const REPO = 'https://github.com/nilswerner1999-beep/chordwatcher'

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const [version, setVersion] = useState('')

  useEffect(() => {
    void appVersion().then(setVersion)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const sw = (
    label: string,
    k: 'usePedal' | 'showScale' | 'showKeyScale' | 'showExtensions' | 'voicingCoach' | 'pianoRange' | 'followPlay' | 'fullRange' | 'showClashes',
    hint?: string
  ) => (
    <div className="set">
      <label className="switch">
        <input type="checkbox" checked={settings[k]} onChange={(e) => setSettings({ [k]: e.target.checked })} />
        {label}
      </label>
      {hint && <small>{hint}</small>}
    </div>
  )

  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet dialog" role="dialog" aria-label="Einstellungen" aria-modal="true">
        <div className="dialog-head">
          <h2 className="h-sec xl">einstellungen</h2>
          <button type="button" className="icon-btn" aria-label="Schließen" onClick={onClose}>
            <svg viewBox="0 0 24 24">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="set-group">
          <h4>anzeige</h4>
          <div className="set">
            look
            <div className="seg">
              <button type="button" className={`word ${settings.theme === 'paper' ? 'on' : ''}`} onClick={() => setSettings({ theme: 'paper' })}>
                papier
              </button>
              <button type="button" className={`word ${settings.theme === 'night' ? 'on' : ''}`} onClick={() => setSettings({ theme: 'night' })}>
                nachtschicht
              </button>
            </div>
          </div>
          <div className="set">
            tastatur
            <div className="seg">
              {([2, 3, 4] as const).map((o) => (
                <button
                  type="button"
                  key={o}
                  className={`word ${!settings.fullRange && settings.octaves === o ? 'on' : ''}`}
                  onClick={() => setSettings({ octaves: o, fullRange: false })}
                >
                  {o} oktaven
                </button>
              ))}
              <button type="button" className={`word ${settings.fullRange ? 'on' : ''}`} onClick={() => setSettings({ fullRange: true })}>
                88 tasten
              </button>
            </div>
          </div>
          {sw('tastatur folgt dem spiel', 'followPlay', 'Spielst du außerhalb des Ausschnitts, springt die Tastatur oktavweise mit.')}
          <div className="set">
            {settings.followPlay ? 'start-lage' : 'tastatur beginnt bei'} {midiName(settings.rangeStart)}
            <input
              className="range"
              type="range"
              min={24}
              max={72}
              step={12}
              value={settings.rangeStart}
              onChange={(e) => setSettings({ rangeStart: Number(e.target.value) })}
            />
          </div>
          {sw('töne der tonart hervorheben', 'showKeyScale', 'Tasten der erkannten Tonart leicht getönt, die Tonika etwas kräftiger.')}
          {sw('erweiterungen markieren', 'showExtensions', 'Zeigt auf der Tastatur, welcher Ton z. B. Em7 zu Em9 oder Em11 macht.')}
          {sw('skala zum akkord zeigen', 'showScale', 'Punkte auf allen Tasten der passenden Skala, z. B. D Dorian zu Dm7.')}
          {sw('voicing-coach', 'voicingCoach', 'Zeigt, woher jeder Ton kommt, und die Bewegung in Halbtönen.')}
          {sw('reibungen markieren', 'showClashes', 'Markiert Töne, die sich beißen (z. B. F über Cmaj7) und zu enge Lagen im Bass, mit Vorschlag.')}

          <h4>erkennung</h4>
          <div className="set">
            haltezeit für den verlauf: {settings.holdMs} ms
            <input className="range" type="range" min={100} max={800} step={50} value={settings.holdMs} onChange={(e) => setSettings({ holdMs: Number(e.target.value) })} />
            <small>Erst wenn ein Akkord so lange steht, landet er im Verlauf.</small>
          </div>
          <div className="set">
            arpeggio-fenster: {settings.arpeggioMs ? `${settings.arpeggioMs} ms` : 'aus'}
            <input className="range" type="range" min={0} max={1200} step={100} value={settings.arpeggioMs} onChange={(e) => setSettings({ arpeggioMs: Number(e.target.value) })} />
            <small>Kurz angespielte Töne klingen so lange nach, damit gebrochene Akkorde erkannt werden.</small>
          </div>
          {sw('pedal (cc64) beachten', 'usePedal', 'Gehaltene Töne zählen mit, solange du weniger als drei Tasten drückst.')}
          {sw('nur klavierumfang (A0 bis C8)', 'pianoRange', 'Verwirft Steuer-Noten mancher Controller, z. B. ein hängendes C0.')}

          <h4>vorschläge</h4>
          <div className="set" style={{ gridColumn: '1 / -1' }}>
            akkordform
            <div className="seg" style={{ alignSelf: 'flex-start' }}>
              <button type="button" className={`word ${settings.suggestStyle === 'auto' ? 'on' : ''}`} onClick={() => setSettings({ suggestStyle: 'auto' })}>
                wie gespielt
              </button>
              <button type="button" className={`word ${settings.suggestStyle === 'triads' ? 'on' : ''}`} onClick={() => setSettings({ suggestStyle: 'triads' })}>
                dreiklänge
              </button>
              <button type="button" className={`word ${settings.suggestStyle === 'sevenths' ? 'on' : ''}`} onClick={() => setSettings({ suggestStyle: 'sevenths' })}>
                septakkorde
              </button>
            </div>
          </div>

          <h4>über</h4>
          <div className="set" style={{ gridColumn: '1 / -1' }}>
            <span>
              ChordWatcher {version} {isDesktop ? '· Desktop' : '· Web'} · Design auf Basis der Vorlage „Misprint“ von 8B (MIT)
            </span>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
              <button type="button" className="btn" onClick={() => openExternal(REPO + '/releases')}>
                releases
              </button>
              <button type="button" className="btn" onClick={() => setSettings({ ...DEFAULT_SETTINGS, theme: settings.theme })}>
                zurücksetzen
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
