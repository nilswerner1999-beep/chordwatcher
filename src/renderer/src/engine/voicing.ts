import { pc, type PC } from './pitch'

export interface Move {
  /** MIDI-Ton vorher, null = kommt neu dazu */
  from: number | null
  /** MIDI-Ton nachher, null = fällt weg */
  to: number | null
}

export interface VoiceLeading {
  notes: number[]
  moves: Move[]
  /** Summe der Bewegung in Halbtönen */
  distance: number
  common: number[]
}

/** nächster MIDI-Ton mit gewünschter Tonklasse */
export function nearest(midi: number, target: PC): number {
  const d = pc(target - midi)
  return d <= 6 ? midi + d : midi + d - 12
}

/** Grundvoicing ohne Bezug: Grundton in Oktave 3, Rest eng darüber */
export function defaultVoicing(pcs: PC[], bass: PC = pcs[0], low = 48): number[] {
  const root = low + pc(bass - low)
  const out = [root]
  let last = root
  for (const p of pcs) {
    if (p === bass) continue
    let n = last + pc(p - last)
    if (n === last) n += 12
    out.push(n)
    last = n
  }
  return out.sort((a, b) => a - b)
}

/**
 * Stimmführung vom aktuellen Voicing zu den Tönen eines Zielakkords:
 * kleinste Gesamtbewegung, alle Zieltöne abgedeckt, möglichst ohne Stimmkreuzung.
 */
export function voiceLead(current: readonly number[], targetPcs: readonly PC[], targetBass?: PC): VoiceLeading {
  const cur = [...new Set(current)].sort((a, b) => a - b)
  const targets = [...new Set(targetPcs.map(pc))]
  if (cur.length === 0) {
    const notes = defaultVoicing(targets, targetBass ?? targets[0])
    return { notes, moves: notes.map((n) => ({ from: null, to: n })), distance: 0, common: [] }
  }
  if (targets.length === 0) return { notes: [], moves: cur.map((n) => ({ from: n, to: null })), distance: 0, common: [] }

  const voices = cur.slice(0, 7)
  const n = voices.length
  const k = targets.length
  let best: { assign: number[]; cost: number } | null = null

  const assign = new Array<number>(n).fill(0)
  const total = k ** n
  if (total <= 120000) {
    for (let code = 0; code < total; code++) {
      let c = code
      for (let i = 0; i < n; i++) {
        assign[i] = c % k
        c = Math.floor(c / k)
      }
      const cost = costOf(voices, targets, assign, targetBass)
      if (!best || cost < best.cost) best = { assign: [...assign], cost }
    }
  } else {
    // zu viele Kombinationen: jede Stimme zum nächsten Zielton
    for (let i = 0; i < n; i++) {
      let bi = 0
      let bd = 99
      for (let j = 0; j < k; j++) {
        const d = Math.abs(nearest(voices[i], targets[j]) - voices[i])
        if (d < bd) {
          bd = d
          bi = j
        }
      }
      assign[i] = bi
    }
    best = { assign: [...assign], cost: 0 }
  }

  const result = voices.map((v, i) => nearest(v, targets[best!.assign[i]]))
  const moves: Move[] = voices.map((v, i) => ({ from: v, to: result[i] }))
  // fehlende Zieltöne ergänzen, nahe der Mitte des Voicings
  const covered = new Set(result.map(pc))
  const center = result.reduce((s, v) => s + v, 0) / result.length
  for (const t of targets) {
    if (covered.has(t)) continue
    let add = nearest(Math.round(center), t)
    while (result.includes(add)) add += 12
    result.push(add)
    moves.push({ from: null, to: add })
  }
  const notes = [...new Set(result)].sort((a, b) => a - b)
  const distance = moves.reduce((s, m) => s + (m.from !== null && m.to !== null ? Math.abs(m.to - m.from) : 0), 0)
  const common = moves.filter((m) => m.from !== null && m.from === m.to).map((m) => m.from as number)
  return { notes, moves, distance, common }
}

function costOf(voices: number[], targets: PC[], assign: number[], targetBass?: PC): number {
  let cost = 0
  const covered = new Set<number>()
  const res: number[] = []
  for (let i = 0; i < voices.length; i++) {
    const to = nearest(voices[i], targets[assign[i]])
    cost += Math.abs(to - voices[i])
    covered.add(assign[i])
    res.push(to)
  }
  // nicht abgedeckte Zieltöne kosten (werden später ergänzt)
  const missing = Math.max(0, Math.min(targets.length, voices.length) - covered.size)
  cost += missing * 7
  // Stimmkreuzungen und doppelt belegte Töne vermeiden
  for (let i = 1; i < res.length; i++) {
    if (res[i] < res[i - 1]) cost += 2
    if (res[i] === res[i - 1]) cost += 4
  }
  if (targetBass !== undefined && pc(Math.min(...res)) !== targetBass) cost += 3
  return cost
}
