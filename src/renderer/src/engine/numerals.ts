import { type ChordType, isMinorish, TYPE_BY_ID } from './chordTypes'
import { type Key, keyName, keyScale, parallelKey } from './key'
import { interval, pc, type PC } from './pitch'

export type HarmonicFunction = 'tonic' | 'subdominant' | 'dominant' | 'chromatic'
export type Category = 'diatonic' | 'secondary' | 'leading' | 'subV' | 'borrowed' | 'chromatic'

export interface NumeralInfo {
  /** komplette Stufe, z. B. 'ii7', 'V7/ii', '♭VII7', 'subV7/ii' */
  numeral: string
  /** Stufe ohne Qualität, für Mustererkennung: 'ii', 'V/ii', '♭VII' */
  base: string
  /** Abstand des Grundtons von der Tonika in Halbtönen */
  degree: number
  /** Buchstabenstufe 0..6 über dem Tonika-Buchstaben (für tonart-korrekte Schreibweise) */
  letterDegree: number
  func: HarmonicFunction
  category: Category
  /** Zielstufe (Halbtöne über Tonika) bei Zwischendominante, Leittonakkord, Tritonus-Ersatz */
  target?: number
  targetBase?: string
  /** deutsches Etikett für den Sticker */
  label: string
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const FLAT = '♭'

// Halbtöne über Tonika → [Buchstabenstufe, Vorzeichen]
const MAJOR_TABLE: [number, string][] = [
  [0, ''], [1, FLAT], [1, ''], [2, FLAT], [2, ''], [3, ''], [4, FLAT], [4, ''], [5, FLAT], [5, ''], [6, FLAT], [6, '']
]
const MINOR_TABLE: [number, string][] = [
  [0, ''], [1, FLAT], [1, ''], [2, ''], [2, '#'], [3, ''], [4, FLAT], [4, ''], [5, ''], [5, '#'], [6, ''], [6, '#']
]

const isDimLike = (t: ChordType) => t.family === 'diminished' || t.family === 'halfdim'

export function degreeOf(rel: number, mode: Key['mode'], type: ChordType): [number, string] {
  if (rel === 6 && isDimLike(type)) return [3, '#'] // #iv°7
  if (mode === 'minor' && rel === 11 && isDimLike(type)) return [6, ''] // vii° auf dem Leitton
  return (mode === 'major' ? MAJOR_TABLE : MINOR_TABLE)[rel]
}

export function roman(rel: number, mode: Key['mode'], type: ChordType): string {
  const [deg, acc] = degreeOf(rel, mode, type)
  const r = ROMAN[deg]
  return acc + (isMinorish(type.family) ? r.toLowerCase() : r)
}

export function numeralSuffix(type: ChordType): string {
  switch (type.id) {
    case 'maj':
    case 'min':
      return ''
    case 'dim':
      return '°'
    case 'aug':
      return '+'
    case 'm6':
      return '6'
    case 'm69':
      return '6/9'
    case 'm7':
    case 'm9':
    case 'm11':
    case 'm13':
      return type.suffix.slice(1)
    case 'm7b5':
      return 'ø7'
    case 'dim7':
      return '°7'
    case 'mmaj7':
      return '(maj7)'
    case 'madd9':
      return 'add9'
    case '7#5':
      return '+7'
    case 'maj7#5':
      return '+maj7'
    default:
      return type.suffix
  }
}

const FUNC_LABEL: Record<HarmonicFunction, string> = {
  tonic: 'tonika',
  subdominant: 'subdominante',
  dominant: 'dominante',
  chromatic: 'tonartfremd'
}

export const functionName = (f: HarmonicFunction): string => FUNC_LABEL[f]

function diatonicFunction(mode: Key['mode'], rel: number): HarmonicFunction {
  if (mode === 'major') {
    if (rel === 0 || rel === 4 || rel === 9) return 'tonic'
    if (rel === 2 || rel === 5) return 'subdominant'
    return 'dominant'
  }
  if (rel === 0 || rel === 3) return 'tonic'
  if (rel === 2 || rel === 5 || rel === 8) return 'subdominant'
  return 'dominant'
}

/** Diatonische Dreiklänge der Tonart: Halbtöne über Tonika → Familie */
export function diatonicTriads(key: Key): { rel: number; minor: boolean; dim: boolean }[] {
  if (key.mode === 'major') {
    return [
      { rel: 0, minor: false, dim: false },
      { rel: 2, minor: true, dim: false },
      { rel: 4, minor: true, dim: false },
      { rel: 5, minor: false, dim: false },
      { rel: 7, minor: false, dim: false },
      { rel: 9, minor: true, dim: false },
      { rel: 11, minor: true, dim: true }
    ]
  }
  return [
    { rel: 0, minor: true, dim: false },
    { rel: 2, minor: true, dim: true },
    { rel: 3, minor: false, dim: false },
    { rel: 5, minor: true, dim: false },
    { rel: 7, minor: false, dim: false },
    { rel: 8, minor: false, dim: false },
    { rel: 10, minor: false, dim: false }
  ]
}

/** Stufe eines diatonischen Ziels (für '/ii'-Schreibweise), nur Dur- und Moll-Dreiklänge */
function targetBase(key: Key, rel: number, allowTonic = false): string | null {
  if (rel === 0 && !allowTonic) return null
  const t = diatonicTriads(key).find((d) => d.rel === rel)
  if (!t || t.dim) return null
  const [deg] = (key.mode === 'major' ? MAJOR_TABLE : MINOR_TABLE)[rel]
  return t.minor ? ROMAN[deg].toLowerCase() : ROMAN[deg]
}

const isDominantLike = (t: ChordType) => t.family === 'dominant' || t.id === 'maj'
const isDominant7 = (t: ChordType) => t.family === 'dominant'

interface Borrow {
  rel: number
  families: ChordType['family'][]
  dominantOnly?: boolean
  func: HarmonicFunction
  base: string
}

// Moll-Entlehnungen in Dur
const BORROW_IN_MAJOR: Borrow[] = [
  { rel: 5, families: ['minor'], func: 'subdominant', base: 'iv' },
  { rel: 8, families: ['major'], func: 'subdominant', base: '♭VI' },
  { rel: 10, families: ['major'], func: 'subdominant', base: '♭VII' },
  { rel: 10, families: ['dominant'], func: 'dominant', base: '♭VII' },
  { rel: 3, families: ['major'], func: 'tonic', base: '♭III' },
  { rel: 0, families: ['minor'], func: 'tonic', base: 'i' },
  { rel: 2, families: ['halfdim', 'diminished'], func: 'subdominant', base: 'ii' },
  { rel: 7, families: ['minor'], func: 'dominant', base: 'v' },
  { rel: 1, families: ['major'], func: 'subdominant', base: '♭II' }
]

// Dur- und Dorisch-Entlehnungen in Moll
const BORROW_IN_MINOR: Borrow[] = [
  { rel: 5, families: ['major', 'dominant'], func: 'subdominant', base: 'IV' },
  { rel: 0, families: ['major'], func: 'tonic', base: 'I' },
  { rel: 2, families: ['minor'], func: 'subdominant', base: 'ii' },
  { rel: 9, families: ['halfdim', 'diminished'], func: 'subdominant', base: '#vi' },
  { rel: 1, families: ['major'], func: 'subdominant', base: '♭II' }
]

function chordPcs(root: PC, type: ChordType): PC[] {
  const ivs = new Set([...type.required, ...(type.tones.includes(7) ? [7] : [])])
  return [...ivs].map((iv) => pc(root + iv))
}

/**
 * Stufe und Funktion eines Akkords in einer Tonart.
 * `pcs` sind die tatsächlich gegriffenen Töne (für den Diatonik-Check); ohne Angabe die Kerntöne der Schablone.
 */
export function analyzeNumeral(root: PC, typeOrId: ChordType | string, key: Key, pcs?: PC[]): NumeralInfo {
  const type = typeof typeOrId === 'string' ? TYPE_BY_ID[typeOrId] : typeOrId
  const rel = interval(key.tonic, root)
  const scale = keyScale(key)
  const tones = pcs && pcs.length ? pcs : chordPcs(root, type)
  const diatonic = tones.every((p) => scale.includes(interval(key.tonic, p)))
  const suffix = numeralSuffix(type)
  const [deg] = degreeOf(rel, key.mode, type)

  if (diatonic) {
    const func = diatonicFunction(key.mode, rel)
    return {
      numeral: roman(rel, key.mode, type) + suffix,
      base: roman(rel, key.mode, type) + (isDimLike(type) ? '°' : ''),
      degree: rel,
      letterDegree: deg,
      func,
      category: 'diatonic',
      label: FUNC_LABEL[func]
    }
  }

  // Entlehnungen aus der gleichnamigen Tonart
  const borrows = key.mode === 'major' ? BORROW_IN_MAJOR : BORROW_IN_MINOR
  const b = borrows.find((x) => x.rel === rel && x.families.includes(type.family))
  if (b) {
    const parallel = parallelKey(key)
    return {
      numeral: b.base + suffix,
      base: isDimLike(type) ? b.base + '°' : b.base,
      degree: rel,
      letterDegree: deg,
      func: b.func,
      category: 'borrowed',
      label: `geliehen aus ${keyName(parallel)}`
    }
  }

  // Zwischendominante: Grundton eine Quinte über einem diatonischen Dur- oder Moll-Akkord
  if (isDominantLike(type)) {
    const target = pc(rel - 7)
    const tb = targetBase(key, target)
    if (tb) {
      const targetDeg = (key.mode === 'major' ? MAJOR_TABLE : MINOR_TABLE)[target][0]
      return {
        numeral: `V${suffix}/${tb}`,
        base: `V/${tb}`,
        degree: rel,
        letterDegree: (targetDeg + 4) % 7,
        func: 'dominant',
        category: 'secondary',
        target,
        targetBase: tb,
        label: 'zwischendominante'
      }
    }
  }

  // Leittonakkord: vermindert, Halbton unter einem diatonischen Ziel
  if (isDimLike(type)) {
    const target = pc(rel + 1)
    const tb = targetBase(key, target, true)
    if (tb) {
      const targetDeg = (key.mode === 'major' ? MAJOR_TABLE : MINOR_TABLE)[target][0]
      return {
        numeral: `vii${suffix}/${tb}`,
        base: `vii°/${tb}`,
        degree: rel,
        letterDegree: (targetDeg + 6) % 7,
        func: 'dominant',
        category: 'leading',
        target,
        targetBase: tb,
        label: 'leittonakkord'
      }
    }
  }

  // Tritonus-Ersatz: Dominante einen Halbton über dem Ziel
  if (isDominant7(type)) {
    const target = pc(rel - 1)
    const tb = targetBase(key, target, true)
    if (tb) {
      const targetDeg = (key.mode === 'major' ? MAJOR_TABLE : MINOR_TABLE)[target][0]
      const isTonic = target === 0
      return {
        numeral: `subV${suffix}${isTonic ? '' : '/' + tb}`,
        base: isTonic ? 'subV' : `subV/${tb}`,
        degree: rel,
        letterDegree: (targetDeg + 1) % 7,
        func: 'dominant',
        category: 'subV',
        target,
        targetBase: tb,
        label: 'tritonus-ersatz'
      }
    }
  }

  return {
    numeral: roman(rel, key.mode, type) + suffix,
    base: roman(rel, key.mode, type),
    degree: rel,
    letterDegree: deg,
    func: 'chromatic',
    category: 'chromatic',
    label: FUNC_LABEL.chromatic
  }
}
