import { type ChordType } from './chordTypes'
import { canonicalTones } from './detect'
import { interval, pc, type PC } from './pitch'

/** Eine Art, denselben Akkord zu greifen */
export interface VoicingVariant {
  id: string
  label: string
  notes: number[]
  hint: string
}

export const VOICING_HINTS: Record<string, string> = {
  close: 'Alle Töne eng übereinander, Grundton unten.',
  inv1: 'Terz unten: weicher, gut als Durchgang.',
  inv2: 'Quinte unten: schwebt, klingt nach Zwischenschritt.',
  inv3: 'Septime unten: will einen Schritt abwärts.',
  open: 'Terz eine Oktave höher: luftig, wie ein Streichersatz.',
  drop2: 'Zweithöchster Ton eine Oktave tiefer: offener Klang, Standard im Jazz-Piano.',
  shell: 'Nur Grundton, Septime und Terz: klar und durchsichtig, gut für die linke Hand.',
  rootlessA: 'Ohne Grundton, Terz unten: den Grundton spielt der Bass.',
  rootlessB: 'Ohne Grundton, Septime unten: schließt nahtlos an Variante A an.',
  spread: 'Grundton links tief, rechts der Rootless-Griff: voll, aber nicht matschig.'
}

/** Töne eng übereinander, beginnend mit dem ersten Ton der Liste */
function stack(pcs: PC[]): number[] {
  const out = [pcs[0]]
  for (const p of pcs.slice(1)) {
    const last = out[out.length - 1]
    let n = last + pc(p - last)
    if (n === last) n += 12
    out.push(n)
  }
  return out
}

/** um Oktaven verschieben, bis die Mitte möglichst nah am Anker liegt; tiefster Ton nicht unter `floor` */
function place(notes: number[], anchor: number, floor = 36): number[] {
  const mid = (Math.min(...notes) + Math.max(...notes)) / 2
  let shift = Math.round((anchor - mid) / 12) * 12
  while (Math.min(...notes) + shift < floor) shift += 12
  return notes.map((n) => n + shift).sort((a, b) => a - b)
}

/** Rootless-Griffe liegen in der Mitte: tiefster Ton zwischen D3 und C#4 */
function placeMiddle(notes: number[]): number[] {
  let shift = 0
  while (notes[0] + shift < 50) shift += 12
  while (notes[0] + shift > 61) shift -= 12
  return notes.map((n) => n + shift)
}

/**
 * Griff-Varianten zu einem Akkord: Grundstellung, Umkehrungen, offene Lage, Drop 2, Shell und Rootless.
 * `anchor` ist die gewünschte Lage (Mitte), z. B. die Mitte des gerade gespielten Griffs.
 */
export function voicingVariants(root: PC, type: ChordType, anchor = 60): VoicingVariant[] {
  const ordered = [...canonicalTones(root, type)].sort((a, b) => interval(root, a) - interval(root, b))
  const has = (iv: number) => ordered.some((p) => interval(root, p) === iv)
  const third = [3, 4].find(has) ?? [2, 5].find(has)
  const seventh = [10, 11].find(has) ?? (type.seventh && has(9) ? 9 : undefined)
  const out: VoicingVariant[] = []
  const seen = new Set<string>()
  const add = (id: string, label: string, notes: number[]) => {
    const sig = notes.join(',')
    if (seen.has(sig)) return
    seen.add(sig)
    out.push({ id, label, notes, hint: VOICING_HINTS[id] ?? '' })
  }

  add('close', 'grundstellung', place(stack(ordered), anchor))

  // Umkehrungen nur bis vier Töne, sonst werden die Griffe zu weit
  const n = ordered.length
  if (n <= 4) {
    for (let i = 1; i < n; i++) {
      add(`inv${i}`, `${i}. umkehrung`, place(stack([...ordered.slice(i), ...ordered.slice(0, i)]), anchor))
    }
  }

  if (n === 3) {
    const [r, mid, top] = stack(ordered)
    add('open', 'offen', place([r, top, mid + 12], anchor))
  }

  if (n === 4) {
    // Drop 2 aus der 2. Umkehrung: Grundton unten, 1 – 5 – 7 – 3
    const inv2 = stack([...ordered.slice(2), ...ordered.slice(0, 2)])
    add('drop2', 'drop 2', place([inv2[2] - 12, inv2[0], inv2[1], inv2[3]], anchor - 3))
  }

  if (third !== undefined && seventh !== undefined) {
    const label = `shell 1-${seventh === 9 ? '6' : '7'}-${third === 5 ? '4' : third === 2 ? '2' : '3'}`
    add('shell', label, place([root, root + seventh, root + third + 12], 50, 36))
  }

  // Rootless (Bill Evans) bei Septakkorden mit Dur-, Moll- oder Dominant-Charakter
  if (third !== undefined && seventh !== undefined && seventh !== 9 && ['major', 'minor', 'dominant'].includes(type.family) && third !== 5) {
    const color = type.family === 'dominant' ? 9 : 7 // Dominante: 13 statt Quinte
    const a = placeMiddle(stack([third, color, seventh, 14].map((iv) => pc(root + iv))))
    const b = placeMiddle(stack([seventh, 14, third, color].map((iv) => pc(root + iv))))
    add('rootlessA', 'rootless A', a)
    add('rootlessB', 'rootless B', b)
    // Bass tief links dazu
    let bass = root + 36
    while (bass > a[0] - 12) bass -= 12
    add('spread', 'bass + rootless', [bass, ...a])
  }
  return out
}
