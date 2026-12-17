import { CHORD_TYPES, type ChordType, intervalLabel, intervalRole, type Role } from './chordTypes'
import { interval, pc, type PC } from './pitch'

export type Inversion = 'root' | 'first' | 'second' | 'third' | 'tension' | 'slash'

export interface Chord {
  root: PC
  type: ChordType
  bass: PC
  /** gegriffene PCs (ohne Slash-Bass, wenn dieser nicht zum Akkord gehört) */
  pcs: PC[]
  /** vorhandene Intervalle über dem Grundton, aufsteigend */
  intervals: number[]
  /** Schablonentöne, die fehlen */
  missing: number[]
  inversion: Inversion
  slash: boolean
  score: number
}

export interface Dyad {
  low: PC
  high: PC
  semitones: number
  name: string
}

export type Detection =
  | { kind: 'none' }
  | { kind: 'single'; note: PC }
  | { kind: 'dyad'; dyad: Dyad }
  | { kind: 'chord'; best: Chord; alternatives: Chord[] }

export const DYAD_NAMES = [
  'Prime',
  'kleine Sekunde',
  'große Sekunde',
  'kleine Terz',
  'große Terz',
  'Quarte',
  'Tritonus',
  'Quinte',
  'kleine Sexte',
  'große Sexte',
  'kleine Septime',
  'große Septime'
]

const INVERSION_COST: Record<Inversion, number> = {
  root: 0,
  first: 0.35,
  second: 0.45,
  third: 0.5,
  tension: 1.6,
  // Slash nur, wenn der Bass keine übliche Umkehrung ergibt (F/G, D/C …)
  slash: 1.55
}

const MISSING_COST: Record<Role, number> = {
  root: 9,
  third: 1.5,
  fifth: 0.25,
  seventh: 1,
  tension: 0.15
}

export function inversionOf(type: ChordType, bassInterval: number): Inversion {
  if (bassInterval === 0) return 'root'
  const role = intervalRole(type, bassInterval)
  if (role === 'third') return 'first'
  if (role === 'fifth') return 'second'
  if (role === 'seventh') return 'third'
  return 'tension'
}

function score(type: ChordType, missing: number[], inversion: Inversion): number {
  let s = type.cost + INVERSION_COST[inversion]
  for (const iv of missing) s += MISSING_COST[intervalRole(type, iv)]
  return s
}

function matchType(
  type: ChordType,
  root: PC,
  pcs: PC[],
  bass: PC,
  slash: boolean
): Chord | null {
  const ivs = pcs.map((p) => interval(root, p))
  const toneSet = new Set(type.tones)
  if (!ivs.every((i) => toneSet.has(i))) return null
  const ivSet = new Set(ivs)
  if (!type.required.every((r) => ivSet.has(r))) return null
  const missing = type.tones.filter((i) => !ivSet.has(i))
  const inversion: Inversion = slash ? 'slash' : inversionOf(type, interval(root, bass))
  return {
    root,
    type,
    bass,
    pcs,
    intervals: [...ivSet].sort((a, b) => a - b),
    missing,
    inversion,
    slash,
    score: score(type, missing, inversion)
  }
}

/**
 * Erkennt Akkorde aus MIDI-Noten.
 * Jede Notenmenge wird gegen alle Schablonen auf allen gegriffenen Grundtönen geprüft.
 */
