import { useEffect, useMemo, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { canonicalTones, chordName, chordScale, type Role, spellPc, suggestionChords, TYPE_BY_ID, voiceLead } from '@/engine'
import { KEY_OFFSETS } from '@/input/pcKeyboard'
import { effectiveKey, tracker, useStore } from '@/state/store'

const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11]
const isWhite = (n: number) => WHITE_PCS.includes(((n % 12) + 12) % 12)

interface KeyInfo {
  note: number
  white: boolean
  /** Position: weiße Taste = Index, schwarze = Grenze zwischen zwei weißen */
  pos: number
}

function layout(start: number, end: number): { keys: KeyInfo[]; whites: number } {
  const keys: KeyInfo[] = []
  let w = 0
  for (let n = start; n <= end; n++) {
    if (isWhite(n)) {
      keys.push({ note: n, white: true, pos: w })
      w++
    } else {
      keys.push({ note: n, white: false, pos: w })
    }
  }
  return { keys, whites: w }
}

export function Keyboard() {
  const s = useStore(
    useShallow((st) => ({
      settings: st.settings,
      held: st.held,
      sustained: st.sustained,
      stage: st.stage,
      groups: st.groups,
      hoverId: st.hoverId,
      pinId: st.pinId,
      keyLabels: st.keyLabels
    }))
  )
  const key = useStore((st) => effectiveKey(st))
  const { settings, stage } = s
  const spelling = settings.spelling
  const start = settings.rangeStart
  const end = start + settings.octaves * 12 - 1
  const { keys, whites } = useMemo(() => layout(start, end), [start, end])

  // Rollen der gegriffenen Akkordtöne
  const roles = useMemo(() => {
    const map = new Map<number, { role: Role; label: string }>()
    if (stage.view.kind !== 'chord') return map
    for (const n of stage.notes) {
      const t = stage.view.tones.find((x) => x.pc === ((n % 12) + 12) % 12)
      if (t) map.set(n, { role: t.role, label: t.label })
    }
    return map
  }, [stage])

  // Geister-Töne für den gezeigten Vorschlag
  const focusId = s.hoverId ?? s.pinId
  const ghost = useMemo(() => {
    if (!focusId || !key) return null
    const sug = s.groups.flatMap((g) => g.items).find((i) => i.id === focusId)
    if (!sug) return null
    const target = suggestionChords(sug)[0]
    const vl = voiceLead(stage.notes, canonicalTones(target.root, TYPE_BY_ID[target.typeId]))
    const name = chordName(target.root, target.typeId, spelling, key)
    return { vl, name }
  }, [focusId, s.groups, stage.notes, key, spelling])

  const scalePcs = useMemo(() => {
    if (!settings.showScale || !stage.view.chord) return null
    return new Set(chordScale(stage.view.chord.root, stage.view.chord.type, key, stage.view.numeral ?? undefined).pcs)
  }, [settings.showScale, stage.view, key])

  const pressed = useMemo(() => new Set([...s.held, ...s.sustained]), [s.held, s.sustained])
  const melody = useMemo(() => new Set(stage.melody), [stage.melody])
  const ghostTo = useMemo(() => {
    const m = new Map<number, number | null>()
    if (!ghost) return m
    for (const mv of ghost.vl.moves) if (mv.to !== null && mv.from !== mv.to) m.set(mv.to, mv.from)
    return m
  }, [ghost])
  const keep = useMemo(() => new Set(ghost?.vl.common ?? []), [ghost])

  const nm = (n: number) => spellPc(((n % 12) + 12) % 12, spelling, key)

  // Kopfzeile: Stimmführung in Worten
  const lead = useMemo(() => {
    if (!ghost) return null
    const stays = ghost.vl.common.map(nm)
    const moves = ghost.vl.moves.filter((m) => m.from !== null && m.to !== null && m.from !== m.to)
    const adds = ghost.vl.moves.filter((m) => m.from === null && m.to !== null)
    const parts: string[] = []
    if (stays.length) parts.push(`${stays.join(' und ')} ${stays.length > 1 ? 'bleiben' : 'bleibt'} liegen`)
    for (const m of moves) parts.push(`${nm(m.from!)} geht zu ${nm(m.to!)}`)
    for (const m of adds) parts.push(`${nm(m.to!)} kommt dazu`)
    if (!stage.notes.length) return `${ghost.name}: ${ghost.vl.notes.map(nm).join(' ')}`
    const coach = settings.voicingCoach ? ` (${ghost.vl.distance} ${ghost.vl.distance === 1 ? 'halbton' : 'halbtöne'} bewegung)` : ''
    return `Stimmführung zu ${ghost.name}: ${parts.join(', ')}${coach}`
  }, [ghost, stage.notes, settings.voicingCoach, spelling, key])

  // Maus: spielen, ziehen, ⇧ hält fest
  const mouseNote = useRef<number | null>(null)
  useEffect(() => {
    const up = () => {
      if (mouseNote.current !== null) tracker.noteOff(mouseNote.current, 'mouse')
      mouseNote.current = null
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [])

  const down = (note: number, e: React.PointerEvent) => {
    e.preventDefault()
    if (e.shiftKey) {
      tracker.toggleLatch(note)
      return
    }
    mouseNote.current = note
    tracker.noteOn(note, 'mouse')
  }
  const enter = (note: number, e: React.PointerEvent) => {
    if (!(e.buttons & 1) || mouseNote.current === null || mouseNote.current === note) return
    tracker.noteOff(mouseNote.current, 'mouse')
    mouseNote.current = note
    tracker.noteOn(note, 'mouse')
  }

  const pct = (pos: number) => `${(pos / whites) * 100}%`
  const below = [...pressed].filter((n) => n < start).length
  const above = [...pressed].filter((n) => n > end).length
  const splitPos = settings.split ? keys.find((k) => k.note === settings.splitNote) : undefined

  const renderKey = (k: KeyInfo) => {
    const r = roles.get(k.note)
    const cls = ['key', k.white ? 'white' : 'black']
    if (r) cls.push('r-' + r.role)
    if (pressed.has(k.note)) cls.push('pressed')
    if (melody.has(k.note)) cls.push('melody')
    const from = ghostTo.get(k.note)
    const isGhost = ghostTo.has(k.note) && !pressed.has(k.note)
    const showName = k.white || r || isGhost
    const bw = (100 / whites) * 0.58
    const style = k.white ? undefined : { left: `calc(${pct(k.pos)} - ${bw / 2}%)`, width: `${bw}%` }
    return (
      <div
        key={k.note}
        className={cls.join(' ')}
        style={style}
        data-note={k.note}
        onPointerDown={(e) => down(k.note, e)}
        onPointerEnter={(e) => enter(k.note, e)}
        title={nm(k.note) + (Math.floor(k.note / 12) - 1)}
      >
        {scalePcs?.has(k.note % 12) && <i className="scale-dot" />}
        {isGhost && (
          <div className="ghost">
            <b>{nm(k.note)}</b>
            {settings.voicingCoach && from !== null && from !== undefined && <small>aus {nm(from)}</small>}
          </div>
        )}
        {keep.has(k.note) && <span className="keep">bleibt</span>}
        {r && <span className="iv-badge">{r.label}</span>}
        {showName && k.white && <span className="key-name">{nm(k.note) + (Math.floor(k.note / 12) - 1)}</span>}
        {!k.white && r && <span className="key-name">{nm(k.note)}</span>}
      </div>
    )
  }

  const pcLabels = useMemo(() => {
    if (!settings.showKeyLabels) return []
    return Object.entries(KEY_OFFSETS)
      .map(([code, off]) => ({ code, note: settings.pcOctave + off }))
      .filter((x) => x.note >= start && x.note <= end)
      .map((x) => {
        const k = keys.find((kk) => kk.note === x.note)!
        return { ...x, white: k.white, left: k.white ? (k.pos + 0.5) / whites : k.pos / whites }
      })
  }, [settings.showKeyLabels, settings.pcOctave, start, end, keys, whites])

  return (
    <section className="keys-wrap" aria-label="Tastatur">
      <div className="keys-head">
        <span className="lead">{lead ?? (stage.view.kind === 'chord' ? 'Maus über einen Vorschlag zeigt die Stimmführung' : '')}</span>
        <span className="quiet">
          {spellPc(start % 12, spelling, key)}
          {Math.floor(start / 12) - 1} bis {spellPc(end % 12, spelling, key)}
          {Math.floor(end / 12) - 1}
        </span>
      </div>
      <div className="keyboard" onContextMenu={(e) => e.preventDefault()}>
        <div className="whites">{keys.filter((k) => k.white).map(renderKey)}</div>
        {keys.filter((k) => !k.white).map(renderKey)}
        {splitPos && (
          <div className="split-mark" style={{ left: pct(splitPos.pos) }}>
            <span>split</span>
          </div>
        )}
        {below > 0 && (
          <span className="overflow-tag" style={{ left: 6 }}>
            ◀ {below} tiefer
          </span>
        )}
        {above > 0 && (
          <span className="overflow-tag" style={{ right: 6 }}>
            {above} höher ▶
          </span>
        )}
      </div>
      {pcLabels.length > 0 && (
        <div className="pc-row" aria-hidden="true">
          {pcLabels.map((l) => (
            <span key={l.code} className={l.white ? '' : 'b'} style={{ left: `${l.left * 100}%` }}>
              {s.keyLabels[l.code] ?? ''}
            </span>
          ))}
        </div>
      )}
      <div className="legend" aria-hidden="true">
        <span>
          <i style={{ background: 'var(--pat-root)' }} />
          grundton
        </span>
        <span>
          <i style={{ background: 'var(--pat-third)' }} />
          terz
        </span>
        <span>
          <i style={{ background: 'var(--pat-fifth)' }} />
          quinte
        </span>
        <span>
          <i style={{ background: 'var(--pat-seventh)' }} />
          septime
        </span>
        <span>
          <i style={{ background: 'var(--pat-tension)' }} />
          tension 9, 11, 13
        </span>
        <span>
          <i className="ghosty" />
          vorschlag, noch nicht im register
        </span>
      </div>
    </section>
  )
}
