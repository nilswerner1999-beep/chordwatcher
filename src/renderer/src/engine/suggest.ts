import { type ChordType, TYPE_BY_ID } from './chordTypes'
import { type Key } from './key'
import { analyzeNumeral, type NumeralInfo } from './numerals'
import { pc, type PC } from './pitch'

export type GroupId = 'next' | 'secondary' | 'tritone' | 'iiV' | 'borrowed' | 'passing'

export interface ChordRef {
  root: PC
  typeId: string
}

export interface Suggestion {
  id: string
  group: GroupId
  /** Akkord, der gespielt werden soll (bei ii–V der erste) */
  root: PC
  typeId: string
  /** weitere Akkorde einer Kette (ii–V: der V-Akkord) */
  chain: ChordRef[]
  numeral: string
  /** kurzer Bezug für die Liste, z. B. 'V7 → Dm7', 'statt G7' */
  tag: string
  hint: string
}

export interface SuggestionGroup {
  id: GroupId
  title: string
  items: Suggestion[]
}

export interface SuggestContext {
  key: Key
  current: ChordRef
  /** gegriffene PCs des aktuellen Akkords (für den Diatonik-Check) */
  currentPcs?: PC[]
  /** Septakkorde vorschlagen? Standard: wie der aktuelle Akkord */
  sevenths?: boolean
  /** Namensgeber in der aktuellen Schreibweise */
  nameOf: (root: PC, typeId: string) => string
  /** Name der Tonika (für Hinweise) */
  tonicName: string
}

export const GROUP_TITLES: Record<GroupId, string> = {
  next: 'naheliegend',
  secondary: 'zwischendominanten',
  tritone: 'tritonus-ersatz',
  iiV: 'ii–V davor',
  borrowed: 'geliehen',
  passing: 'verminderter durchgang'
}

// Diatonische Akkorde: Halbtöne über Tonika → [Dreiklang, Septakkord]
const DIATONIC_MAJOR: Record<number, [string, string]> = {
  0: ['maj', 'maj7'],
  2: ['min', 'm7'],
  4: ['min', 'm7'],
  5: ['maj', 'maj7'],
  7: ['maj', '7'],
  9: ['min', 'm7'],
  11: ['dim', 'm7b5']
}
const DIATONIC_MINOR: Record<number, [string, string]> = {
  0: ['min', 'm7'],
  2: ['dim', 'm7b5'],
  3: ['maj', 'maj7'],
  5: ['min', 'm7'],
  7: ['maj', '7'],
  8: ['maj', 'maj7'],
  10: ['maj', '7']
}

// typische Folgen: aktuelle Stufe → nächste Stufen (Halbtöne über Tonika)
const NEXT_MAJOR: Record<number, number[]> = {
  0: [5, 7, 9, 2],
  2: [7, 4, 5],
  4: [9, 5, 2],
  5: [7, 0, 2, 9],
  7: [0, 9, 5],
  9: [5, 2, 7, 4],
  11: [0, 4]
}
const NEXT_MINOR: Record<number, number[]> = {
  0: [5, 8, 10, 7],
  2: [7, 0],
  3: [8, 10, 5],
  5: [7, 0, 10, 8],
  7: [0, 8],
  8: [3, 10, 5, 2],
  10: [3, 0, 8]
}

const NEXT_AFTER_BORROWED: Record<string, number[]> = {
  iv: [0, 7, 2],
  '♭VI': [7, 0, 5],
  '♭VII': [0, 5, 7],
  '♭III': [5, 2, 0],
  i: [5, 7, 0],
  'ii°': [7, 0],
  v: [0, 5],
  '♭II': [7, 0],
  IV: [0, 7, 10],
  I: [5, 0],
  ii: [7, 0],
  '#vi°': [7, 0]
}

const HINT_MAJOR: Record<number, string> = {
  0: 'ruhe, zuhause',
  2: 'leitet zur dominante',
  4: 'weich weiter',
  5: 'öffnet den klang',
  7: 'will heim nach {tonic}',
  9: 'moll-farbe',
  11: 'drängt zur tonika'
}
const HINT_MINOR: Record<number, string> = {
  0: 'ruhe, zuhause',
  2: 'spannung vor V',
  3: 'hellt nach dur auf',
  5: 'dunkle subdominante',
  7: 'will heim nach {tonic}',
  8: 'weit und warm',
  10: 'zieht weiter'
}

