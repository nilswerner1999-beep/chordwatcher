import { useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { chordName, chordScale, type Clash, findClashes, MAJOR_SCALE, midiName, MINOR_SCALE, pc, placeAdded, type Role, spellPc } from '@/engine'
import { useFocusPreview } from '@/preview'
import { effectiveKey, tracker, useStore } from '@/state/store'

/** ab dieser Sicherheit der Tonart-Erkennung werden ihre Töne getönt */
const KEY_TINT_MIN = 0.4
const PIANO_LOW = 21
const PIANO_HIGH = 108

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

/** Suchfeld: Akkordnamen nachschlagen */
function Lookup() {
  const lookup = useStore((s) => s.lookup)
  const setLookup = useStore((s) => s.setLookup)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // „/“ springt ins Suchfeld (die PC-Tastatur spielt keine Töne mehr)
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !(t instanceof HTMLInputElement) && !(t instanceof HTMLSelectElement) && !(t instanceof HTMLTextAreaElement)) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const bad = !!lookup && !lookup.chord && lookup.text.trim().length > 0
  return (
    <span className={`lookup ${bad ? 'bad' : ''}`}>
      <input
        ref={input}
        type="text"
        value={lookup?.text ?? ''}
        placeholder="akkord nachschlagen, z. B. F#m7b5"
        aria-label="Akkord nachschlagen"
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => setLookup(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setLookup(null)
            input.current?.blur()
          }
        }}
      />
      {bad && <span className="lookup-err">kenne ich nicht</span>}
      {lookup && (
        <button type="button" className="lookup-x" aria-label="Nachschlagen beenden" onClick={() => setLookup(null)}>
          ×
        </button>
      )}
    </span>
  )
}

