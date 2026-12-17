import { CHORD_TYPES } from './chordTypes'
import { pc, type PC } from './pitch'

/** Gelesener Akkordname, z. B. „F#m7b5“ oder „Dm7/G“ */
export interface ParsedChord {
  root: PC
  typeId: string
  bass: PC | null
}

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 }

function note(letter: string, acc: string): PC | null {
  const base = LETTER[letter.toUpperCase()]
  if (base === undefined) return null
  return pc(base + (acc === '#' ? 1 : acc === 'b' ? -1 : 0))
}

/** Schreibweisen vereinheitlichen: Δ, ø, °, min, -, M7, Klammern … */
function normalize(raw: string): string {
  let s = raw.replace(/[()\s]/g, '')
  s = s
    .replace(/Δ7?/g, 'maj7')
    .replace(/ø7?/g, 'm7b5')
    .replace(/°7/g, 'dim7')
    .replace(/°/g, 'dim')
    .replace(/^o7$/, 'dim7')
    .replace(/^o$/, 'dim')
    .replace(/major/gi, 'maj')
    .replace(/minor/gi, 'm')
    .replace(/^min/i, 'm')
    .replace(/^mi(?!n)/, 'm')
    .replace(/^-/, 'm')
    .replace(/M(?=\d|$)/g, 'maj')
  s = s.toLowerCase()
  s = s
    .replace(/^mmaj/, 'mmaj')
    .replace(/aug/g, '+')
    .replace(/\+5/g, '#5')
    .replace(/-5/g, 'b5')
    .replace(/-9/g, 'b9')
    .replace(/\+9/g, '#9')
    .replace(/\+11/g, '#11')
    .replace(/-13/g, 'b13')
    .replace(/add2/g, 'add9')
    .replace(/sus(?!\d)/g, 'sus4')
    .replace(/\//g, '')
  return s
}

// Zusätzliche Schreibweisen, die nach dem Vereinheitlichen anders aussehen als die Endungen der Schablonen
const ALIASES: Record<string, string> = {
  maj: 'maj',
  m: 'min',
  '': 'maj',
  dim: 'dim',
  '+': 'aug',
  dim7: 'dim7',
  m7b5: 'm7b5',
  '+7': '7#5',
  '7+': '7#5',
  '+maj7': 'maj7#5',
  'maj7+': 'maj7#5',
  mmaj7: 'mmaj7',
  'mmaj': 'mmaj7',
  '7sus': '7sus4',
  '9sus': '9sus4',
  madd9: 'madd9',
  m69: 'm69',
  '69': '69',
  '6add9': '69',
  'm6add9': 'm69',
  maj9: 'maj9',
  maj13: 'maj13',
  'maj9#11': 'maj7#11',
  '9#11': '7#11',
  '7alt': '7#9'
}

let table: Map<string, string> | null = null
function suffixTable(): Map<string, string> {
  if (table) return table
  table = new Map()
  for (const t of CHORD_TYPES) table.set(normalize(t.suffix), t.id)
  for (const [k, v] of Object.entries(ALIASES)) table.set(k, v)
  return table
}

/**
 * Liest einen Akkordnamen in englischer Schreibweise (C, C#, Db … B; H geht auch).
 * Gibt null zurück, wenn Grundton oder Endung unbekannt sind.
 */
export function parseChord(input: string): ParsedChord | null {
  const text = input
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/[−–]/g, '-')
  const m = /^([A-Ha-h])([#b]?)(.*)$/.exec(text)
  if (!m) return null
  const root = note(m[1], m[2])
  if (root === null) return null
  let rest = m[3]
  let bass: PC | null = null
  const slash = /\/([A-Ha-h])([#b]?)$/.exec(rest)
  if (slash) {
    bass = note(slash[1], slash[2])
    if (bass === null) return null
    rest = rest.slice(0, slash.index)
  }
  const typeId = suffixTable().get(normalize(rest))
  if (!typeId) return null
  return { root, typeId, bass: bass === root ? null : bass }
}