const BORROW_HINT: Record<string, string> = {
  iv: 'bittersüß',
  '♭VII7': 'backdoor nach {tonic}',
  '♭VII': 'rockig, mixolydisch',
  '♭VI': 'episch, filmisch',
  '♭III': 'hell und kantig',
  'ii°': 'moll-farbe vor V',
  i: 'dunkle tonika',
  IV: 'dorisch hell',
  I: 'picardie-schluss',
  ii: 'weicher vorhalt',
  '♭II': 'neapolitanisch'
}

const isMajorOrMinor = (t: ChordType) => t.family === 'major' || t.family === 'minor' || t.family === 'dominant'

function diatonicChord(key: Key, rel: number, sevenths: boolean): ChordRef | null {
  const table = key.mode === 'major' ? DIATONIC_MAJOR : DIATONIC_MINOR
  const q = table[rel]
  if (!q) return null
  return { root: pc(key.tonic + rel), typeId: sevenths ? q[1] : q[0] }
}

const same = (a: ChordRef, b: ChordRef) => a.root === b.root && a.typeId === b.typeId

/**
 * Vorschläge zum aktuellen Akkord, gruppiert wie in der Oberfläche.
 * Rein regelbasiert; die Reihenfolge innerhalb einer Gruppe ist die Empfehlung.
 */
