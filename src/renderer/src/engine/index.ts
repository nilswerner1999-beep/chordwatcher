export * from './pitch'
export * from './chordTypes'
export * from './detect'
export * from './key'
export * from './numerals'
export * from './spell'
export * from './suggest'
export * from './voicing'
export * from './scales'
export * from './patterns'
export * from './extend'
export * from './fingering'
export * from './parse'
export * from './voicings'
export * from './explain'
export * from './clashes'
export * from './modulation'

import { type Chord, chordTones, detect, type Detection, INVERSION_TEXT, type ToneInfo } from './detect'
import { type Key } from './key'
import { analyzeNumeral, type NumeralInfo } from './numerals'
import { type PC, type SpellMode } from './pitch'
import { spellChord, spellPc, type SpelledChord } from './spell'

export interface NamedTone extends ToneInfo {
  name: string
}

export interface ChordView {
  kind: Detection['kind']
  /** Hauptanzeige, z. B. 'Dm7', 'C5', 'C·E', 'D' */
  symbol: string
  /** Bausteine für die große Anzeige */
  rootName: string
  suffix: string
  bassName: string | null
  chord: Chord | null
  numeral: NumeralInfo | null
  tones: NamedTone[]
  inversion: string
  alternatives: string[]
  /** Untertitel für Zwei- und Einklänge */
  caption: string
  pcs: PC[]
}

export const EMPTY_VIEW: ChordView = {
  kind: 'none',
  symbol: '',
  rootName: '',
  suffix: '',
  bassName: null,
  chord: null,
  numeral: null,
  tones: [],
  inversion: '',
  alternatives: [],
  caption: '',
  pcs: []
}

/** Alles, was die Bühne zu einem Notensatz anzeigen muss */
export function describe(notes: readonly number[], key: Key | null, spelling: SpellMode): ChordView {
  const d = detect(notes)
  if (d.kind === 'none') return EMPTY_VIEW
  if (d.kind === 'single') {
    const name = spellPc(d.note, spelling, key)
    return { ...EMPTY_VIEW, kind: 'single', symbol: name, rootName: name, caption: 'einzelton', pcs: [d.note] }
  }
  if (d.kind === 'dyad') {
    const low = spellPc(d.dyad.low, spelling, key)
    const high = spellPc(d.dyad.high, spelling, key)
    const power = d.dyad.semitones === 7
    return {
      ...EMPTY_VIEW,
      kind: 'dyad',
      symbol: power ? `${low}5` : `${low}·${high}`,
      rootName: low,
      suffix: power ? '5' : '',
      caption: power ? 'quinte, powerchord' : d.dyad.name.toLowerCase(),
      pcs: [d.dyad.low, d.dyad.high]
    }
  }
  return viewOfChord(d.best, d.alternatives, key, spelling)
}

export function viewOfChord(chord: Chord, alternatives: Chord[], key: Key | null, spelling: SpellMode): ChordView {
  const numeral = key ? analyzeNumeral(chord.root, chord.type, key, chord.pcs) : null
  const spelled: SpelledChord = spellChord(chord.root, chord.type, chord.bass, spelling, key, numeral ?? undefined)
  const tones = chordTones(chord).map((t) => ({ ...t, name: spelled.tones.get(t.pc) ?? spellPc(t.pc, spelling, key) }))
  const inversion =
    chord.inversion === 'root'
      ? 'Grundstellung'
      : chord.inversion === 'slash'
        ? `${spelled.bass} im Bass`
        : `${INVERSION_TEXT[chord.inversion]}, Bass ${spelled.bass}`
  return {
    kind: 'chord',
    symbol: spelled.symbol,
    rootName: spelled.root,
    suffix: spelled.suffix,
    bassName: spelled.bass,
    chord,
    numeral,
    tones,
    inversion: chord.inversion === 'root' ? `Grundstellung, Bass ${spelled.root}` : inversion,
    alternatives: alternatives.map((a) => {
      const n = key ? analyzeNumeral(a.root, a.type, key, a.pcs) : undefined
      return spellChord(a.root, a.type, a.bass, spelling, key, n).symbol
    }),
    caption: chord.type.name,
    pcs: chord.pcs
  }
}
