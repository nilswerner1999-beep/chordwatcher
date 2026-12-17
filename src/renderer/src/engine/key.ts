import { type ChordType, TYPE_BY_ID } from './chordTypes'
import { interval, pc, pcName, spellOnLetter, spellingName, type PC, type Spelling } from './pitch'

export type Mode = 'major' | 'minor'

export interface Key {
  tonic: PC
  mode: Mode
}

export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11]
export const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10]

/** Leitton (harmonisch Moll) gehört in Moll zur Tonart */
export function keyScale(key: Key): number[] {
  return key.mode === 'major' ? MAJOR_SCALE : [...MINOR_SCALE, 11]
}

export function inKey(key: Key, p: PC): boolean {
  return keyScale(key).includes(interval(key.tonic, p))
}

// Vorzeichen der Tonarten: welche Tonika-Schreibweise ist üblich?
const MAJOR_TONIC_FLAT = new Set([5, 10, 3, 8, 1, 6]) // F Bb Eb Ab Db Gb
const MINOR_TONIC_FLAT = new Set([2, 7, 0, 5, 10, 3]) // d g c f bb eb

export function keyPrefersFlats(key: Key): boolean {
  return key.mode === 'major' ? MAJOR_TONIC_FLAT.has(key.tonic) : MINOR_TONIC_FLAT.has(key.tonic)
}

/** Tonika-Schreibweise in tonart-korrekter Notation */
export function tonicSpelling(key: Key): Spelling {
  const flat = keyPrefersFlats(key)
  const names = flat
    ? ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
    : ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  // Gb-Dur statt F#-Dur, eb-Moll statt d#-Moll; Sonderfall Fis-Dur bleibt bei #
  const n = names[key.tonic]
  const letter = 'CDEFGAB'.indexOf(n[0])
  return { letter, acc: n.length === 1 ? 0 : n[1] === '#' ? 1 : -1 }
}

/** Tonleiter mit Buchstaben, z. B. F Major → F G A Bb C D E */
export function scaleSpellings(key: Key): Spelling[] {
  const t = tonicSpelling(key)
  const scale = key.mode === 'major' ? MAJOR_SCALE : MINOR_SCALE
  return scale.map((iv, i) => spellOnLetter(pc(key.tonic + iv), t.letter + i))
}

export function keyName(key: Key, mode: 'sharp' | 'flat' | 'key' = 'sharp'): string {
  const tonic = mode === 'key' ? spellingName(tonicSpelling(key)) : pcName(key.tonic, mode)
  return `${tonic} ${key.mode === 'major' ? 'Major' : 'Minor'}`
}

export const ALL_KEYS: Key[] = [
  ...Array.from({ length: 12 }, (_, i) => ({ tonic: i, mode: 'major' as Mode })),
  ...Array.from({ length: 12 }, (_, i) => ({ tonic: i, mode: 'minor' as Mode }))
]

export const sameKey = (a: Key | null | undefined, b: Key | null | undefined): boolean =>
  !!a && !!b && a.tonic === b.tonic && a.mode === b.mode

export const relativeKey = (k: Key): Key =>
  k.mode === 'major' ? { tonic: pc(k.tonic + 9), mode: 'minor' } : { tonic: pc(k.tonic + 3), mode: 'major' }

export const parallelKey = (k: Key): Key => ({ tonic: k.tonic, mode: k.mode === 'major' ? 'minor' : 'major' })

// ---------------------------------------------------------------------------
// Tonart-Erkennung

// Krumhansl-Kessler-Profile
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

export interface ChordEvent {
  root: PC
  typeId: string
  /** alle Töne des Akkords als PCs */
  pcs: PC[]
  /** Gewicht, typischerweise Dauer in Sekunden */
  weight: number
}

export interface KeyScore {
  key: Key
  score: number
}

export interface KeyEstimate {
  key: Key
  /** 0..1 */
  confidence: number
  ranking: KeyScore[]
}

