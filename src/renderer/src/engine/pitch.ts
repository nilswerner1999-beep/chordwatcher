/**
 * Tonhöhen, Tonnamen und Schreibweisen.
 * Pitch classes (PC) laufen von 0 (C) bis 11 (B).
 */

export type PC = number
export type SpellMode = 'sharp' | 'flat' | 'key'

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11]

export const pc = (n: number): PC => ((n % 12) + 12) % 12

/** Intervall von a nach b aufwärts, 0..11 */
export const interval = (from: PC, to: PC): number => pc(to - from)

export function midiName(midi: number, mode: SpellMode = 'sharp'): string {
  const octave = Math.floor(midi / 12) - 1
  return pcName(pc(midi), mode === 'flat' ? 'flat' : 'sharp') + octave
}

export function pcName(p: PC, mode: 'sharp' | 'flat' = 'sharp'): string {
  return (mode === 'flat' ? FLAT_NAMES : SHARP_NAMES)[pc(p)]
}

/** Buchstabe + Vorzeichen in Halbtönen (-2..2) → Name, z. B. ('B', -1) → 'Bb' */
export function spelled(letterIndex: number, accidental: number): string {
  const letter = LETTERS[((letterIndex % 7) + 7) % 7]
  if (accidental === 0) return letter
  if (accidental > 0) return letter + '#'.repeat(accidental)
  return letter + 'b'.repeat(-accidental)
}

export interface Spelling {
  letter: number // 0..6 (C..B)
  acc: number // Vorzeichen in Halbtönen
}

export function spellingName(s: Spelling): string {
  return spelled(s.letter, s.acc)
}

/** Schreibweise eines PCs ausgehend von einem Buchstaben */
export function spellOnLetter(p: PC, letter: number): Spelling {
  const l = ((letter % 7) + 7) % 7
  let acc = pc(p) - LETTER_PC[l]
  if (acc > 6) acc -= 12
  if (acc < -6) acc += 12
  return { letter: l, acc }
}

/** Einfache Schreibweise eines PCs mit # oder b */
export function simpleSpelling(p: PC, mode: 'sharp' | 'flat'): Spelling {
  const name = pcName(p, mode)
  const letter = LETTERS.indexOf(name[0] as (typeof LETTERS)[number])
  return { letter, acc: name.length === 1 ? 0 : name[1] === '#' ? 1 : -1 }
}

/** Wohin zeigt ein Grad (1, 3, 5, 7, 9, 11, 13) auf der Buchstabenleiter? */
export function degreeSteps(degree: number): number {
  return (degree - 1) % 7
}

/** Text für die Anzeige: b → ♭ nur dort, wo es typografisch gewünscht ist */
export const prettyAccidentals = (s: string): string => s.replace(/b/g, '♭')
