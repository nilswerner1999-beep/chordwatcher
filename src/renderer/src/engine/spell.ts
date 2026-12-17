import { type ChordType, intervalLabel, labelDegree, TYPE_BY_ID } from './chordTypes'
import { type Key, inKey, keyPrefersFlats, scaleSpellings, tonicSpelling } from './key'
import { analyzeNumeral, type NumeralInfo } from './numerals'
import { interval, pc, pcName, simpleSpelling, spellingName, spellOnLetter, type PC, type Spelling, type SpellMode } from './pitch'

export interface SpelledChord {
  symbol: string
  root: string
  suffix: string
  bass: string | null
  /** PC → Name des Akkordtons in dieser Schreibweise */
  tones: Map<PC, string>
}

/** Name eines einzelnen Tons, unabhängig vom Akkord */
export function spellPc(p: PC, mode: SpellMode, key: Key | null): string {
  if (mode !== 'key' || !key) return pcName(p, mode === 'flat' ? 'flat' : 'sharp')
  const rel = interval(key.tonic, p)
  const scale = key.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]
  const idx = scale.indexOf(rel)
  if (idx >= 0) return spellingName(scaleSpellings(key)[idx])
  if (key.mode === 'minor' && rel === 11) return spellingName(spellOnLetter(p, tonicSpelling(key).letter + 6))
  return pcName(p, keyPrefersFlats(key) || key.mode === 'minor' ? 'flat' : 'sharp')
}

export function rootSpelling(root: PC, mode: SpellMode, key: Key | null, info?: NumeralInfo): Spelling {
  if (mode !== 'key' || !key) return simpleSpelling(root, mode === 'flat' ? 'flat' : 'sharp')
  const t = tonicSpelling(key)
  if (info) {
    const s = spellOnLetter(root, t.letter + info.letterDegree)
    if (Math.abs(s.acc) <= 1) return s
  }
  const name = spellPc(root, mode, key)
  return { letter: 'CDEFGAB'.indexOf(name[0]), acc: name.length === 1 ? 0 : name[1] === '#' ? 1 : -(name.length - 1) }
}

/** Akkordsymbol und Tonnamen in der gewählten Schreibweise */
export function spellChord(
  root: PC,
  typeOrId: ChordType | string,
  bass: PC | null,
  mode: SpellMode,
  key: Key | null,
  info?: NumeralInfo
): SpelledChord {
  const type = typeof typeOrId === 'string' ? TYPE_BY_ID[typeOrId] : typeOrId
  const numeral = info ?? (key && mode === 'key' ? analyzeNumeral(root, type, key) : undefined)
  const rs = rootSpelling(root, mode, key, numeral)
  const tones = new Map<PC, string>()
  for (const iv of type.tones) {
    const p = pc(root + iv)
    if (mode === 'key' && key) {
      const deg = labelDegree(intervalLabel(type, iv))
      tones.set(p, spellingName(spellOnLetter(p, rs.letter + ((deg - 1) % 7))))
    } else {
      tones.set(p, pcName(p, mode === 'flat' ? 'flat' : 'sharp'))
    }
  }
  const rootName = spellingName(rs)
  tones.set(root, rootName)
  let bassName: string | null = null
  if (bass !== null && bass !== root) bassName = tones.get(bass) ?? spellPc(bass, mode, key)
  return {
    symbol: rootName + type.suffix + (bassName ? '/' + bassName : ''),
    root: rootName,
    suffix: type.suffix,
    bass: bassName,
    tones
  }
}

/** Kurzform: nur das Symbol */
export function chordName(root: PC, typeId: string, mode: SpellMode, key: Key | null, bass: PC | null = null): string {
  return spellChord(root, typeId, bass, mode, key).symbol
}

/** Ist ein Ton diatonisch? (für Skalen-Overlay, Hinweise) */
export const diatonic = (p: PC, key: Key | null): boolean => (key ? inKey(key, p) : true)
