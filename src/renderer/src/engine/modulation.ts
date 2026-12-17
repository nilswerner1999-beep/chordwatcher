import { TYPE_BY_ID } from './chordTypes'
import { ALL_KEYS, type Key, keyScale, relativeKey, sameKey } from './key'
import { analyzeNumeral } from './numerals'
import { interval, pc, type PC } from './pitch'

export interface KeyChord {
  root: PC
  typeId: string
  pcs: PC[]
}

export interface Modulation {
  /** Index des ersten Akkords in der neuen Tonart */
  at: number
  from: Key
  to: Key
  /** Art des Wechsels, z. B. „in die Dominante“ */
  kind: string
}

/** Kosten eines Tonartwechsels: zwei, drei Akkorde müssen klar für die neue Tonart sprechen */
const SWITCH_COST = 1.7
/** Dominante → Tonika ist der stärkste Beleg für eine Tonart */
const CADENCE_BONUS = 0.5

/** Wie gut passt ein Akkord in eine Tonart? Etwa −1.5 (gar nicht) bis 1.6 (Tonika-Akkord). */
export function chordKeyFit(c: KeyChord, key: Key): number {
  const t = TYPE_BY_ID[c.typeId]
  if (!t || c.pcs.length === 0) return 0
  const scale = keyScale(key)
  const outside = c.pcs.filter((p) => !scale.includes(interval(key.tonic, p))).length
  const inside = c.pcs.length - outside
  // Zwischendominanten, Entlehnungen und Tritonus-Ersatz lassen sich in der Tonart erklären
  const info = analyzeNumeral(c.root, t, key, c.pcs)
  const explained = info.category === 'secondary' || info.category === 'borrowed' || info.category === 'subV' || info.category === 'leading'
  let score = (inside - outside * (explained ? 0.8 : 1.5)) / c.pcs.length
  const rel = interval(key.tonic, c.root)
  const fam = t.family
  if (isTonic(c, key)) score += 0.6
  if (rel === 7 && (fam === 'dominant' || fam === 'major')) score += 0.25
  return score
}

function isTonic(c: KeyChord, key: Key): boolean {
  const fam = TYPE_BY_ID[c.typeId]?.family
  if (c.root !== key.tonic) return false
  return key.mode === 'major' ? fam === 'major' || fam === 'dominant' : fam === 'minor'
}

function isDominantOf(c: KeyChord, key: Key): boolean {
  const fam = TYPE_BY_ID[c.typeId]?.family
  return c.root === pc(key.tonic + 7) && (fam === 'dominant' || fam === 'major')
}

/** Art der Modulation in Worten */
export function modulationKind(from: Key, to: Key): string {
  const d = interval(from.tonic, to.tonic)
  if (from.mode === to.mode) {
    if (d === 7) return 'in die Dominante'
    if (d === 5) return 'in die Subdominante'
    if (d === 1) return 'Rückung einen Halbton hoch'
    if (d === 2) return 'Rückung einen Ganzton hoch'
    if (d === 11) return 'einen Halbton tiefer'
    if (d === 10) return 'einen Ganzton tiefer'
    if (d === 3 || d === 4 || d === 8 || d === 9) return 'terzverwandt'
    return 'in eine entfernte Tonart'
  }
  if (sameKey(relativeKey(from), to)) return 'in die Paralleltonart'
  if (d === 0) return from.mode === 'major' ? 'nach Moll, gleicher Grundton' : 'nach Dur, gleicher Grundton'
  return 'in eine entfernte Tonart'
}

/**
 * Teilt einen Verlauf in Tonart-Abschnitte (Viterbi über 24 Tonarten mit Wechselkosten).
 * Einzelne Zwischendominanten oder geliehene Akkorde lösen keinen Wechsel aus.
 */
export function segmentKeys(chords: readonly KeyChord[]): { keys: Key[]; modulations: Modulation[] } {
  const n = chords.length
  if (n === 0) return { keys: [], modulations: [] }
  const K = ALL_KEYS.length
  const fit = chords.map((c, i) =>
    ALL_KEYS.map((k) => chordKeyFit(c, k) + (i > 0 && isTonic(c, k) && isDominantOf(chords[i - 1], k) ? CADENCE_BONUS : 0))
  )
  let score = fit[0].slice()
  const back: number[][] = [new Array(K).fill(-1)]
  for (let i = 1; i < n; i++) {
    let bestPrev = 0
    for (let k = 1; k < K; k++) if (score[k] > score[bestPrev]) bestPrev = k
    const next = new Array<number>(K)
    const from = new Array<number>(K)
    for (let k = 0; k < K; k++) {
      const stay = score[k]
      const move = score[bestPrev] - SWITCH_COST
      if (stay >= move) {
        next[k] = stay + fit[i][k]
        from[k] = k
      } else {
        next[k] = move + fit[i][k]
        from[k] = bestPrev
      }
    }
    score = next
    back.push(from)
  }
  let k = 0
  for (let j = 1; j < K; j++) if (score[j] > score[k]) k = j
  const path = new Array<number>(n)
  for (let i = n - 1; i >= 0; i--) {
    path[i] = k
    k = back[i][k]
  }
  const keys = path.map((x) => ALL_KEYS[x])
  const modulations: Modulation[] = []
  for (let i = 1; i < n; i++) {
    if (!sameKey(keys[i], keys[i - 1])) modulations.push({ at: i, from: keys[i - 1], to: keys[i], kind: modulationKind(keys[i - 1], keys[i]) })
  }
  return { keys, modulations }
}

/** PCs eines Verlaufseintrags */
export const entryPcs = (notes: readonly number[]): PC[] => [...new Set(notes.map(pc))]
