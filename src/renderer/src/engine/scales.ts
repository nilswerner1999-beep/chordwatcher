import { type ChordType, TYPE_BY_ID } from './chordTypes'
import { type Key, keyScale } from './key'
import { type NumeralInfo } from './numerals'
import { interval, pc, type PC } from './pitch'

export interface ScaleFormula {
  name: string
  steps: number[]
}

export const SCALES: ScaleFormula[] = [
  { name: 'Ionian', steps: [0, 2, 4, 5, 7, 9, 11] },
  { name: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10] },
  { name: 'Phrygian', steps: [0, 1, 3, 5, 7, 8, 10] },
  { name: 'Lydian', steps: [0, 2, 4, 6, 7, 9, 11] },
  { name: 'Mixolydian', steps: [0, 2, 4, 5, 7, 9, 10] },
  { name: 'Aeolian', steps: [0, 2, 3, 5, 7, 8, 10] },
  { name: 'Locrian', steps: [0, 1, 3, 5, 6, 8, 10] },
  { name: 'Melodic Minor', steps: [0, 2, 3, 5, 7, 9, 11] },
  { name: 'Harmonic Minor', steps: [0, 2, 3, 5, 7, 8, 11] },
  { name: 'Phrygian Dominant', steps: [0, 1, 4, 5, 7, 8, 10] },
  { name: 'Mixolydian b13', steps: [0, 2, 4, 5, 7, 8, 10] },
  { name: 'Lydian Dominant', steps: [0, 2, 4, 6, 7, 9, 10] },
  { name: 'Altered', steps: [0, 1, 3, 4, 6, 8, 10] },
  { name: 'Locrian #2', steps: [0, 2, 3, 5, 6, 8, 10] },
  { name: 'Lydian Augmented', steps: [0, 2, 4, 6, 8, 9, 11] },
  { name: 'Half-Whole Diminished', steps: [0, 1, 3, 4, 6, 7, 9, 10] },
  { name: 'Whole-Half Diminished', steps: [0, 2, 3, 5, 6, 8, 9, 11] },
  { name: 'Whole Tone', steps: [0, 2, 4, 6, 8, 10] }
]

const byName = (n: string) => SCALES.find((s) => s.name === n)!

export interface ChordScale {
  name: string
  root: PC
  pcs: PC[]
  steps: number[]
}

/**
 * Passende Skala zum Akkord. Grundregel: Spannungstöne so wählen, dass sie in der Tonart liegen;
 * Sonderfälle (verminderte, übermäßige, alterierte Akkorde, Tritonus-Ersatz) nach Jazz-Praxis.
 */
export function chordScale(root: PC, typeOrId: ChordType | string, key: Key | null, info?: NumeralInfo): ChordScale {
  const type = typeof typeOrId === 'string' ? TYPE_BY_ID[typeOrId] : typeOrId
  const make = (name: string, steps?: number[]): ChordScale => {
    const s = steps ?? byName(name).steps
    return { name, root, steps: s, pcs: s.map((x) => pc(root + x)) }
  }
  const inScale = (iv: number) => (key ? keyScale(key).includes(interval(key.tonic, pc(root + iv))) : false)

  switch (type.id) {
    case 'dim7':
      return make('Whole-Half Diminished')
    case 'aug':
    case '7#5':
    case '7b5':
      return make('Whole Tone')
    case 'maj7#5':
      return make('Lydian Augmented')
    case 'mmaj7':
      return make('Melodic Minor')
    case '7#9':
      return make('Altered')
    case '7#11':
      return make('Lydian Dominant')
    case '7b13':
      return make('Mixolydian b13')
    case 'maj7#11':
      return make('Lydian')
    case '7b9':
      return make(inScale(8) ? 'Phrygian Dominant' : 'Half-Whole Diminished')
  }
  if (info && (info.category === 'subV' || (info.category === 'borrowed' && info.base === '♭VII' && type.family === 'dominant'))) {
    return make('Lydian Dominant')
  }

  const fam = type.family
  const has = new Set(type.tones.filter((iv) => type.required.includes(iv) || iv === 7))
  const steps = new Set<number>([0])
  const pick = (options: number[], fallback: number) => options.find(inScale) ?? fallback

  // Terz
  if (has.has(3) && fam !== 'dominant') steps.add(3)
  else if (has.has(4)) steps.add(4)
  else if (fam === 'minor' || fam === 'halfdim' || fam === 'diminished') steps.add(3)
  else steps.add(pick([4, 3], 4))

  // Quinte
  if (fam === 'halfdim' || fam === 'diminished') steps.add(6)
  else steps.add(7)

  // None
  if (fam === 'major' || fam === 'augmented') steps.add(2)
  else if (fam === 'halfdim') steps.add(pick([2, 1], 1))
  else if (type.id === '7#9') steps.add(3)
  else steps.add(pick([2, 1], 2))

  // Quarte / Undezime
  if (has.has(5)) steps.add(5)
  else if (fam === 'minor' || fam === 'halfdim' || fam === 'diminished') steps.add(5)
  else if (fam === 'major' || fam === 'dominant' || fam === 'sus') steps.add(inScale(5) ? 5 : inScale(6) ? 6 : fam === 'major' ? 6 : 5)
  else steps.add(5)

  // Sexte / Tredezime
  if (has.has(9)) steps.add(9)
  else if (fam === 'halfdim' || fam === 'diminished') steps.add(8)
  else if (fam === 'major') steps.add(9)
  else steps.add(pick([9, 8], 9))

  // Septime
  if (has.has(10)) steps.add(10)
  else if (has.has(11)) steps.add(11)
  else if (fam === 'minor') steps.add(pick([10, 11], 10))
  else if (fam === 'diminished') steps.add(pick([10, 9], 10))
  else steps.add(pick([11, 10], fam === 'sus' || fam === 'dominant' ? 10 : 11))

  const sorted = [...steps].sort((a, b) => a - b)
  const match = SCALES.find((s) => s.steps.length === sorted.length && s.steps.every((x, i) => x === sorted[i]))
  return make(match ? match.name : 'Skala', sorted)
}
