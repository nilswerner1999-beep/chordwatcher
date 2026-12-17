import {
  canonicalTones,
  chordName,
  type Finger,
  fingering,
  interval,
  intervalLabel,
  intervalRole,
  type Key,
  pc,
  placeAdded,
  type Role,
  type SpellMode,
  type Suggestion,
  suggestionChords,
  TYPE_BY_ID,
  voiceLead
} from '@/engine'
import type { Extension } from '@/engine'

/** Was die Tastatur und die Griff-Karte zu einem Vorschlag oder einer Erweiterung zeigen */
export interface Preview {
  id: string
  kind: 'suggestion' | 'extension'
  /** Anzeige, bei ii–V beide Akkorde */
  name: string
  /** erster (zu greifender) Akkord */
  firstName: string
  root: number
  typeId: string
  /** Ziel-Griff als MIDI-Töne */
  notes: number[]
  /** neu anzuschlagende Töne */
  added: number[]
  /** liegen bleibende Töne */
  kept: number[]
  /** Stimmbewegungen alt → neu */
  moves: { from: number; to: number }[]
  distance: number
  fingers: Finger[]
  roles: Map<number, { role: Role; label: string }>
  tag: string
  hint: string
  /** Kette weiterer Akkorde (ii–V) */
  then: string | null
}

function rolesOf(notes: number[], root: number, typeId: string): Preview['roles'] {
  const t = TYPE_BY_ID[typeId]
  const m = new Map<number, { role: Role; label: string }>()
  for (const n of notes) {
    const iv = interval(root, pc(n))
    m.set(n, { role: intervalRole(t, iv), label: intervalLabel(t, iv) })
  }
  return m
}

export function suggestionPreview(s: Suggestion, current: number[], spelling: SpellMode, key: Key | null): Preview {
  const chords = suggestionChords(s)
  const first = chords[0]
  const vl = voiceLead(current, canonicalTones(first.root, TYPE_BY_ID[first.typeId]))
  const names = chords.map((c) => chordName(c.root, c.typeId, spelling, key))
  const moves = vl.moves.filter((m) => m.from !== null && m.to !== null && m.from !== m.to) as { from: number; to: number }[]
  return {
    id: s.id,
    kind: 'suggestion',
    name: names.join(' – '),
    firstName: names[0],
    root: first.root,
    typeId: first.typeId,
    notes: vl.notes,
    added: vl.notes.filter((n) => !current.includes(n)),
    kept: vl.common,
    moves,
    distance: vl.distance,
    fingers: fingering(vl.notes),
    roles: rolesOf(vl.notes, first.root, first.typeId),
    tag: s.tag,
    hint: s.hint,
    then: names.length > 1 ? names.slice(1).join(' – ') : null
  }
}

export function extensionPreview(e: Extension, current: number[], spelling: SpellMode, key: Key | null): Preview {
  const note = placeAdded(current, e.add)
  const notes = [...new Set([...current, note])].sort((a, b) => a - b)
  const name = chordName(e.root, e.typeId, spelling, key)
  return {
    id: e.id,
    kind: 'extension',
    name,
    firstName: name,
    root: e.root,
    typeId: e.typeId,
    notes,
    added: [note],
    kept: current,
    moves: [],
    distance: 0,
    fingers: fingering(notes),
    roles: rolesOf(notes, e.root, e.typeId),
    tag: `+${e.label}`,
    hint: e.hint,
    then: null
  }
}

/** Vorschau zu einer ID aus Vorschlägen oder Erweiterungen */
export function previewFor(
  id: string | null,
  groups: { items: Suggestion[] }[],
  exts: Extension[],
  current: number[],
  spelling: SpellMode,
  key: Key | null
): Preview | null {
  if (!id) return null
  const ext = exts.find((e) => e.id === id)
  if (ext) return extensionPreview(ext, current, spelling, key)
  const sug = groups.flatMap((g) => g.items).find((i) => i.id === id)
  return sug ? suggestionPreview(sug, current, spelling, key) : null
}
