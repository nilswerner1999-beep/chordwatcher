import { type ChordType, intervalLabel, intervalRole } from './chordTypes'
import { interval, pc, type PC } from './pitch'

/** Ein Ton, der im gespielten Griff reibt */
export interface Clash {
  /** MIDI-Ton, der reibt (der obere) */
  note: number
  /** MIDI-Ton, an dem er reibt */
  against: number
  kind: 'avoid' | 'mud'
  /** kurze Beschreibung, z. B. „F reibt mit E (kleine None)“ */
  text: string
  /** Vorschlag, z. B. „besser F# (#11) oder weglassen“ */
  fix: string
}

const INTERVAL_NAME: Record<number, string> = {
  1: 'kleine Sekunde',
  2: 'große Sekunde',
  3: 'kleine Terz',
  4: 'große Terz',
  5: 'Quarte',
  6: 'Tritonus',
  7: 'Quinte',
  8: 'kleine Sexte',
  9: 'große Sexte',
  10: 'kleine Septime',
  11: 'große Septime'
}

/**
 * Tiefste Lage, in der ein Intervall noch klar klingt (Low Interval Limits nach Berklee).
 * Liegt der untere Ton tiefer, klingt es matschig.
 */
const LOW_LIMIT: Record<number, number> = {
  1: 52, // E3
  2: 51, // D#3
  3: 48, // C3
  4: 46, // A#2
  5: 45, // A2
  6: 46, // A#2
  7: 34, // A#1
  8: 43, // G2
  9: 41, // F2
  10: 41, // F2
  11: 41 // F2
}

const CORE = new Set(['root', 'third', 'fifth', 'seventh'])

/**
 * Reibungen in einem gegriffenen Akkord:
 * 1. Avoid-Töne: ein Spannungston einen Halbton über einem gespielten Akkordton (F über E in Cmaj7).
 *    Auf Dominanten sind b9 und b13 gewollt und zählen nicht.
 * 2. Zu enge Intervalle in tiefer Lage (Terz unter C3 usw.).
 */
export function findClashes(notes: readonly number[], root: PC, type: ChordType, name: (n: number) => string): Clash[] {
  const sorted = [...new Set(notes)].sort((a, b) => a - b)
  const out: Clash[] = []
  const played = new Set(sorted.map(pc))
  const roleOf = (p: PC) => intervalRole(type, interval(root, p))
  const labelOf = (p: PC) => intervalLabel(type, interval(root, p))
  const reported = new Set<string>()

  for (const n of sorted) {
    const p = pc(n)
    if (CORE.has(roleOf(p)) && type.tones.includes(interval(root, p))) continue
    const below = pc(p - 1)
    if (!played.has(below) || !type.tones.includes(interval(root, below)) || !CORE.has(roleOf(below))) continue
    const label = labelOf(p)
    if (type.family === 'dominant' && (label === 'b9' || label === 'b13')) continue
    // Reibung nur, wenn der Spannungston über dem Akkordton liegt (kleine Sekunde oder None);
    // darunter ist es eine große Septime und klingt deutlich weicher
    const lower = [...sorted].reverse().find((x) => x < n && pc(x) === below)
    if (lower === undefined) continue
    const dist = n - lower
    const what = dist === 1 ? 'kleine Sekunde' : dist === 13 ? 'kleine None' : 'kleine None, weit auseinander'
    const up = pc(p + 1)
    const upLabel = played.has(up) ? '' : ` (${intervalLabel(type, interval(root, up))})`
    const sig = `${p}:${below}`
    if (reported.has(sig)) continue
    reported.add(sig)
    out.push({
      note: n,
      against: lower,
      kind: 'avoid',
      text: `${name(n)} reibt mit ${name(lower)} (${what})`,
      fix: played.has(up) ? `${name(n)} weglassen` : `besser ${name(n + 1)}${upLabel} oder weglassen`
    })
  }

  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]
    const b = sorted[i]
    const d = b - a
    if (d >= 12 || d <= 0) continue
    if (a >= LOW_LIMIT[d]) continue
    out.push({
      note: b,
      against: a,
      kind: 'mud',
      text: `${name(a)} und ${name(b)} liegen zu tief zu eng (${INTERVAL_NAME[d]})`,
      fix: `${name(b)} eine Oktave höher legen`
    })
  }
  return out
}
