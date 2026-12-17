import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { type Key, keyName, pc, segmentKeys, spellPc } from '@/engine'
import { akkordLaborJson, chordsText, entryName, entryNumeral, midiFile, numeralsText, patternOf } from '@/export'
import { printSheet } from '@/export/printSheet'
import { copyText, saveFile } from '@/platform'
import { effectiveKey, useStore } from '@/state/store'
import { Popover } from './Popover'

/** Stufe → Akkord in der Tonart (für „fehlt noch V7“) */
function chordForBase(base: string, key: Key, spelling: 'sharp' | 'flat' | 'key'): string {
  const major: Record<string, [number, string]> = { I: [0, ''], ii: [2, 'm'], iii: [4, 'm'], IV: [5, ''], V: [7, '7'], vi: [9, 'm'], 'vii°': [11, '°'] }
  const minor: Record<string, [number, string]> = { i: [0, 'm'], 'ii°': [2, '°'], III: [3, ''], iv: [5, 'm'], V: [7, '7'], VI: [8, ''], VII: [10, ''] }
  const t = (key.mode === 'major' ? major : minor)[base]
  if (!t) return base
  return spellPc(pc(key.tonic + t[0]), spelling, key) + t[1]
}

function Sessions({ onClose }: { onClose: () => void }) {
  const { sessions, sessionId, history } = useStore(useShallow((s) => ({ sessions: s.sessions, sessionId: s.sessionId, history: s.history })))
  const saveSession = useStore((s) => s.saveSession)
  const loadSession = useStore((s) => s.loadSession)
  const deleteSession = useStore((s) => s.deleteSession)
  const current = sessions.find((x) => x.id === sessionId)
  const [name, setName] = useState(current?.name ?? '')
  const date = (t: number) => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  return (
    <Popover onClose={onClose} up>
      <h3>sessions</h3>
      <form
        className="sess-save"
        onSubmit={(e) => {
          e.preventDefault()
          saveSession(name)
          onClose()
        }}
      >
        <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="name, z. B. Song A, Strophe" aria-label="Name der Session" />
        <button type="submit" className="btn primary" disabled={!history.length}>
          {current && current.name.toLowerCase() === name.trim().toLowerCase() ? 'überschreiben' : 'speichern'}
        </button>
      </form>
      <div className="sess-list">
        {sessions.length === 0 && <span className="quiet">Noch keine Session gespeichert.</span>}
        {sessions.map((x) => (
          <div className={`sess ${x.id === sessionId ? 'on' : ''}`} key={x.id}>
            <button
              type="button"
              className="sess-load"
              onClick={() => {
                loadSession(x.id)
                onClose()
              }}
              title="Laden ersetzt den aktuellen Verlauf (rückgängig möglich)"
            >
              <b>{x.name}</b>
              <small>
                {x.history.length} {x.history.length === 1 ? 'akkord' : 'akkorde'} · {date(x.at)}
              </small>
            </button>
            <button type="button" className="sess-x" aria-label={`${x.name} löschen`} onClick={() => deleteSession(x.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </Popover>
  )
}

export function History() {
  const { history, settings, pinId, sessions, sessionId } = useStore(
    useShallow((s) => ({ history: s.history, settings: s.settings, pinId: s.pinId, sessions: s.sessions, sessionId: s.sessionId }))
  )
  const key = useStore((s) => effectiveKey(s))
  const clearHistory = useStore((s) => s.clearHistory)
  const removeEntry = useStore((s) => s.removeEntry)
  const moveEntry = useStore((s) => s.moveEntry)
  const togglePin = useStore((s) => s.togglePin)
  const showToast = useStore((s) => s.showToast)
  const [exportOpen, setExportOpen] = useState(false)
  const [sessOpen, setSessOpen] = useState(false)
  const [drag, setDrag] = useState<{ id: number; over: number | null } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const spelling = settings.spelling

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' })
  }, [history.length])

  // Tonart-Abschnitte: Stufen nach der Modulation in der neuen Tonart
  const segments = useMemo(
    () => segmentKeys(history.map((e) => ({ root: e.root, typeId: e.typeId, pcs: [...new Set(e.notes.map(pc))] }))),
    [history]
  )
  const modAt = useMemo(() => new Map(segments.modulations.map((m) => [m.at, m])), [segments])
  const keyFor = (i: number): Key | null => (settings.keyMode === 'auto' && segments.modulations.length ? segments.keys[i] : key)

  const pattern = useMemo(() => patternOf(history, key), [history, key])
  const describePattern = (seq: string[], name: string) => (seq.join('–') === name ? `${name} erkannt` : `${seq.join('–')} erkannt: ${name}`)
  const patternText = pattern.complete
    ? describePattern(pattern.complete.seq, pattern.complete.name)
    : pattern.partial
      ? describePattern(pattern.partial.seq, pattern.partial.name)
      : null
  const session = sessions.find((x) => x.id === sessionId)

  const copyChords = async () => {
    if (!history.length) return
    const ok = await copyText(chordsText(history, spelling === 'key' ? 'key' : spelling, key))
    showToast(ok ? 'Akkorde kopiert' : 'Kopieren nicht möglich')
  }
  const copyNumerals = async () => {
    if (!history.length || !key) return
    const ok = await copyText(numeralsText(history, key))
    showToast(ok ? 'Stufen kopiert' : 'Kopieren nicht möglich')
  }
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
  const doExport = async (kind: 'midi' | 'labor' | 'png') => {
    setExportOpen(false)
    if (!history.length) return
    const title = session?.name ?? (key ? keyName(key, spelling) : 'ChordWatcher')
    let res: string | null = null
    if (kind === 'midi') res = await saveFile(`chordwatcher-${stamp()}.mid`, midiFile(history), 'audio/midi', 'mid')
    if (kind === 'labor')
      res = await saveFile(
        `chordwatcher-${stamp()}.json`,
        akkordLaborJson(history, key, session?.name ?? `ChordWatcher ${new Date().toLocaleDateString('de-DE')}`),
        'application/json',
        'json'
      )
    if (kind === 'png') {
      const items = history.slice(-40).map((e, i) => ({ symbol: entryName(e, spelling, key), numeral: entryNumeral(e, keyFor(history.length - Math.min(40, history.length) + i)) }))
      const png = await printSheet(items, title, patternText)
      res = await saveFile(`chordwatcher-${stamp()}.png`, png, 'image/png', 'png')
    }
    if (res) showToast(kind === 'labor' ? 'Gespeichert. Im Akkord-Labor über „Backup laden“ öffnen.' : 'Gespeichert')
  }

  const dropIndex = (ev: React.DragEvent, i: number) => {
    const r = ev.currentTarget.getBoundingClientRect()
    return ev.clientX < r.left + r.width / 2 ? i : i + 1
  }

  return (
    <section className="history" aria-label="Verlauf">
      <div className="history-title">
        <h2 className="h-sec md">verlauf</h2>
        {session && <span className="sess-name">{session.name}</span>}
        {patternText ? (
          <span className="sticker green">{patternText}</span>
        ) : (
          <span className="quiet">
            {history.length ? `${history.length} ${history.length === 1 ? 'akkord' : 'akkorde'}` : 'leer'}
            {segments.modulations.length ? ` · ${segments.modulations.length} ${segments.modulations.length === 1 ? 'modulation' : 'modulationen'}` : ''}
          </span>
        )}
      </div>
      <div className="proofs" ref={scroller} onDragLeave={(ev) => ev.currentTarget === ev.target && setDrag((d) => d && { ...d, over: null })}>
        {history.length === 0 && (
          <span className="proof-empty">Hältst du einen Akkord {settings.holdMs} ms lang, landet er hier.</span>
        )}
        {history.map((e, i) => {
          const m = modAt.get(i)
          const id = `hist:${e.id}`
          const cls = ['proof']
          if (i === history.length - 1) cls.push('last')
          if (pinId === id) cls.push('pinned')
          if (drag?.id === e.id) cls.push('dragging')
          if (drag && drag.over === i && drag.id !== e.id) cls.push('drop-before')
          if (drag && drag.over === i + 1 && i === history.length - 1 && drag.id !== e.id) cls.push('drop-after')
          return (
            <Fragment key={e.id}>
              {m && (
                <div className="mod-mark" title={`Modulation von ${keyName(m.from, spelling)} nach ${keyName(m.to, spelling)}`}>
                  <b>→ {keyName(m.to, spelling)}</b>
                  <small>{m.kind}</small>
                </div>
              )}
              <div
                className={cls.join(' ')}
                role="button"
                tabIndex={0}
                aria-pressed={pinId === id}
                title="Klick zeigt den Griff · ziehen zum Verschieben · Alt + Pfeil verschiebt"
                draggable
                onClick={() => togglePin(id)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault()
                    togglePin(id)
                  }
                  if (ev.altKey && ev.key === 'ArrowLeft' && i > 0) moveEntry(e.id, i - 1)
                  if (ev.altKey && ev.key === 'ArrowRight' && i < history.length - 1) moveEntry(e.id, i + 2)
                  if (ev.key === 'Delete' || ev.key === 'Backspace') removeEntry(e.id)
                }}
                onDragStart={(ev) => {
                  ev.dataTransfer.setData('text/plain', String(e.id))
                  ev.dataTransfer.effectAllowed = 'move'
                  setDrag({ id: e.id, over: null })
                }}
                onDragOver={(ev) => {
                  if (!drag) return
                  ev.preventDefault()
                  const over = dropIndex(ev, i)
                  if (drag.over !== over) setDrag({ ...drag, over })
                }}
                onDrop={(ev) => {
                  ev.preventDefault()
                  if (drag) moveEntry(drag.id, dropIndex(ev, i))
                  setDrag(null)
                }}
                onDragEnd={() => setDrag(null)}
              >
                <b>{entryName(e, spelling, keyFor(i))}</b>
                <span>{entryNumeral(e, keyFor(i))}</span>
                <button
                  type="button"
                  className="x"
                  aria-label="Eintrag entfernen"
                  onClick={(ev) => {
                    ev.stopPropagation()
                    removeEntry(e.id)
                  }}
                >
                  ×
                </button>
              </div>
            </Fragment>
          )
        })}
        {pattern.partial?.missing && key && (
          <div className="proof missing" aria-label="fehlt noch">
            <b>{chordForBase(pattern.partial.missing, key, spelling)}</b>
            <span>{pattern.partial.missing === 'V' ? 'V7' : pattern.partial.missing}, fehlt noch</span>
          </div>
        )}
      </div>
      <div className="history-actions">
        <button type="button" className="btn primary" onClick={copyChords} disabled={!history.length}>
          akkorde kopieren
        </button>
        <button type="button" className="btn" onClick={copyNumerals} disabled={!history.length || !key}>
          stufen kopieren
        </button>
        <span className="anchor">
          <button type="button" className="btn" onClick={() => setSessOpen((o) => !o)} aria-expanded={sessOpen}>
            sessions
          </button>
          {sessOpen && <Sessions onClose={() => setSessOpen(false)} />}
        </span>
        <span className="anchor">
          <button type="button" className="btn" onClick={() => setExportOpen((o) => !o)} disabled={!history.length} aria-expanded={exportOpen}>
            export
          </button>
          {exportOpen && (
            <Popover onClose={() => setExportOpen(false)} up>
              <h3>verlauf exportieren</h3>
              <button type="button" className="btn" onClick={() => doExport('midi')}>
                midi-datei
              </button>
              <button type="button" className="btn" onClick={() => doExport('labor')}>
                song fürs akkord-labor
              </button>
              <button type="button" className="btn" onClick={() => doExport('png')}>
                druckbogen als png
              </button>
            </Popover>
          )}
        </span>
        <button type="button" className="btn" onClick={clearHistory} disabled={!history.length}>
          leeren
        </button>
      </div>
    </section>
  )
}
