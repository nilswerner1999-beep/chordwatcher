import { type Mode } from './key'

export interface PatternDef {
  name: string
  mode: Mode | 'any'
  seq: string[]
}

export interface PatternHit {
  name: string
  /** erkannte Stufen, z. B. ['ii', 'V', 'I'] */
  seq: string[]
  /** wie viele der letzten Verlaufseinträge gehören dazu */
  length: number
  /** fehlender nächster Schritt bei einem angefangenen Muster */
  missing?: string
}

/** Grundstufen ohne Septimen: 'ii7' → 'ii', '♭VII7' → '♭VII', 'V7/ii' → 'V/ii' */
export const PATTERNS: PatternDef[] = [
  { name: 'turnaround', mode: 'major', seq: ['I', 'vi', 'ii', 'V'] },
  { name: '50er-folge', mode: 'major', seq: ['I', 'vi', 'IV', 'V'] },
  { name: 'pop-folge', mode: 'major', seq: ['I', 'V', 'vi', 'IV'] },
  { name: 'pop-folge', mode: 'major', seq: ['vi', 'IV', 'I', 'V'] },
  { name: 'pop-folge', mode: 'major', seq: ['IV', 'I', 'V', 'vi'] },
  { name: 'pachelbel-anfang', mode: 'major', seq: ['I', 'V', 'vi', 'iii'] },
  { name: 'ii–V–I', mode: 'major', seq: ['ii', 'V', 'I'] },
  { name: 'kadenz IV–V–I', mode: 'major', seq: ['IV', 'V', 'I'] },
  { name: 'backdoor', mode: 'major', seq: ['iv', '♭VII', 'I'] },
  { name: 'backdoor', mode: 'major', seq: ['ii', '♭VII', 'I'] },
  { name: 'mixolydische kadenz', mode: 'major', seq: ['♭VII', 'IV', 'I'] },
  { name: 'andalusische kadenz', mode: 'minor', seq: ['i', 'VII', 'VI', 'V'] },
  { name: 'moll-axis', mode: 'minor', seq: ['i', 'VI', 'III', 'VII'] },
  { name: 'ii–V–i in moll', mode: 'minor', seq: ['ii°', 'V', 'i'] },
  { name: 'kadenz iv–V–i', mode: 'minor', seq: ['iv', 'V', 'i'] },
  { name: 'plagalschluss', mode: 'major', seq: ['IV', 'I'] },
  { name: 'moll-plagal', mode: 'major', seq: ['iv', 'I'] },
  { name: 'trugschluss', mode: 'major', seq: ['V', 'vi'] },
  { name: 'trugschluss', mode: 'minor', seq: ['V', 'VI'] },
  { name: 'authentischer schluss', mode: 'major', seq: ['V', 'I'] },
  { name: 'authentischer schluss', mode: 'minor', seq: ['V', 'i'] },
  { name: 'tritonus-auflösung', mode: 'any', seq: ['subV', 'I'] },
  { name: 'tritonus-auflösung', mode: 'any', seq: ['subV', 'i'] }
]

const normalize = (s: string) => s.replace('ø', '°')

function eq(a: string, b: string): boolean {
  return normalize(a) === normalize(b)
}

/**
 * Sucht am Ende des Verlaufs nach bekannten Folgen.
 * Liefert vollständige Treffer (längster zuerst) und angefangene Muster mit fehlendem nächsten Schritt.
 */
export function findPatterns(bases: readonly string[], mode: Mode): { complete: PatternHit | null; partial: PatternHit | null } {
  const defs = PATTERNS.filter((p) => p.mode === 'any' || p.mode === mode)
  let complete: PatternHit | null = null
  for (const p of defs) {
    const n = p.seq.length
    if (bases.length < n) continue
    const tail = bases.slice(-n)
    if (tail.every((b, i) => eq(b, p.seq[i]))) {
      if (!complete || n > complete.length) complete = { name: p.name, seq: p.seq, length: n }
    }
  }
  let partial: PatternHit | null = null
  for (const p of defs) {
    const n = p.seq.length
    if (n < 3) continue
    for (let k = n - 1; k >= 2; k--) {
      if (bases.length < k) continue
      const tail = bases.slice(-k)
      if (tail.every((b, i) => eq(b, p.seq[i]))) {
        if (!partial || k > partial.length) partial = { name: p.name, seq: p.seq.slice(0, k), length: k, missing: p.seq[k] }
        break
      }
    }
  }
  // ein vollständiger Treffer, der länger oder gleich lang ist, schlägt das angefangene Muster
  if (complete && partial && complete.length >= partial.length) partial = null
  return { complete, partial }
}
