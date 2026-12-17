import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  canonicalTones,
  chordName,
  type ExplainNames,
  explainChord,
  explainExtension,
  explainSuggestion,
  type Extension,
  type Finger,
  fingering,
  interval,
  intervalLabel,
  intervalRole,
  type Key,
  keyName,
  type ParsedChord,
  pc,
  placeAdded,
  type Role,
  type SpellMode,
  spellPc,
  type Suggestion,
  suggestionChords,
  TYPE_BY_ID,
  VOICING_HINTS,
  voiceLead,
  voicingVariants
} from '@/engine'
import { effectiveKey, type HistoryEntry, useStore } from '@/state/store'

export type PreviewKind = 'suggestion' | 'extension' | 'lookup' | 'stage' | 'history'

/** Was Tastatur und Griff-Karte zu einem Vorschlag, einer Erweiterung oder einem nachgeschlagenen Akkord zeigen */
export interface Preview {
  id: string
  kind: PreviewKind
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
  /** Stimmbewegungen alt → neu (nur beim Griff nah am aktuellen) */
  moves: { from: number; to: number }[]
  distance: number
  fingers: Finger[]
  roles: Map<number, { role: Role; label: string }>
  tag: string
  hint: string
  /** Kette weiterer Akkorde (ii–V) */
  then: string | null
  /** warum das passt, ein bis drei Sätze */
  why: string[]
  /** Griff-Varianten; 'auto' ist der Standard der jeweiligen Art */
  variants: { id: string; label: string }[]
  /** Töne je Variante (für MIDI-Out beim Umschalten) */
  variantNotes: Record<string, number[]>
  variant: string
  /** nachgeschlagener Akkord wird gerade gespielt */
  hit: boolean
}