export function suggest(ctx: SuggestContext): SuggestionGroup[] {
  const { key, current, nameOf, tonicName } = ctx
  const curType = TYPE_BY_ID[current.typeId]
  const sevenths = ctx.sevenths ?? curType.seventh
  const info = analyzeNumeral(current.root, curType, key, ctx.currentPcs)
  const used: ChordRef[] = [current]
  const fill = (s: string, extra: Record<string, string> = {}) =>
    s.replace('{tonic}', tonicName).replace(/\{(\w+)\}/g, (_, k) => extra[k] ?? '')

  const make = (group: GroupId, ref: ChordRef, hint: string, chain: ChordRef[] = [], tag?: string): Suggestion => {
    const n = analyzeNumeral(ref.root, ref.typeId, key)
    const chainNumerals = chain.map((c) => analyzeNumeral(c.root, c.typeId, key).numeral)
    const numeral = [n.numeral, ...chainNumerals].join('–')
    return {
      id: `${group}:${ref.root}:${ref.typeId}:${chain.map((c) => c.root + c.typeId).join(',')}`,
      group,
      root: ref.root,
      typeId: ref.typeId,
      chain,
      numeral,
      tag: tag ?? numeral,
      hint
    }
  }
  const take = (ref: ChordRef | null): ref is ChordRef => {
    if (!ref || used.some((u) => same(u, ref))) return false
    used.push(ref)
    return true
  }

  // 1. naheliegend
  const nextRels = nextDegrees(key, info)
  const next: Suggestion[] = []
  const hints = key.mode === 'major' ? HINT_MAJOR : HINT_MINOR
  for (const rel of nextRels) {
    const ref = diatonicChord(key, rel, sevenths || rel === 7)
    if (!take(ref)) continue
    let hint = fill(hints[rel] ?? '')
    if (info.degree === 7 && info.category === 'diatonic' && rel === 9 && key.mode === 'major') hint = 'trugschluss'
    if (info.degree === 7 && info.category === 'diatonic' && rel === 0) hint = 'auflösung nach hause'
    next.push(make('next', ref, hint))
    if (next.length === 3) break
  }

  // 2. Zwischendominanten: zum aktuellen Akkord und zum wahrscheinlichsten Ziel
  const secondary: Suggestion[] = []
  const dominantTargets: ChordRef[] = []
  if (isMajorOrMinor(curType) && curType.family !== 'dominant' && !(info.degree === 0 && info.category === 'diatonic')) {
    dominantTargets.push(current)
  }
  for (const s of next) {
    const t = TYPE_BY_ID[s.typeId]
    if (t.family === 'major' || t.family === 'minor' || t.family === 'dominant') {
      if (pc(s.root - key.tonic) !== 0) dominantTargets.push({ root: s.root, typeId: s.typeId })
    }
  }
  for (const target of dominantTargets) {
    const ref = { root: pc(target.root + 7), typeId: '7' }
    if (!take(ref)) continue
    const tName = nameOf(target.root, target.typeId)
    secondary.push(make('secondary', ref, `zielt auf ${tName}`, [], `V7 → ${tName}`))
    if (secondary.length === 2) break
  }

  // 3. Tritonus-Ersatz für die Dominanten aus 1. und 2.
  const tritone: Suggestion[] = []
  const dominants: { dom: ChordRef; target: PC }[] = []
  for (const s of next) {
    if (pc(s.root - key.tonic) === 7) dominants.push({ dom: { root: s.root, typeId: '7' }, target: key.tonic })
  }
  if (info.degree === 7 && info.category === 'diatonic') dominants.push({ dom: { root: current.root, typeId: '7' }, target: key.tonic })
  for (const s of secondary) dominants.push({ dom: { root: s.root, typeId: '7' }, target: pc(s.root - 7) })
  for (const d of dominants) {
    const ref = { root: pc(d.dom.root + 6), typeId: '7' }
    if (!take(ref)) continue
    const domName = nameOf(d.dom.root, '7')
    const hint = d.target === key.tonic ? `statt ${domName}, rutscht nach ${tonicName}` : `statt ${domName}, bass fällt chromatisch`
    tritone.push(make('tritone', ref, hint, [], `statt ${domName}`))
    if (tritone.length === 2) break
  }

  // 4. ii–V in den aktuellen Akkord
  const iiV: Suggestion[] = []
  if (isMajorOrMinor(curType) && curType.family !== 'dominant') {
    const targetMinor = curType.family === 'minor'
    const iiRoot = pc(current.root + 2)
    const vRoot = pc(current.root + 7)
    const m7Diatonic = analyzeNumeral(iiRoot, 'm7', key).category === 'diatonic'
    const ii: ChordRef = { root: iiRoot, typeId: targetMinor && !m7Diatonic ? 'm7b5' : 'm7' }
    const v: ChordRef = { root: vRoot, typeId: '7' }
    const cName = nameOf(current.root, current.typeId)
    iiV.push(make('iiV', ii, `landet auf ${cName}`, [v], `ii–V → ${cName}`))
  }

  // 5. Entlehnungen
  const borrowed: Suggestion[] = []
  for (const b of borrowOrder(key, info)) {
    const ref = { root: pc(key.tonic + b.rel), typeId: sevenths ? b.seventh : b.triad }
    if (ref.root === current.root && TYPE_BY_ID[ref.typeId].family === curType.family) continue
    if (!take(ref)) continue
    const n = analyzeNumeral(ref.root, ref.typeId, key)
    const hintKey = n.base === '♭VII' && TYPE_BY_ID[ref.typeId].family === 'dominant' ? '♭VII7' : n.base
    borrowed.push(make('borrowed', ref, fill(BORROW_HINT[hintKey] ?? BORROW_HINT[b.base] ?? '')))
    if (borrowed.length === 2) break
  }

  // 6. verminderter Durchgang
  const passing: Suggestion[] = []
  const first = next[0]
  if (first && pc(first.root - current.root) === 2) {
    const ref = { root: pc(current.root + 1), typeId: 'dim7' }
    if (take(ref))
      passing.push(
        make('passing', ref, `zwischen ${nameOf(current.root, current.typeId)} und ${nameOf(first.root, first.typeId)}`, [], `°7 → ${nameOf(first.root, first.typeId)}`)
      )
  }
  if (passing.length === 0 && isMajorOrMinor(curType)) {
    const ref = { root: pc(current.root - 1), typeId: 'dim7' }
    if (take(ref)) passing.push(make('passing', ref, `chromatisch zu ${nameOf(current.root, current.typeId)}`, [], `°7 → ${nameOf(current.root, current.typeId)}`))
  }

  const groups: SuggestionGroup[] = [
    { id: 'next', title: GROUP_TITLES.next, items: next },
    { id: 'secondary', title: GROUP_TITLES.secondary, items: secondary },
    { id: 'tritone', title: GROUP_TITLES.tritone, items: tritone },
    { id: 'iiV', title: GROUP_TITLES.iiV, items: iiV },
    { id: 'borrowed', title: key.mode === 'major' ? `geliehen aus ${tonicName} Minor` : `geliehen aus ${tonicName} Major`, items: borrowed },
    { id: 'passing', title: GROUP_TITLES.passing, items: passing }
  ]
  return groups.filter((g) => g.items.length > 0)
}