function pearson(a: number[], b: number[]): number {
  const n = a.length
  const ma = a.reduce((s, v) => s + v, 0) / n
  const mb = b.reduce((s, v) => s + v, 0) / n
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma
    const y = b[i] - mb
    num += x * y
    da += x * x
    db += y * y
  }
  return da === 0 || db === 0 ? 0 : num / Math.sqrt(da * db)
}

const isTonicChord = (key: Key, e: ChordEvent): boolean => {
  if (e.root !== key.tonic) return false
  const fam = TYPE_BY_ID[e.typeId]?.family
  return key.mode === 'major' ? fam === 'major' || fam === 'dominant' : fam === 'minor'
}

const isDominantOf = (key: Key, e: ChordEvent): boolean => {
  const t: ChordType | undefined = TYPE_BY_ID[e.typeId]
  return e.root === pc(key.tonic + 7) && !!t && (t.family === 'dominant' || t.family === 'major')
}

/**
 * Schätzt die Tonart aus einer Akkordfolge (älteste zuerst).
 * Profilabgleich nach Krumhansl-Kessler plus Boni für Tonika-Akkorde und Kadenzen.
 */
export function estimateKey(events: readonly ChordEvent[]): KeyEstimate | null {
  const usable = events.filter((e) => e.weight > 0 && e.pcs.length > 0)
  if (usable.length === 0) return null
  const hist = new Array(12).fill(0)
  let total = 0
  for (const e of usable) {
    for (const p of e.pcs) hist[p] += e.weight * (p === e.root ? 1.6 : 1)
    total += e.weight
  }

  const ranking: KeyScore[] = ALL_KEYS.map((key) => {
    const profile = key.mode === 'major' ? KK_MAJOR : KK_MINOR
    const rotated = profile.map((_, i) => profile[pc(i - key.tonic)])
    let score = pearson(hist, rotated)

    // Tonika-Anteil
    const tonicWeight = usable.filter((e) => isTonicChord(key, e)).reduce((s, e) => s + e.weight, 0)
    score += 0.12 * (tonicWeight / total)
    if (isTonicChord(key, usable[0])) score += 0.05
    if (isTonicChord(key, usable[usable.length - 1])) score += 0.03
    // Dominante → Tonika
    for (let i = 1; i < usable.length; i++) {
      if (isDominantOf(key, usable[i - 1]) && isTonicChord(key, usable[i])) {
        score += 0.06
        break
      }
    }
    // Dominantseptakkord auf der V und ii–V-Verbindungen zeigen auf die Tonika
    const domWeight = usable
      .filter((e) => TYPE_BY_ID[e.typeId]?.family === 'dominant' && e.root === pc(key.tonic + 7))
      .reduce((s, e) => s + e.weight, 0)
    score += 0.08 * (domWeight / total)
    for (let i = 1; i < usable.length; i++) {
      const a = usable[i - 1]
      const b = usable[i]
      const aFam = TYPE_BY_ID[a.typeId]?.family
      if (
        (aFam === 'minor' || aFam === 'halfdim') &&
        a.root === pc(key.tonic + 2) &&
        b.root === pc(key.tonic + 7) &&
        TYPE_BY_ID[b.typeId]?.family === 'dominant'
      ) {
        if ((aFam === 'minor') === (key.mode === 'major')) score += 0.09
        break
      }
    }
    // Leitton-Dur-Dominante spricht für Moll statt der parallelen Durtonart
    if (key.mode === 'minor') {
      const leading = pc(key.tonic + 11)
      if (usable.some((e) => isDominantOf(key, e) && e.pcs.includes(leading))) score += 0.05
    }
    return { key, score }
  }).sort((a, b) => b.score - a.score)

  // Softmax als Sicherheit
  const beta = 14
  const max = ranking[0].score
  const exps = ranking.map((r) => Math.exp(beta * (r.score - max)))
  const sum = exps.reduce((s, v) => s + v, 0)
  return { key: ranking[0].key, confidence: exps[0] / sum, ranking }
}