export interface PreviewContext {
  groups: { items: Suggestion[] }[]
  exts: Extension[]
  /** gerade gegriffene Töne */
  current: number[]
  spelling: SpellMode
  key: Key | null
  stageChord: { root: number; typeId: string; bass: number } | null
  lookup: ParsedChord | null
  history: HistoryEntry[]
  variant: { id: string; v: string } | null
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

const center = (notes: number[]): number => (notes.length ? Math.round((Math.min(...notes) + Math.max(...notes)) / 2) : 60)

const namesFor = (spelling: SpellMode, key: Key | null): ExplainNames => ({
  chord: (root, typeId) => chordName(root, typeId, spelling, key),
  note: (p) => spellPc(p, spelling, key),
  key: (k) => keyName(k, spelling)
})

interface Base {
  id: string
  kind: PreviewKind
  root: number
  typeId: string
  bass: number | null
  name: string
  firstName: string
  tag: string
  hint: string
  then: string | null
  why: string[]
  /** Standard-Griff mit Beschriftung, z. B. „nah am griff“ */
  auto: { label: string; notes: number[]; moves?: { from: number; to: number }[]; distance?: number } | null
  /** gewünschte Lage für die Varianten */
  anchor: number
}

/** Griff und Varianten zusammenbauen */
function finish(b: Base, ctx: PreviewContext): Preview {
  const type = TYPE_BY_ID[b.typeId]
  const list = voicingVariants(b.root, type, b.anchor)
  // Slash-Bass: bei den Varianten unten dazu, wenn er nicht schon der tiefste Ton ist
  const withBass = (notes: number[]) => {
    if (b.bass === null || b.bass === b.root || pc(Math.min(...notes)) === b.bass) return notes
    let bn = Math.min(...notes) - 1
    while (pc(bn) !== b.bass) bn--
    return [bn, ...notes]
  }
  const variants = [
    ...(b.auto ? [{ id: 'auto', label: b.auto.label }] : []),
    ...list.filter((v) => !b.auto || v.notes.join() !== b.auto.notes.join()).map((v) => ({ id: v.id, label: v.label }))
  ]
  const variantNotes: Record<string, number[]> = {}
  if (b.auto) variantNotes.auto = b.auto.notes
  for (const v of list) variantNotes[v.id] = withBass(v.notes)
  const wanted = ctx.variant && ctx.variant.id === b.id ? ctx.variant.v : null
  let chosen = wanted && variants.some((v) => v.id === wanted) ? wanted : variants[0]?.id ?? 'auto'
  // „andere griffe“: nicht den Griff zeigen, der gerade gespielt wird
  if (!wanted && b.kind === 'stage') {
    const playing = ctx.current.join()
    chosen = list.find((v) => withBass(v.notes).join() !== playing)?.id ?? chosen
  }
  const fromList = list.find((v) => v.id === chosen)
  const notes = chosen === 'auto' && b.auto ? b.auto.notes : withBass(fromList?.notes ?? b.auto?.notes ?? [])
  const isAuto = chosen === 'auto'
  const why = [...b.why]
  if (!isAuto && VOICING_HINTS[chosen]) why.push(VOICING_HINTS[chosen])
  const cur = ctx.current
  const hit =
    b.kind === 'lookup' &&
    !!ctx.stageChord &&
    ctx.stageChord.root === b.root &&
    ctx.stageChord.typeId === b.typeId &&
    (b.bass === null || ctx.stageChord.bass === b.bass)
  return {
    id: b.id,
    kind: b.kind,
    name: b.name,
    firstName: b.firstName,
    root: b.root,
    typeId: b.typeId,
    notes,
    added: notes.filter((n) => !cur.includes(n)),
    kept: notes.filter((n) => cur.includes(n)),
    moves: isAuto ? (b.auto?.moves ?? []) : [],
    distance: isAuto ? (b.auto?.distance ?? 0) : 0,
    fingers: fingering(notes),
    roles: rolesOf(notes, b.root, b.typeId),
    tag: b.tag,
    hint: b.hint,
    then: b.then,
    why,
    variants,
    variantNotes,
    variant: chosen,
    hit
  }
}

function suggestionBase(s: Suggestion, ctx: PreviewContext): Base {
  const chords = suggestionChords(s)
  const first = chords[0]
  const vl = voiceLead(ctx.current, canonicalTones(first.root, TYPE_BY_ID[first.typeId]))
  const names = chords.map((c) => chordName(c.root, c.typeId, ctx.spelling, ctx.key))
  const moves = vl.moves.filter((m) => m.from !== null && m.to !== null && m.from !== m.to) as { from: number; to: number }[]
  const why =
    ctx.key && ctx.stageChord
      ? explainSuggestion(s, { root: ctx.stageChord.root, typeId: ctx.stageChord.typeId }, ctx.key, namesFor(ctx.spelling, ctx.key))
      : []
  return {
    id: s.id,
    kind: 'suggestion',
    root: first.root,
    typeId: first.typeId,
    bass: null,
    name: names.join(' – '),
    firstName: names[0],
    tag: s.tag,
    hint: s.hint,
    then: names.length > 1 ? names.slice(1).join(' – ') : null,
    why,
    auto: ctx.current.length ? { label: 'nah am griff', notes: vl.notes, moves, distance: vl.distance } : null,
    anchor: center(ctx.current.length ? ctx.current : vl.notes)
  }
}

function extensionBase(e: Extension, ctx: PreviewContext): Base {
  const note = placeAdded(ctx.current, e.add)
  const notes = [...new Set([...ctx.current, note])].sort((a, b) => a - b)
  const name = chordName(e.root, e.typeId, ctx.spelling, ctx.key)
  const why = ctx.stageChord ? explainExtension(e, { root: ctx.stageChord.root, typeId: ctx.stageChord.typeId }, ctx.key, namesFor(ctx.spelling, ctx.key)) : []
  return {
    id: e.id,
    kind: 'extension',
    root: e.root,
    typeId: e.typeId,
    bass: ctx.stageChord && ctx.stageChord.bass !== ctx.stageChord.root ? ctx.stageChord.bass : null,
    name,
    firstName: name,
    tag: `+${e.label}`,
    hint: e.hint,
    then: null,
    why,
    auto: { label: 'dein griff + 1', notes },
    anchor: center(notes)
  }
}

function chordBase(
  id: string,
  kind: PreviewKind,
  chord: { root: number; typeId: string; bass: number | null },
  ctx: PreviewContext,
  auto: Base['auto'],
  tag: string
): Base {
  const name = chordName(chord.root, chord.typeId, ctx.spelling, ctx.key, chord.bass)
  return {
    id,
    kind,
    root: chord.root,
    typeId: chord.typeId,
    bass: chord.bass,
    name,
    firstName: name,
    tag,
    hint: '',
    then: null,
    why: explainChord(chord.root, chord.typeId, ctx.key, namesFor(ctx.spelling, ctx.key)),
    auto,
    anchor: auto ? center(auto.notes) : 60
  }
}

/** Vorschau zu einer ID: Vorschlag, Erweiterung, Nachschlagen, gespielter Akkord oder Verlaufseintrag */
export function buildPreview(id: string | null, ctx: PreviewContext): Preview | null {
  if (!id) return null
  if (id === 'lookup') {
    if (!ctx.lookup) return null
    return finish(chordBase('lookup', 'lookup', ctx.lookup, ctx, null, 'nachgeschlagen'), ctx)
  }
  if (id === 'stage') {
    const c = ctx.stageChord
    if (!c || !ctx.current.length) return null
    return finish(
      chordBase('stage', 'stage', { root: c.root, typeId: c.typeId, bass: c.bass === c.root ? null : c.bass }, ctx, { label: 'wie gespielt', notes: ctx.current }, 'andere griffe'),
      ctx
    )
  }
  if (id.startsWith('hist:')) {
    const e = ctx.history.find((x) => `hist:${x.id}` === id)
    if (!e) return null
    return finish(
      chordBase(id, 'history', { root: e.root, typeId: e.typeId, bass: e.bass === e.root ? null : e.bass }, ctx, { label: 'wie gespielt', notes: [...e.notes].sort((a, b) => a - b) }, 'aus dem verlauf'),
      ctx
    )
  }
  const ext = ctx.exts.find((e) => e.id === id)
  if (ext) return finish(extensionBase(ext, ctx), ctx)
  const sug = ctx.groups.flatMap((g) => g.items).find((i) => i.id === id)
  return sug ? finish(suggestionBase(sug, ctx), ctx) : null
}

/** Griff-Vorschau für die Oberfläche: worauf die Maus zeigt oder was angeheftet ist, sonst ein Tipp */
export function useFocusPreview(): { preview: Preview | null; tip: Preview | null } {
  const s = useStore(
    useShallow((st) => ({
      groups: st.groups,
      exts: st.extensions,
      hoverId: st.hoverId,
      pinId: st.pinId,
      stage: st.stage,
      spelling: st.settings.spelling,
      lookup: st.lookup,
      history: st.history,
      variant: st.variant
    }))
  )
  const key = useStore((st) => effectiveKey(st))
  return useMemo(() => {
    const c = s.stage.view.chord
    const ctx: PreviewContext = {
      groups: s.groups,
      exts: s.exts,
      current: s.stage.notes,
      spelling: s.spelling,
      key,
      stageChord: c ? { root: c.root, typeId: c.type.id, bass: c.bass } : null,
      lookup: s.lookup?.chord ?? null,
      history: s.history,
      variant: s.variant
    }
    const preview = buildPreview(s.hoverId ?? s.pinId, ctx)
    const first = s.groups.find((g) => g.items.length)?.items[0]
    const tip = !preview && first && c ? buildPreview(first.id, ctx) : null
    return { preview, tip }
  }, [s, key])
}

/** Kurzform für Stellen ohne Hook (z. B. MIDI-Out beim Klick) */
export function extensionNotes(e: Extension, current: number[]): number[] {
  const note = placeAdded(current, e.add)
  return [...new Set([...current, note])].sort((a, b) => a - b)
}