export function detect(notes: readonly number[]): Detection {
  const sorted = [...new Set(notes)].sort((a, b) => a - b)
  if (sorted.length === 0) return { kind: 'none' }
  const bass = pc(sorted[0])
  const pcs = [...new Set(sorted.map(pc))]
  if (pcs.length === 1) return { kind: 'single', note: bass }
  if (pcs.length === 2) {
    const high = pcs.find((p) => p !== bass)!
    const semitones = interval(bass, high)
    return { kind: 'dyad', dyad: { low: bass, high, semitones, name: DYAD_NAMES[semitones] } }
  }

  const candidates: Chord[] = []
  // Slash-Deutung nur, wenn der Basston oben nicht noch einmal vorkommt
  const bassDoubled = sorted.slice(1).some((n) => pc(n) === bass)
  const upper = pcs.filter((p) => p !== bass)

  for (const root of pcs) {
    for (const type of CHORD_TYPES) {
      const c = matchType(type, root, pcs, bass, false)
      if (c) candidates.push(c)
    }
  }
  if (!bassDoubled && upper.length >= 3) {
    for (const root of upper) {
      for (const type of CHORD_TYPES) {
        const c = matchType(type, root, upper, bass, true)
        if (c) candidates.push(c)
      }
    }
  }

  if (candidates.length === 0) {
    // Nichts passt sauber: Cluster als Slash über dem Bass mit den meisten erklärten Tönen deuten
    return fallback(pcs, bass)
  }

  candidates.sort((a, b) => a.score - b.score || a.type.tones.length - b.type.tones.length)
  const best = candidates[0]
  const seen = new Set([key(best)])
  const alternatives: Chord[] = []
  for (const c of candidates.slice(1)) {
    const k = key(c)
    if (seen.has(k)) continue
    seen.add(k)
    // gleicher Grundton (nur mit Spannung im Bass) oder Slash statt echter Umkehrung bringt nichts Neues
    if (c.root === best.root) continue
    if (c.slash && !best.slash) continue
    if (c.score - best.score > 1.6) break
    alternatives.push(c)
    if (alternatives.length >= 3) break
  }
  return { kind: 'chord', best, alternatives }
}

const key = (c: Chord) => `${c.root}:${c.type.id}:${c.slash}`

/** Für Cluster ohne passende Schablone: bester Teil-Treffer mit den übrigen Tönen als Zusatz */
function fallback(pcs: PC[], bass: PC): Detection {
  let best: Chord | null = null
  for (const root of pcs) {
    for (const type of CHORD_TYPES) {
      const ivs = pcs.map((p) => interval(root, p))
      const toneSet = new Set(type.tones)
      const inside = pcs.filter((_, i) => toneSet.has(ivs[i]))
      if (inside.length < 3) continue
      const c = matchType(type, root, inside, bass, !inside.includes(bass))
      if (!c) continue
      const extra = pcs.length - inside.length
      c.score += extra * 2.5
      c.pcs = pcs
      if (!best || c.score < best.score) best = c
    }
  }
  if (!best) {
    const high = pcs.find((p) => p !== bass)!
    const semitones = interval(bass, high)
    return { kind: 'dyad', dyad: { low: bass, high, semitones, name: DYAD_NAMES[semitones] } }
  }
  return { kind: 'chord', best, alternatives: [] }
}

export interface ToneInfo {
  pc: PC
  interval: number
  label: string
  role: Role
}

/** Töne eines erkannten Akkords mit Intervall-Label und Rolle (für Pillen und Tastenfarben) */
export function chordTones(chord: Chord): ToneInfo[] {
  const out: ToneInfo[] = chord.intervals.map((iv) => ({
    pc: pc(chord.root + iv),
    interval: iv,
    label: intervalLabel(chord.type, iv),
    role: intervalRole(chord.type, iv)
  }))
  return out
}

/** Alle Töne einer Schablone; ohne Optionen nur die Pflichttöne */
export function typeTones(root: PC, type: ChordType, includeOptional = true): PC[] {
  const ivs = includeOptional ? type.tones : type.required
  return ivs.map((iv) => pc(root + iv))
}

/** Kerntöne zum Spielen: Pflichttöne plus reine Quinte, falls die Schablone sie kennt */
export function canonicalTones(root: PC, type: ChordType): PC[] {
  const ivs = [...type.required]
  if (type.tones.includes(7) && !ivs.includes(7)) ivs.push(7)
  return ivs.sort((a, b) => a - b).map((iv) => pc(root + iv))
}

export const INVERSION_TEXT: Record<Inversion, string> = {
  root: 'Grundstellung',
  first: '1. Umkehrung',
  second: '2. Umkehrung',
  third: '3. Umkehrung',
  tension: 'Spannungston im Bass',
  slash: 'Slash-Akkord'
}