export function Keyboard() {
  const s = useStore(
    useShallow((st) => ({
      settings: st.settings,
      held: st.held,
      sustained: st.sustained,
      stage: st.stage,
      extensions: st.extensions,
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
  const { preview } = useFocusPreview()

  const pressed = useMemo(() => new Set([...s.held, ...s.sustained]), [s.held, s.sustained])
  const melody = useMemo(() => new Set(stage.melody), [stage.melody])

  // Ausschnitt: fest, alle 88 Tasten oder folgt dem Spiel
  const span = settings.fullRange ? PIANO_HIGH - PIANO_LOW + 1 : settings.octaves * 12
  const home = settings.fullRange ? PIANO_LOW : settings.rangeStart
  const [viewStart, setViewStart] = useState(home)
  useEffect(() => setViewStart(home), [home, span, settings.followPlay])
  const mustSee = useMemo(() => [...pressed, ...(preview?.notes ?? [])], [pressed, preview])
  useEffect(() => {
    if (settings.fullRange || !settings.followPlay || mustSee.length === 0) return
    const lo = Math.min(...mustSee)
    const hi = Math.max(...mustSee)
    setViewStart((cur) => {
      let st = cur
      while (lo < st) st -= 12
      while (hi > st + span - 1 && lo >= st + 12) st += 12
      return Math.max(PIANO_LOW, Math.min(PIANO_HIGH - span + 1, st))
    })
  }, [mustSee, span, settings.fullRange, settings.followPlay])
  const start = settings.fullRange ? PIANO_LOW : viewStart
  const end = start + span - 1
  const compact = span > 60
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

  const added = useMemo(() => new Set(preview?.added ?? []), [preview])
  const showKept = !!preview && (preview.kind === 'suggestion' || preview.variant !== 'auto')
  const kept = useMemo(() => new Set(showKept && preview ? preview.kept : []), [preview, showKept])
  const fromOf = useMemo(() => new Map((preview?.moves ?? []).map((m) => [m.to, m.from])), [preview])
  const leaving = useMemo(() => {
    if (!preview || (preview.kind === 'extension' && preview.variant === 'auto')) return new Set<number>()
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

  // Reibungen im gespielten Griff
  const clashes = useMemo(() => {
    const m = new Map<number, Clash>()
    const c = stage.view.chord
    if (!settings.showClashes || !c || !stage.active) return m
    for (const x of findClashes(stage.notes, c.root, c.type, (n) => midiName(n, spelling === 'flat' ? 'flat' : 'sharp'))) {
      if (!m.has(x.note)) m.set(x.note, x)
    }
    return m
  }, [settings.showClashes, stage, spelling])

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

  const nm = (n: number) => spellPc(pc(n), spelling, key)

  // Kopfzeile in Worten
  const lead = useMemo(() => {
    if (preview) {
      const list = preview.notes.map(nm).join(' ')
      const variant = preview.variant !== 'auto' ? ` (${preview.variants.find((v) => v.id === preview.variant)?.label ?? ''})` : ''
      if (preview.kind === 'lookup') return `${preview.firstName}${variant}: ${list}${preview.hit ? ' · getroffen ✓' : ''}`
      if (preview.kind === 'stage') return `${preview.firstName} anders greifen${variant}: ${list}`
      if (preview.kind === 'history') return `${preview.firstName} aus dem Verlauf${variant}: ${list}`
      if (preview.kind === 'extension' && preview.variant === 'auto') {
        return `${preview.name}: ${preview.added.map(nm).join(' ')} dazu (${preview.tag.slice(1)})${preview.hint ? ', ' + preview.hint : ''}`
      }
      if (!stage.notes.length || preview.variant !== 'auto') return `${preview.firstName}${variant}: ${list}`
      const stays = preview.kept.map(nm)
      const parts: string[] = []
      if (stays.length) parts.push(`${stays.join(' und ')} ${stays.length > 1 ? 'bleiben' : 'bleibt'} liegen`)
      for (const m of preview.moves) parts.push(`${nm(m.from)} geht zu ${nm(m.to)}`)
      for (const n of preview.added.filter((x) => !fromOf.has(x))) parts.push(`${nm(n)} kommt dazu`)
      const coach = settings.voicingCoach ? ` (${preview.distance} ${preview.distance === 1 ? 'halbton' : 'halbtöne'})` : ''
      return `So greifst du ${preview.firstName}: ${parts.join(', ')}${coach}`
    }
    if (clashes.size) {
      const c = [...clashes.values()][0]
      return `Reibung: ${c.text}, ${c.fix}`
    }
    if (extMarks.size && s.extensions.length) {
      return 'Mehr Farbe: ' + s.extensions.map((e) => `+${e.label} → ${chordName(e.root, e.typeId, spelling, key)}`).join(' · ')
    }
    return stage.view.kind === 'chord' ? 'Maus über einen Vorschlag zeigt, wie er gegriffen wird' : ''
    // nm hängt nur an spelling und key
  }, [preview, stage.notes, stage.view.kind, settings.voicingCoach, spelling, key, extMarks, s.extensions, fromOf, clashes])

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
    const clash = clashes.get(k.note)
    if (clash) cls.push('clash')
    const isGhost = added.has(k.note) && !pressed.has(k.note)
    const from = fromOf.get(k.note)
    const marks = extMarks.get(k.note)
    const bw = (100 / whites) * 0.58
    const style = k.white ? undefined : { left: `calc(${pct(k.pos)} - ${bw / 2}%)`, width: `${bw}%` }
    const extGhost = preview?.kind === 'extension' && preview.variant === 'auto'
    const showName = k.white && (!compact || pc(k.note) === 0 || !!r || pressed.has(k.note))
    return (
      <div
        key={k.note}
        className={cls.join(' ')}
        style={style}
        data-note={k.note}
        onPointerDown={(e) => down(k.note, e)}
        onPointerEnter={(e) => enter(k.note, e)}
        title={clash ? `${clash.text}, ${clash.fix}` : nm(k.note) + (Math.floor(k.note / 12) - 1)}
      >
        {scalePcs?.has(pc(k.note)) && <i className="scale-dot" />}
        {isGhost && (
          <div className={`ghost ${extGhost ? 'ext' : ''}`}>
            <b>{extGhost ? preview?.tag : nm(k.note)}</b>
            {extGhost && <small>{nm(k.note)}</small>}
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
        {clash && <span className="clash-badge">!</span>}
        {kept.has(k.note) && <span className="keep">bleibt</span>}
        {r && <span className="iv-badge">{r.label}</span>}
        {showName && <span className="key-name">{nm(k.note) + (Math.floor(k.note / 12) - 1)}</span>}
        {!k.white && r && <span className="key-name">{nm(k.note)}</span>}
      </div>
    )
  }

  return (
    <section className="keys-wrap" aria-label="Tastatur">
      <div className="keys-head">
        <span className="lead">{lead}</span>
        <Lookup />
        <span className="quiet range-label" title={settings.followPlay && !settings.fullRange ? 'Ausschnitt folgt deinem Spiel' : undefined}>
          {spellPc(pc(start), spelling, key)}
          {Math.floor(start / 12) - 1} bis {spellPc(pc(end), spelling, key)}
          {Math.floor(end / 12) - 1}
          {settings.followPlay && !settings.fullRange ? ' · folgt' : ''}
        </span>
      </div>
      <div className={`keyboard ${compact ? 'compact' : ''}`} onContextMenu={(e) => e.preventDefault()}>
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
        {clashes.size > 0 && (
          <span>
            <i className="clashy">!</i>
            reibt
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
