import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { chordScale, findClashes, intervalLabel, keyName, midiName, type NamedTone, pc, spellPc } from '@/engine'
import { effectiveKey, releaseAll, useStore } from '@/state/store'
import { ExtrudedChord } from './ExtrudedChord'

const ROLE_TEXT: Record<string, string> = {
  '1': 'grundton',
  b3: 'kleine terz',
  '3': 'große terz',
  '2': 'sekunde',
  '4': 'quarte',
  '5': 'quinte',
  b5: 'verminderte quinte',
  '#5': 'übermäßige quinte',
  b7: 'kleine septime',
  '7': 'große septime',
  bb7: 'verminderte septime',
  '6': 'sexte',
  '9': 'none',
  b9: 'kleine none',
  '#9': 'übermäßige none',
  '11': 'undezime',
  '#11': 'übermäßige undezime',
  '13': 'tredezime',
  b13: 'kleine tredezime'
}

export const roleSwatch = (role: NamedTone['role']): string => `var(--pat-${role})`

function Crops() {
  const mark = <path d="M9 0v18M0 9h18" />
  return (
    <>
      <svg className="crop tl" viewBox="0 0 18 18" aria-hidden="true">{mark}</svg>
      <svg className="crop tr" viewBox="0 0 18 18" aria-hidden="true">{mark}</svg>
      <svg className="crop bl" viewBox="0 0 18 18" aria-hidden="true">{mark}</svg>
      <svg className="crop br" viewBox="0 0 18 18" aria-hidden="true">{mark}</svg>
    </>
  )
}

export function Stage() {
  const { stage, settings, pedal, sustained, held } = useStore(
    useShallow((s) => ({ stage: s.stage, settings: s.settings, pedal: s.pedal, sustained: s.sustained, held: s.held }))
  )
  const key = useStore((s) => effectiveKey(s))
  const pinId = useStore((s) => s.pinId)
  const togglePin = useStore((s) => s.togglePin)
  const { view, active, notes, melody } = stage
  const spelling = settings.spelling

  const noteText = notes.map((n) => midiName(n, spelling === 'flat' ? 'flat' : 'sharp')).join(' · ')
  const animKey = view.symbol + (view.numeral?.numeral ?? '')

  const scale = useMemo(() => {
    if (!settings.showScale || !view.chord) return null
    const s = chordScale(view.chord.root, view.chord.type, key, view.numeral ?? undefined)
    return `${spellPc(s.root, spelling, key)} ${s.name}`
  }, [settings.showScale, view, key, spelling])

  const melodyInfo = useMemo(() => {
    if (!melody.length || !view.chord) return null
    const top = Math.max(...melody)
    const iv = pc(top - view.chord.root)
    const label = view.chord.type.tones.includes(iv) ? intervalLabel(view.chord.type, iv) : intervalLabel(view.chord.type, iv)
    const inChord = view.chord.pcs.includes(pc(top))
    return { name: midiName(top, spelling === 'flat' ? 'flat' : 'sharp'), label, inChord }
  }, [melody, view, spelling])

  const clashes = useMemo(() => {
    if (!settings.showClashes || !view.chord || !active) return []
    return findClashes(notes, view.chord.root, view.chord.type, (n) => midiName(n, spelling === 'flat' ? 'flat' : 'sharp')).slice(0, 2)
  }, [settings.showClashes, view, active, notes, spelling])

  const empty = view.kind === 'none'
  const heading = empty ? 'spiel einen akkord' : active ? 'gerade gegriffen' : 'zuletzt gegriffen'

  return (
    <section className="sheet stage" aria-label="Aktueller Akkord" aria-live="polite">
      <Crops />
      <div className="stage-head">
        <h2 className="h-sec md">{heading}</h2>
        <div className="stage-notes">
          {pedal && <span className="badge">pedal{sustained.length ? ` · ${sustained.length}` : ''}</span>}
          <span>{noteText}</span>
          {view.kind === 'chord' && notes.length > 0 && (
            <button
              type="button"
              className={`release-btn ${pinId === 'stage' ? 'on' : ''}`}
              onClick={() => togglePin('stage')}
              aria-pressed={pinId === 'stage'}
              title="Zeigt andere Griffe für diesen Akkord: Umkehrungen, Drop 2, Shell, Rootless"
            >
              andere griffe
            </button>
          )}
          {(held.length > 0 || sustained.length > 0) && (
            <button type="button" className="release-btn" onClick={releaseAll} title="Alle gehaltenen Töne lösen, z. B. wenn ein Ton hängt">
              töne lösen
            </button>
          )}
        </div>
      </div>

      {empty ? (
        <div className="stage-body">
          <ExtrudedChord rootName="spiel" suffix="" bassName={null} active={false} word label="spiel" />
          <div className="stage-side">
            <p className="empty-hint">
              MIDI-Keyboard anstecken und losspielen oder auf die Tasten unten klicken. <span className="kbd">⇧</span> + Klick hält einen Ton fest.
            </p>
          </div>
        </div>
      ) : (
        <div className="stage-body">
          <ExtrudedChord
            rootName={view.rootName}
            suffix={view.kind === 'dyad' && view.suffix !== '5' ? view.symbol.slice(view.rootName.length) : view.suffix}
            bassName={view.bassName}
            active={active}
            animKey={animKey}
            label={view.symbol}
          />
          <div className="stage-side">
            {view.numeral ? (
              <span className="sticker anim" key={animKey}>
                <b>{view.numeral.numeral}</b>
                <span>{view.numeral.label}</span>
              </span>
            ) : (
              <span className="sticker anim" key={animKey}>
                <span>{view.caption}</span>
              </span>
            )}
            {view.kind === 'chord' && <span className="side-line">{view.inversion}</span>}
            {view.kind === 'chord' && <span className="side-line small">{view.caption}</span>}
            {view.alternatives.length > 0 && (
              <span className="side-line small">
                auch lesbar als <b>{view.alternatives.slice(0, 2).join(', ')}</b>
              </span>
            )}
            {melodyInfo && (
              <span className="melody-chip">
                melodie {melodyInfo.name} = <b>{melodyInfo.label}</b>
                {melodyInfo.inChord ? ' (akkordton)' : ''}
              </span>
            )}
            {clashes.map((c) => (
              <span className="clash-line" key={c.note + ':' + c.against}>
                <b>{c.kind === 'mud' ? 'matschig:' : 'reibung:'}</b> {c.text}. {c.fix[0].toUpperCase() + c.fix.slice(1)}.
              </span>
            ))}
            {scale && <span className="side-line small">skala: {scale}</span>}
            {key && <span className="side-line small">in {keyName(key, spelling)}</span>}
          </div>
        </div>
      )}

      <div className="pills">
        {view.tones.map((t, i) => (
          <span className="ipill" key={animKey + t.label} style={{ ['--i' as string]: i }}>
            <span className="sw" style={{ background: roleSwatch(t.role) }} />
            <b>{t.label}</b>
            {t.name}
            <small>{ROLE_TEXT[t.label] ?? ''}</small>
          </span>
        ))}
      </div>
    </section>
  )
}