function nextDegrees(key: Key, info: NumeralInfo): number[] {
  const table = key.mode === 'major' ? NEXT_MAJOR : NEXT_MINOR
  switch (info.category) {
    case 'diatonic':
      return table[info.degree] ?? [0, 7, 5]
    case 'secondary':
    case 'leading':
    case 'subV':
      return [info.target ?? 0, 0, 7]
    case 'borrowed':
      return NEXT_AFTER_BORROWED[info.base] ?? [0, 7]
    default:
      return [0, 7, 5]
  }
}

interface BorrowOption {
  base: string
  rel: number
  triad: string
  seventh: string
}

const MAJOR_BORROWS: Record<string, BorrowOption> = {
  iv: { base: 'iv', rel: 5, triad: 'min', seventh: 'm6' },
  '♭VII': { base: '♭VII', rel: 10, triad: 'maj', seventh: '7' },
  '♭VI': { base: '♭VI', rel: 8, triad: 'maj', seventh: 'maj7' },
  '♭III': { base: '♭III', rel: 3, triad: 'maj', seventh: 'maj7' },
  'ii°': { base: 'ii°', rel: 2, triad: 'dim', seventh: 'm7b5' },
  i: { base: 'i', rel: 0, triad: 'min', seventh: 'm7' }
}
const MINOR_BORROWS: Record<string, BorrowOption> = {
  IV: { base: 'IV', rel: 5, triad: 'maj', seventh: '7' },
  '♭II': { base: '♭II', rel: 1, triad: 'maj', seventh: 'maj7' },
  I: { base: 'I', rel: 0, triad: 'maj', seventh: 'maj7' },
  ii: { base: 'ii', rel: 2, triad: 'min', seventh: 'm7' }
}

function borrowOrder(key: Key, info: NumeralInfo): BorrowOption[] {
  if (key.mode === 'major') {
    const order: Record<number, string[]> = {
      0: ['♭VII', '♭VI', 'iv'],
      2: ['iv', '♭VII', '♭VI'],
      4: ['iv', '♭III', '♭VII'],
      5: ['iv', '♭VII', '♭VI'],
      7: ['♭VI', 'iv', '♭VII'],
      9: ['♭VI', '♭VII', 'iv'],
      11: ['♭VI', 'iv', '♭VII']
    }
    const names = info.category === 'diatonic' ? order[info.degree] ?? ['iv', '♭VII', '♭VI'] : ['♭VII', '♭VI', 'iv', '♭III']
    return [...names, 'ii°', '♭III', 'i'].map((n) => MAJOR_BORROWS[n])
  }
  const order: Record<number, string[]> = {
    0: ['IV', '♭II', 'ii'],
    5: ['♭II', 'I', 'ii'],
    7: ['I', 'IV', '♭II'],
    8: ['♭II', 'IV', 'I']
  }
  const names = (info.category === 'diatonic' ? order[info.degree] : undefined) ?? ['IV', '♭II', 'I', 'ii']
  return [...names, 'IV', '♭II', 'I', 'ii'].map((n) => MINOR_BORROWS[n])
}

/** Alle Akkorde eines Vorschlags (für Geister-Töne und MIDI-Out) */
export const suggestionChords = (s: Suggestion): ChordRef[] => [{ root: s.root, typeId: s.typeId }, ...s.chain]
