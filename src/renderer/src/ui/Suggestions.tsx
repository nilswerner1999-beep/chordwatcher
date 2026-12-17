import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { canonicalTones, chordName, type Extension, keyName, parallelKey, spellPc, type Suggestion, suggestionChords, TYPE_BY_ID, voiceLead } from '@/engine'
import { extensionPreview, previewFor, suggestionPreview } from '@/preview'
import { effectiveKey, midi, useStore } from '@/state/store'
import { GripCard } from './GripCard'

export function Suggestions() {
  const { groups, extensions, hoverId, pinId, settings, stage } = useStore(
    useShallow((s) => ({
      groups: s.groups,
      extensions: s.extensions,
      hoverId: s.hoverId,
      pinId: s.pinId,
      settings: s.settings,
      stage: s.stage
    }))
  )
  const key = useStore((s) => effectiveKey(s))
  const setHover = useStore((s) => s.setHover)
  const togglePin = useStore((s) => s.togglePin)
  const showToast = useStore((s) => s.showToast)
  const spelling = settings.spelling

  const byId = (id: string) => groups.find((g) => g.id === id)?.items ?? []
  const next = byId('next')
  // je Abschnitt höchstens vier Zeilen, damit die Liste ruhig bleibt
  const tension = [...byId('secondary').slice(0, 2), ...byId('tritone').slice(0, 1), ...byId('iiV').slice(0, 1)]
  const other = [...byId('borrowed').slice(0, 3), ...byId('passing').slice(0, 1)]

  const nameOf = (s: Suggestion) =>
    suggestionChords(s)
      .map((c) => chordName(c.root, c.typeId, spelling, key))
      .join(' – ')

  const sendOut = (notesList: number[][], label: string) => {
    if (!settings.midiOutput) return
    notesList.forEach((notes, i) => setTimeout(() => midi.send(notes, 850), i * 900))
    showToast(`${label} an MIDI-Out geschickt`)
  }

  const clickSuggestion = (s: Suggestion) => {
    togglePin(s.id)
    if (!settings.midiOutput) return
    let from = stage.notes
    const voicings = suggestionChords(s).map((c) => {
      const vl = voiceLead(from, canonicalTones(c.root, TYPE_BY_ID[c.typeId]))
      from = vl.notes
      return vl.notes
    })
    sendOut(voicings, nameOf(s))
  }
  const clickExtension = (e: Extension) => {
    togglePin(e.id)
    const p = extensionPreview(e, stage.notes, spelling, key)
    sendOut([p.notes], p.name)
  }

  // Griff-Karte: Maus oder Angeheftetes, sonst Tipp für den nächsten Akkord
  const focusId = hoverId ?? pinId
  const preview = useMemo(
    () => previewFor(focusId, groups, extensions, stage.notes, spelling, key),
    [focusId, groups, extensions, stage.notes, spelling, key]
  )
  const tip = useMemo(
    () => (!preview && next[0] && stage.view.chord ? suggestionPreview(next[0], stage.notes, spelling, key) : null),
    [preview, next, stage.notes, stage.view.chord, spelling, key]
  )

  const props = (id: string) => ({
    onPointerEnter: () => setHover(id),
    onFocus: () => setHover(id),
    onBlur: () => setHover(null),
    'aria-pressed': pinId === id,
    className: pinId === id ? 'pinned' : hoverId === id ? 'hot' : ''
  })

  const borrowedFrom = key ? keyName(parallelKey(key), spelling) : ''
  let i = 0
  const anim = stage.view.symbol

  return (
    <section className="suggest" aria-label="Vorschläge" onPointerLeave={() => setHover(null)}>
      <div className="suggest-top">
        <h2 className="h-sec xl">was passt jetzt</h2>
        {pinId && (
          <button type="button" className="unpin" onClick={() => togglePin(pinId)}>
            lösen
          </button>
        )}
      </div>
      <div className="suggest-scroll" key={anim}>
        {groups.length === 0 && (
          <p className="suggest-empty">Spiel einen Akkord mit drei oder mehr Tönen. Hier stehen dann der nächste Akkord, mehr Farbe und Ersatzakkorde.</p>
        )}

        {next.length > 0 && (
          <>
            <div className="s-head">nächster akkord</div>
            <div className="cards">
              {next.map((s) => {
                const p = props(s.id)
                return (
                  <button type="button" key={s.id} {...p} className={`card ${p.className}`} style={{ ['--i' as string]: i++ }} onClick={() => clickSuggestion(s)}>
                    <b>{nameOf(s)}</b>
                    <span className="card-num">{s.numeral}</span>
                    <small>{s.hint}</small>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {extensions.length > 0 && (
          <>
            <div className="s-head">
              mehr farbe <span>ein ton dazu</span>
            </div>
            <div className="chips">
              {extensions.map((e) => {
                const p = props(e.id)
                const pv = extensionPreview(e, stage.notes, spelling, key)
                return (
                  <button type="button" key={e.id} {...p} className={`chip ${p.className}`} style={{ ['--i' as string]: i++ }} onClick={() => clickExtension(e)}>
                    <b>{pv.name}</b>
                    <span>
                      +{spellPc(e.add, spelling, key)} · {e.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {tension.length > 0 && (
          <>
            <div className="s-head">
              mit spannung <span>dominanten und umwege</span>
            </div>
            {tension.map((s) => {
              const p = props(s.id)
              return (
                <button type="button" key={s.id} {...p} className={`srow ${p.className}`} style={{ ['--i' as string]: i++ }} onClick={() => clickSuggestion(s)}>
                  <b>{nameOf(s)}</b>
                  <span className="srow-tag">{s.tag}</span>
                </button>
              )
            })}
          </>
        )}

        {other.length > 0 && (
          <>
            <div className="s-head">
              andere farbe <span>aus {borrowedFrom}, durchgänge</span>
            </div>
            {other.map((s) => {
              const p = props(s.id)
              return (
                <button type="button" key={s.id} {...p} className={`srow ${p.className}`} style={{ ['--i' as string]: i++ }} onClick={() => clickSuggestion(s)}>
                  <b>{nameOf(s)}</b>
                  <span className="srow-tag">{s.tag}</span>
                </button>
              )
            })}
          </>
        )}
      </div>
      <GripCard preview={preview ?? tip} idle={!preview} spelling={spelling} keyObj={key} current={stage.notes} />
    </section>
  )
}
