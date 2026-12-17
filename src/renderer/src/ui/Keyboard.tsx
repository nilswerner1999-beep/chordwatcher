import { useEffect, useMemo, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { chordName, chordScale, MAJOR_SCALE, MINOR_SCALE, pc, placeAdded, type Role, spellPc } from '@/engine'
import { previewFor } from '@/preview'
import { effectiveKey, tracker, useStore } from '@/state/store'

/** ab dieser Sicherheit der Tonart-Erkennung werden ihre Töne getönt */
const KEY_TINT_MIN = 0.4

const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11]
const isWhite = (n: number) => WHITE_PCS.includes(pc(n))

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
      extensions: st.extensions,
      hoverId: st.hoverId,
      pinId: st.pinId
    }))
  )
  const key = useStore((st) => effectiveKey(st))
  // Tonart erst tönen, wenn sie halbwegs sicher ist (oder von Hand gesetzt)
  const keySure = useStore((st) => st.settings.keyMode === 'manual' || st.autoConfidence >= KEY_TINT_MIN)
  const setHover = useStore((st) => st.setHover)
  const togglePin = useStore((st) => st.togglePin)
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
      const t = stage.view.tones.find((x) => x.pc === pc(n))
      if (t) map.set(n, { role: t.role, label: t.label })
    }
    return map
  }, [stage])

  // Vorschau: Vorschlag oder Erweiterung unter der Maus oder angeheftet
  const preview = useMemo(
    () => previewFor(s.hoverId ?? s.pinId, s.groups, s.extensions, stage.notes, spelling, key),
    [s.hoverId, s.pinId, s.groups, s.extensions, stage.notes, spelling, key]
  )
  const added = useMemo(() => new Set(preview?.added ?? []), [preview])
  const kept = useMemo(() => new Set(preview?.kind === 'suggestion' ? preview.kept : []), [preview])
  const fromOf = useMemo(() => new Map((preview?.moves ?? []).map((m) => [m.to, m.from])), [preview])
  const leaving = useMemo(() => {
    if (!preview || preview.kind !== 'suggestion') return new Set<number>()
    return new Set(stage.notes.filter((n) => !preview.notes.includes(n)))
  }, [preview, stage.notes])

  // Tonart: Töne der Skala leicht hervorheben
  const keyPcs = useMemo(() => {
    if (!settings.showKeyScale || !key || !keySure) return null
    const scale = key.mode === 'major' ? MAJOR_SCALE : MINOR_SCALE
    return new Set(scale.map((iv) => pc(key.tonic + iv)))
  }, [settings.showKeyScale, key, keySure])

  const scalePcs = useMemo(() => {
    if (!settings.showScale || !stage.view.chord) return null
    return new Set(chordScale(stage.view.chord.root, stage.view.chord.type, key, stage.view.numeral ?? undefined).pcs)
  }, [settings.showScale, stage.view, key])

  // Erweiterungs-Marken (+9, +11 …) an der Stelle, wo der Ton gut liegt
  const extMarks = useMemo(() => {
    const m = new Map<number, { id: string; label: string; name: string }[]>()
    if (!settings.showExtensions || preview || !stage.notes.length) return m
    for (const e of s.extensions) {
      const note = placeAdded(stage.notes, e.add)
      const list = m.get(note) ?? []
      list.push({ id: e.id, label: `+${e.label}`, name: chordName(e.root, e.typeId, spelling, key) })
      m.set(note, list)
    }
    return m
  }, [settings.showExtensions, preview, stage.notes, s.extensions, spelling, key])

  const pressed = useMemo(() => new Set([...s.held, ...s.sustained]), [s.held, s.sustained])
  const melody = useMemo(() => new Set(stage.melody), [stage.melody])

  const nm = (n: number) => spellPc(pc(n), spelling, key)

  // Kopfzeile in Worten
  const lead = useMemo(() => {
    if (preview?.kind === 'extension') {
      return `${preview.name}: ${preview.added.map(nm).join(' ')} dazu (${preview.tag.slice(1)})${preview.hint ? ', ' + preview.hint : ''}`
    }
    if (preview) {
      if (!stage.notes.length) return `${preview.firstName}: ${preview.notes.map(nm).join(' ')}`
      const stays = preview.kept.map(nm)
      const parts: string[] = []
      if (stays.length) parts.push(`${stays.join(' und ')} ${stays.length > 1 ? 'bleiben' : 'bleibt'} liegen`)
      for (const m of preview.moves) parts.push(`${nm(m.from)} geht zu ${nm(m.to)}`)
      for (const n of preview.added.filter((x) => ![...fromOf.keys()].includes(x))) parts.push(`${nm(n)} kommt dazu`)
      const coach = settings.voicingCoach ? ` (${preview.distance} ${preview.distance === 1 ? 'halbton' : 'halbtöne'})` : ''
      return `So greifst du ${preview.firstName}: ${parts.join(', ')}${coach}`
    }
    if (extMarks.size && s.extensions.length) {
      return 'Mehr Farbe: ' + s.extensions.map((e) => `+${e.label} → ${chordName(e.root, e.typeId, spelling, key)}`).join(' · ')
    }
    return stage.view.kind === 'chord' ? 'Maus über einen Vorschlag zeigt, wie er gegriffen wird' : ''
  }, [preview, stage.notes, stage.view.kind, settings.voicingCoach, spelling, key, extMarks, s.extensions, fromOf])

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
    if ((e.target as HTMLElement).closest('.ext-mark')) return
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
    if (keyPcs?.has(pc(k.note))) cls.push('in-key')
    if (key && pc(k.note) === key.tonic && keyPcs) cls.push('tonic')
    if (leaving.has(k.note)) cls.push('leaving')
    const isGhost = added.has(k.note) && !pressed.has(k.note)
    const from = fromOf.get(k.note)
    const marks = extMarks.get(k.note)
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
        {scalePcs?.has(pc(k.note)) && <i className="scale-dot" />}
        {isGhost && (
          <div className={`ghost ${preview?.kind === 'extension' ? 'ext' : ''}`}>
            <b>{preview?.kind === 'extension' ? preview.tag : nm(k.note)}</b>
            {preview?.kind === 'extension' && <small>{nm(k.note)}</small>}
            {preview?.kind === 'suggestion' && settings.voicingCoach && from !== undefined && <small>aus {nm(from)}</small>}
          </div>
        )}
        {marks && (
          <span className="ext-stack">
            {marks.map((mk) => (
              <button
                type="button"
                key={mk.id}
                className="ext-mark"
                title={`${mk.name}: ${nm(k.note)} dazu`}
                onPointerEnter={() => setHover(mk.id)}
                onPointerLeave={() => setHover(null)}
                onClick={() => togglePin(mk.id)}
              >
                {mk.label}
              </button>
            ))}
          </span>
        )}
        {kept.has(k.note) && <span className="keep">bleibt</span>}
        {r && <span className="iv-badge">{r.label}</span>}
        {k.white && <span className="key-name">{nm(k.note) + (Math.floor(k.note / 12) - 1)}</span>}
        {!k.white && r && <span className="key-name">{nm(k.note)}</span>}
      </div>
    )
  }

  return (
    <section className="keys-wrap" aria-label="Tastatur">
      <div className="keys-head">
        <span className="lead">{lead}</span>
        <span className="quiet">
          {spellPc(pc(start), spelling, key)}
          {Math.floor(start / 12) - 1} bis {spellPc(pc(end), spelling, key)}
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
        {keyPcs && key && (
          <span>
            <i className="inkey" />
            in {spellPc(key.tonic, spelling, key)} {key.mode === 'major' ? 'Major' : 'Minor'}
          </span>
        )}
        <span>
          <i className="ghosty" />
          vorschlag, noch nicht im register
        </span>
      </div>
    </section>
  )
}
