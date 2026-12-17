import { useShallow } from 'zustand/react/shallow'
import { canonicalTones, chordName, type Suggestion, suggestionChords, TYPE_BY_ID, voiceLead } from '@/engine'
import { effectiveKey, midi, useStore } from '@/state/store'

export function Suggestions() {
  const { groups, hoverId, pinId, settings, stage } = useStore(
    useShallow((s) => ({ groups: s.groups, hoverId: s.hoverId, pinId: s.pinId, settings: s.settings, stage: s.stage }))
  )
  const key = useStore((s) => effectiveKey(s))
  const setHover = useStore((s) => s.setHover)
  const togglePin = useStore((s) => s.togglePin)
  const showToast = useStore((s) => s.showToast)
  const spelling = settings.spelling

  const label = (sug: Suggestion) =>
    suggestionChords(sug)
      .map((c) => chordName(c.root, c.typeId, spelling, key))
      .join(' – ')

  const click = (sug: Suggestion) => {
    togglePin(sug.id)
    if (settings.midiOutput) {
      const chords = suggestionChords(sug)
      let from = stage.notes
      chords.forEach((c, i) => {
        const vl = voiceLead(from, canonicalTones(c.root, TYPE_BY_ID[c.typeId]))
        from = vl.notes
        setTimeout(() => midi.send(vl.notes, 850), i * 900)
      })
      showToast(`${label(sug)} an MIDI-Out geschickt`)
    }
  }

  let i = 0
  const animBase = stage.view.symbol
  return (
    <section className="suggest" aria-label="Vorschläge" onPointerLeave={() => setHover(null)}>
      <h2 className="h-sec xl">was passt jetzt</h2>
      <p className="quiet" style={{ margin: '2px 0 4px' }}>
        Maus drüber zeigt die Töne, Klick heftet an{settings.midiOutput ? ' und schickt sie an MIDI-Out' : ''}.
      </p>
      <div className="suggest-scroll">
        {groups.length === 0 && (
          <p className="suggest-empty">Spiel einen Akkord mit drei oder mehr Tönen. Hier stehen dann die nächsten Schritte, Zwischendominanten und Ersatzakkorde.</p>
        )}
        {groups.map((g) => (
          <div key={g.id + animBase}>
            <div className="group-title">{g.title}</div>
            {g.items.map((sug) => {
              const idx = i++
              const cls = ['row']
              if (pinId === sug.id) cls.push('pinned')
              else if (hoverId === sug.id) cls.push('hot')
              return (
                <button
                  type="button"
                  key={sug.id}
                  className={cls.join(' ')}
                  style={{ ['--i' as string]: idx }}
                  onPointerEnter={() => setHover(sug.id)}
                  onFocus={() => setHover(sug.id)}
                  onBlur={() => setHover(null)}
                  onClick={() => click(sug)}
                  aria-pressed={pinId === sug.id}
                >
                  <span className="sym">{label(sug)}</span>
                  <span className="num">{sug.numeral}</span>
                  <span className="hint">{sug.hint}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}
