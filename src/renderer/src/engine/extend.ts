import { CHORD_TYPES, type ChordType, type Family, intervalLabel, intervalRole, TYPE_BY_ID } from './chordTypes'
import { type Key, keyScale } from './key'
import { interval, pc, type PC } from './pitch'

/** Ein Ton mehr macht aus dem Akkord einen reicheren, z. B. Em7 + F# = Em9 */
export interface Extension {
  id: string
  /** hinzuzufügende Tonklasse */
  add: PC
  root: PC
  typeId: string
  /** Intervall des neuen Tons, z. B. '9', '11', '13', 'b9' */
  label: string
  hint: string
  diatonic: boolean
}

// Reihenfolge, in der Erweiterungen empfohlen werden
const PRIORITY: Record<string, number> = {
  '9': 1,
  '13': 2,
  '11': 3,
  '6': 4,
  '7': 5,
  b7: 5,
  b9: 6,
  '#11': 6.5,
  '#9': 7,
  b13: 7.5
}

const HINTS: Record<string, string> = {
  '9:major': 'glänzend, offen',
  '9:minor': 'weich, modern',
  '9:dominant': 'satt, jazzig',
  '9:sus': 'schwebend',
  '11:minor': 'luftig, schwebend',
  '11:major': 'reibung, folkig',
  '11:dominant': 'sus-farbe',
  '13:dominant': 'funky, voll',
  '13:minor': 'dorisch hell',
  '13:major': 'breit, warm',
  '6:major': 'retro, sanft',
  '6:minor': 'melancholisch, edel',
  '7:major': 'verträumt',
  '7:minor': 'filmisch, spannend',
  'b7:dominant': 'wird zur dominante',
  'b7:minor': 'rund, weich',
  'b7:sus': 'drängt weiter',
  'b9:dominant': 'dunkle spannung',
  '#9:dominant': 'bluesig, scharf',
  '#11:dominant': 'lydisch, schwebend',
  '#11:major': 'lydisch, schwebend',
  'b13:dominant': 'melancholische spannung'
}

function bestType(root: PC, pcs: PC[], bass: PC): ChordType | null {
  const ivs = new Set(pcs.map((p) => interval(root, p)))
  let best: ChordType | null = null
  for (const t of CHORD_TYPES) {
    const tones = new Set(t.tones)
    if (![...ivs].every((i) => tones.has(i))) continue
    if (!t.required.every((r) => ivs.has(r))) continue
    // Bass muss Akkordton bleiben (keine neue Slash-Deutung)
    if (!tones.has(interval(root, bass))) continue
    if (!best || t.cost < best.cost) best = t
  }
  return best
}

/**
 * Typische Erweiterungen je Akkordart, die auch außerhalb der Tonart gut klingen
 * (Em7 → Em9 geht immer, Cmaj7 → Cmaj7#11 nur, wenn die Tonart es hergibt).
 */
function naturalTension(type: ChordType, iv: number): boolean {
  const triad = !type.seventh
  switch (type.family) {
    case 'major':
      return iv === 2 || iv === 9 || (triad && iv === 11)
    case 'minor':
      return iv === 2 || iv === 5 || (triad && (iv === 10 || iv === 9))
    case 'dominant':
      return iv === 2 || iv === 9
    case 'sus':
      return iv === 2 || iv === 10
    case 'halfdim':
      return iv === 5
    default:
      return false
  }
}

const keepsCharacter = (from: Family, to: Family): boolean => {
  if (from === to) return true
  // Dur-Dreiklang darf zur Dominante werden (C → C7), sus zur sus-Dominante
  if (from === 'major' && to === 'dominant') return true
  return false
}

/**
 * Mögliche Erweiterungen um genau einen Ton, bei gleichem Grundton.
 * Tonarteigene Töne zuerst; tonartfremde nur als typische Erweiterung (9, 11, 13)
 * oder bei Dominanten (b9, #9, #11, b13). Ohne Tonart nur die typischen.
 */
export function extensions(
  chord: { root: PC; type: ChordType; pcs: PC[]; bass: PC },
  key: Key | null,
  max = 4
): Extension[] {
  const have = new Set(chord.pcs)
  const scale = key ? keyScale(key) : null
  const out: (Extension & { rank: number })[] = []
  for (let add = 0; add < 12; add++) {
    if (have.has(add)) continue
    const t = bestType(chord.root, [...chord.pcs, add], chord.bass)
    if (!t || t.id === chord.type.id || !keepsCharacter(chord.type.family, t.family)) continue
    const iv = interval(chord.root, add)
    const label = intervalLabel(t, iv)
    // keine Avoid-Töne: Halbton über einem Akkordton reibt (außer b9 und b13 auf Dominanten)
    const below = pc(add - 1)
    const belowIv = interval(chord.root, below)
    const core = have.has(below) && chord.type.tones.includes(belowIv) && intervalRole(chord.type, belowIv) !== 'tension'
    if (core && !(t.family === 'dominant' && (label === 'b9' || label === 'b13'))) continue
    const inKey = scale ? scale.includes(interval(key!.tonic, add)) : null
    if (inKey !== true && t.family !== 'dominant' && !naturalTension(chord.type, iv)) continue
    const diatonic = inKey !== false
    const fam = t.family === 'halfdim' || t.family === 'diminished' ? 'minor' : t.family
    const hint = HINTS[`${label}:${fam}`] ?? HINTS[`${label}:${chord.type.family}`] ?? ''
    out.push({
      id: `ext:${chord.root}:${t.id}:${add}`,
      add,
      root: chord.root,
      typeId: t.id,
      label,
      hint: diatonic ? hint : hint ? `${hint}, tonartfremd` : 'tonartfremd',
      diatonic,
      rank: (diatonic ? 0 : 10) + (PRIORITY[label] ?? 9) + t.cost * 0.01
    })
  }
  return out
    .sort((a, b) => a.rank - b.rank)
    .slice(0, max)
    .map(({ rank: _rank, ...e }) => e)
}

/** Wo der neue Ton am besten liegt: knapp über dem obersten Ton, sonst nahe der Mitte */
export function placeAdded(notes: readonly number[], add: PC): number {
  if (notes.length === 0) return 60 + pc(add - 60)
  const sorted = [...notes].sort((a, b) => a - b)
  const top = sorted[sorted.length - 1]
  const above = top + (pc(add - top) || 12)
  if (above - top <= 9) return above
  const center = Math.round(sorted.reduce((s, n) => s + n, 0) / sorted.length)
  let n = center + ((pc(add - center) + 6) % 12) - 6
  while (sorted.includes(n)) n += 12
  return n
}

export const extensionType = (e: Extension): ChordType => TYPE_BY_ID[e.typeId]
