import { useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { ALL_KEYS, keyName, midiName, pcName, sameKey } from '@/engine'
import { onMiniChanged, toggleMini } from '@/platform'
import { effectiveKey, releaseAll, retryMidi, useStore } from '@/state/store'
import { Popover } from './Popover'

type Open = null | 'midi' | 'key' | 'split'

export function Header({ onSettings }: { onSettings: () => void }) {
  const s = useStore(
    useShallow((st) => ({
      settings: st.settings,
      midiStatus: st.midiStatus,
      midiInputs: st.midiInputs,
      midiOutputs: st.midiOutputs,
      midiPulse: st.midiPulse,
      autoConfidence: st.autoConfidence,
      miniOpen: st.miniOpen,
      midiLog: st.midiLog
    }))
  )
  const key = useStore((st) => effectiveKey(st))
  const setSettings = useStore((st) => st.setSettings)
  const setMiniOpen = useStore((st) => st.setMiniOpen)
  const [open, setOpen] = useState<Open>(null)
  const [pulse, setPulse] = useState(false)
  const { settings } = s

  useEffect(() => {
    if (!s.midiPulse) return
    setPulse(true)
    const t = setTimeout(() => setPulse(false), 110)
    return () => clearTimeout(t)
  }, [s.midiPulse])

  useEffect(() => onMiniChanged((o) => setMiniOpen(o)), [setMiniOpen])

  const toggle = (o: Open) => setOpen((cur) => (cur === o ? null : o))
  const close = () => setOpen(null)

  const input = s.midiInputs.find((i) => i.id === settings.midiInput)
  const keyboards = s.midiInputs.filter((i) => !i.control)
  const listening =
    settings.midiInput === 'auto' ? keyboards : settings.midiInput === 'all' ? s.midiInputs : s.midiInputs.filter((i) => i.id === settings.midiInput)
  const midiLabel =
    s.midiStatus === 'unsupported'
      ? 'kein web midi'
      : s.midiStatus === 'denied'
        ? 'midi gesperrt'
        : s.midiStatus === 'unavailable'
          ? 'midi nicht bereit'
        : s.midiInputs.length === 0
          ? 'kein midi-gerät'
          : settings.midiInput === 'auto' || settings.midiInput === 'all'
            ? listening.length === 1
              ? listening[0].name
              : listening.length === 0
                ? 'nur steuer-ports'
                : `${listening.length} midi-geräte`
            : (input?.name ?? 'gerät fehlt')
  const channelLabel = settings.midiChannel === 0 ? 'kanal alle' : `kanal ${settings.midiChannel}`

  return (
    <header className="header">
      <span className="pill wordmark">chordwatcher</span>
      <span className="icon-btn regmark" aria-hidden="true" style={{ cursor: 'default' }}>
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="6" />
          <path d="M12 1v22M1 12h22" />
        </svg>
      </span>
      <div className="spacer" />

      <span className="anchor">
        <button type="button" className="pill" onClick={() => toggle('midi')} aria-expanded={open === 'midi'}>
          <span className={`dot ${s.midiInputs.length ? '' : 'off'} ${pulse ? 'pulse' : ''}`} />
          {midiLabel}
          {s.midiInputs.length > 0 && (
            <span className="chan" style={{ opacity: 0.8 }}>
              · {channelLabel}
            </span>
          )}
        </button>
        {open === 'midi' && (
          <Popover onClose={close} width={340}>
            <h3>midi</h3>
            {s.midiStatus === 'unsupported' && <p>Dieser Browser kann kein Web MIDI. In der Desktop-App klappt es immer.</p>}
            {s.midiStatus === 'denied' && <p>Der Zugriff auf MIDI wurde verweigert. Erlaube ihn in den Website-Einstellungen und lade neu.</p>}
            {s.midiStatus === 'unavailable' && (
              <>
                <p>Das System hat MIDI gerade nicht bereitgestellt, z. B. weil ein Treiber fehlt oder ein anderes Programm das Gerät exklusiv belegt.</p>
                <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => void retryMidi()}>
                  erneut versuchen
                </button>
              </>
            )}
            <label className="field">
              eingang
              <select className="select" value={settings.midiInput} onChange={(e) => setSettings({ midiInput: e.target.value })}>
                <option value="auto">automatisch (keyboards, ohne daw-ports)</option>
                <option value="all">alle ports</option>
                {s.midiInputs.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                    {i.control ? ' (steuer-port)' : ''}
                  </option>
                ))}
              </select>
            </label>
            {s.midiInputs.length > 0 && (
              <div className="port-list">
                {s.midiInputs.map((i) => (
                  <span key={i.id} className={listening.some((l) => l.id === i.id) ? '' : 'off'}>
                    {listening.some((l) => l.id === i.id) ? '● hört mit: ' : '○ ignoriert: '}
                    {i.name}
                  </span>
                ))}
              </div>
            )}
            <label className="field">
              kanal
              <select className="select" value={settings.midiChannel} onChange={(e) => setSettings({ midiChannel: Number(e.target.value) })}>
                <option value={0}>alle kanäle</option>
                {Array.from({ length: 16 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    kanal {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              ausgang für vorschläge
              <select className="select" value={settings.midiOutput} onChange={(e) => setSettings({ midiOutput: e.target.value })}>
                <option value="">aus</option>
                {s.midiOutputs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <p>Für die DAW brauchst du einen virtuellen Port, unter Windows z. B. loopMIDI. ChordWatcher selbst bleibt stumm.</p>
            <label className="switch">
              <input type="checkbox" checked={settings.pianoRange} onChange={(e) => setSettings({ pianoRange: e.target.checked })} />
              nur klavierumfang (A0 bis C8)
            </label>
            <h3>letzte signale</h3>
            <div className="midi-log">
              {s.midiLog.length === 0 && <span>noch nichts empfangen</span>}
              {[...s.midiLog].reverse().map((l, i) => (
                <span key={l.t + ':' + i} className={l.ignored ? 'ign' : ''} title={l.ignored ? `ignoriert: ${l.ignored}` : undefined}>
                  {l.port}: {l.text}
                  {l.ignored ? ` (${l.ignored})` : ''}
                </span>
              ))}
            </div>
            <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={releaseAll}>
              hängende töne lösen
            </button>
          </Popover>
        )}
      </span>

      <span className="anchor">
        <button type="button" className="pill" onClick={() => toggle('key')} aria-expanded={open === 'key'}>
          tonart <b>{key ? keyName(key, settings.spelling) : '–'}</b>
          <span className="tag">{settings.keyMode === 'auto' ? `auto ${Math.round(s.autoConfidence * 100)} %` : 'fest'}</span>
        </button>
        {open === 'key' && (
          <Popover onClose={close} width={380}>
            <h3>tonart</h3>
            <div className="seg" style={{ alignSelf: 'flex-start' }}>
              <button type="button" className={`word ${settings.keyMode === 'auto' ? 'on' : ''}`} onClick={() => setSettings({ keyMode: 'auto' })}>
                automatisch
              </button>
              <button type="button" className={`word ${settings.keyMode === 'manual' ? 'on' : ''}`} onClick={() => setSettings({ keyMode: 'manual', manualKey: key ?? settings.manualKey })}>
                fest
              </button>
            </div>
            <p>Major</p>
            <div className="key-grid">
              {ALL_KEYS.filter((k) => k.mode === 'major').map((k) => (
                <button
                  type="button"
                  key={'M' + k.tonic}
                  className={settings.keyMode === 'manual' && sameKey(settings.manualKey, k) ? 'on' : ''}
                  onClick={() => setSettings({ keyMode: 'manual', manualKey: k })}
                >
                  {settings.spelling === 'key' ? keyName(k, 'key').split(' ')[0] : pcName(k.tonic, settings.spelling === 'flat' ? 'flat' : 'sharp')}
                </button>
              ))}
            </div>
            <p>Minor</p>
            <div className="key-grid">
              {ALL_KEYS.filter((k) => k.mode === 'minor').map((k) => (
                <button
                  type="button"
                  key={'m' + k.tonic}
                  className={settings.keyMode === 'manual' && sameKey(settings.manualKey, k) ? 'on' : ''}
                  onClick={() => setSettings({ keyMode: 'manual', manualKey: k })}
                >
                  {(settings.spelling === 'key' ? keyName(k, 'key').split(' ')[0] : pcName(k.tonic, settings.spelling === 'flat' ? 'flat' : 'sharp')) + 'm'}
                </button>
              ))}
            </div>
            <p>Automatisch schätzt ChordWatcher die Tonart aus den letzten 8 Akkorden im Verlauf.</p>
          </Popover>
        )}
      </span>

      <div className="seg" role="group" aria-label="Schreibweise">
        <button type="button" className={settings.spelling === 'sharp' ? 'on' : ''} onClick={() => setSettings({ spelling: 'sharp' })} aria-label="Kreuz-Schreibweise">
          #
        </button>
        <button type="button" className={settings.spelling === 'flat' ? 'on' : ''} onClick={() => setSettings({ spelling: 'flat' })} aria-label="B-Schreibweise">
          ♭
        </button>
        <button type="button" className={`word ${settings.spelling === 'key' ? 'on' : ''}`} onClick={() => setSettings({ spelling: 'key' })}>
          nach tonart
        </button>
      </div>

      <span className="anchor">
        <button type="button" className={`pill ${settings.split ? 'on' : ''}`} onClick={() => toggle('split')} aria-expanded={open === 'split'}>
          {settings.split ? `split ab ${midiName(settings.splitNote, settings.spelling === 'flat' ? 'flat' : 'sharp')}` : 'split aus'}
        </button>
        {open === 'split' && (
          <Popover onClose={close} width={300}>
            <h3>split: akkord links, melodie rechts</h3>
            <label className="switch">
              <input type="checkbox" checked={settings.split} onChange={(e) => setSettings({ split: e.target.checked })} />
              split an
            </label>
            <div className="stepper">
              <button type="button" className="icon-btn" aria-label="Split tiefer" onClick={() => setSettings({ splitNote: Math.max(36, settings.splitNote - 1), split: true })}>
                <svg viewBox="0 0 24 24">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </button>
              <b>{midiName(settings.splitNote, settings.spelling === 'flat' ? 'flat' : 'sharp')}</b>
              <button type="button" className="icon-btn" aria-label="Split höher" onClick={() => setSettings({ splitNote: Math.min(96, settings.splitNote + 1), split: true })}>
                <svg viewBox="0 0 24 24">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
            <p>Töne unter dem Split zählen als Akkord. Den höchsten Ton darüber benennt ChordWatcher als Melodie, z. B. „E = 9 über Dm7“.</p>
          </Popover>
        )}
      </span>

      <button
        type="button"
        className="btn primary"
        onClick={async () => setMiniOpen(await toggleMini())}
        aria-pressed={s.miniOpen}
        title="Kleines Fenster, das über deiner DAW im Vordergrund bleibt"
      >
        {s.miniOpen ? 'mini schließen' : 'mini-fenster'}
      </button>
      <button type="button" className="icon-btn" aria-label="Einstellungen" onClick={onSettings}>
        <svg viewBox="0 0 24 24">
          <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
          <circle cx="16" cy="7" r="2.2" />
          <circle cx="10" cy="17" r="2.2" />
        </svg>
      </button>
    </header>
  )
}
