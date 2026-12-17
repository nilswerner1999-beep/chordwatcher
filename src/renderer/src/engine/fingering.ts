/** Fingersatz-Vorschlag für einen gegriffenen Akkord (1 = Daumen, 5 = kleiner Finger) */

export interface Finger {
  note: number
  hand: 'L' | 'R'
  finger: number
}

/** Was eine Hand bequem überspannt, in Halbtönen (None) */
const HAND_SPAN = 14

function rightHand(notes: number[]): number[] {
  const n = notes.length
  if (n === 1) return [1]
  if (n === 2) return notes[1] - notes[0] <= 4 ? [1, 3] : [1, 5]
  if (n === 3) return [1, 3, 5]
  if (n === 4) return notes[3] - notes[2] <= 2 ? [1, 2, 4, 5] : [1, 2, 3, 5]
  return [1, 2, 3, 4, 5]
}

function leftHand(notes: number[]): number[] {
  const n = notes.length
  if (n === 1) return [5]
  if (n === 2) return notes[1] - notes[0] <= 4 ? [3, 1] : [5, 1]
  if (n === 3) return [5, 3, 1]
  if (n === 4) return notes[1] - notes[0] <= 2 ? [5, 4, 2, 1] : [5, 3, 2, 1]
  return [5, 4, 3, 2, 1]
}

/**
 * Bis zu fünf Töne in einer Hand, wenn sie zusammen in eine None passen.
 * Sonst übernimmt die linke Hand die tiefen Töne, bis der Rest für rechts passt.
 */
export function fingering(input: readonly number[]): Finger[] {
  const notes = [...new Set(input)].sort((a, b) => a - b)
  if (notes.length === 0) return []
  let split = 0
  while (split < notes.length - 1 && (notes[notes.length - 1] - notes[split] > HAND_SPAN || notes.length - split > 5)) split++
  const left = notes.slice(0, split)
  const right = notes.slice(split)
  // linke Hand: höchstens fünf Töne und eine None
  const lf = left.length ? leftHand(left.slice(-5)) : []
  const rf = rightHand(right)
  return [
    ...left.slice(-5).map((note, i) => ({ note, hand: 'L' as const, finger: lf[i] })),
    ...right.map((note, i) => ({ note, hand: 'R' as const, finger: rf[i] }))
  ]
}
