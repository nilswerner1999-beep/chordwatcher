import { describe, expect, it } from 'vitest'
import {
  analyzeNumeral,
  chordName,
  chordScale,
  type ChordEvent,
  estimateKey,
  findPatterns,
  type Key,
  keyName,
  pcName,
  spellChord,
  suggest,
  TYPE_BY_ID,
  canonicalTones,
  typeTones,
  voiceLead
} from '@/engine'

const C: Key = { tonic: 0, mode: 'major' }
const nameOf = (root: number, typeId: string) => pcName(root) + TYPE_BY_ID[typeId].suffix

describe('Stufen und Funktionen', () => {
  const major: [number, string, string, string][] = [
    [0, 'maj7', 'Imaj7', 'tonic'],
    [2, 'm7', 'ii7', 'subdominant'],
    [4, 'm7', 'iii7', 'tonic'],
    [5, 'maj7', 'IVmaj7', 'subdominant'],
    [7, '7', 'V7', 'dominant'],
    [9, 'm7', 'vi7', 'tonic'],
    [11, 'm7b5', 'viiø7', 'dominant'],
    [11, 'dim', 'vii°', 'dominant']
  ]
  const minor: [number, string, string][] = [
    [0, 'min', 'i'],
    [2, 'dim', 'ii°'],
    [3, 'maj', 'III'],
    [5, 'min', 'iv'],
    [7, 'min', 'v'],
    [7, '7', 'V7'],
    [8, 'maj', 'VI'],
    [10, 'maj', 'VII']
  ]
  for (let tonic = 0; tonic < 12; tonic++) {
    it(`alle diatonischen Stufen in ${pcName(tonic)} Major`, () => {
      for (const [rel, type, numeral, func] of major) {
        const n = analyzeNumeral((tonic + rel) % 12, type, { tonic, mode: 'major' })
        expect(n.numeral).toBe(numeral)
        expect(n.func).toBe(func)
        expect(n.category).toBe('diatonic')
      }
    })
    it(`alle diatonischen Stufen in ${pcName(tonic)} Minor`, () => {
      for (const [rel, type, numeral] of minor) {
        const n = analyzeNumeral((tonic + rel) % 12, type, { tonic, mode: 'minor' })
        expect(n.numeral).toBe(numeral)
        expect(n.category).toBe('diatonic')
      }
    })
  }

  it('Zwischendominanten in C Major', () => {
    expect(analyzeNumeral(9, '7', C).numeral).toBe('V7/ii')
    expect(analyzeNumeral(2, '7', C).numeral).toBe('V7/V')
    expect(analyzeNumeral(4, '7', C).numeral).toBe('V7/vi')
    expect(analyzeNumeral(11, '7', C).numeral).toBe('V7/iii')
    expect(analyzeNumeral(0, '7', C).numeral).toBe('V7/IV')
    expect(analyzeNumeral(9, 'maj', C).numeral).toBe('V/ii')
    expect(analyzeNumeral(9, '7', C).label).toBe('zwischendominante')
  })
  it('Tritonus-Ersatz', () => {
    expect(analyzeNumeral(1, '7', C).numeral).toBe('subV7')
    expect(analyzeNumeral(3, '7', C).numeral).toBe('subV7/ii')
    expect(analyzeNumeral(8, '7', C).numeral).toBe('subV7/V')
  })
  it('Entlehnungen aus C Minor', () => {
    expect(analyzeNumeral(5, 'min', C).numeral).toBe('iv')
    expect(analyzeNumeral(5, 'm6', C).numeral).toBe('iv6')
    expect(analyzeNumeral(8, 'maj', C).numeral).toBe('♭VI')
    expect(analyzeNumeral(10, '7', C).numeral).toBe('♭VII7')
    expect(analyzeNumeral(3, 'maj7', C).numeral).toBe('♭IIImaj7')
    expect(analyzeNumeral(2, 'm7b5', C).numeral).toBe('iiø7')
    expect(analyzeNumeral(8, 'maj', C).label).toBe('geliehen aus C Minor')
  })
  it('Leittonakkorde', () => {
    expect(analyzeNumeral(1, 'dim7', C).numeral).toBe('vii°7/ii')
    expect(analyzeNumeral(6, 'dim7', C).numeral).toBe('vii°7/V')
    expect(analyzeNumeral(8, 'dim7', C).numeral).toBe('vii°7/vi')
  })
})

describe('Schreibweisen', () => {
  const F: Key = { tonic: 5, mode: 'major' }
  it('# als Standard, ♭ und nach Tonart per Umschalter', () => {
    expect(chordName(10, 'maj', 'sharp', F)).toBe('A#')
    expect(chordName(10, 'maj', 'flat', F)).toBe('Bb')
    expect(chordName(10, 'maj', 'key', F)).toBe('Bb')
  })
  it('Akkordtöne tonart-korrekt', () => {
    const a7 = spellChord(9, '7', null, 'key', C)
    expect([...a7.tones.values()].sort()).toEqual(['A', 'C#', 'E', 'G'])
    const cm7 = spellChord(0, 'm7', null, 'key', { tonic: 3, mode: 'major' })
    expect(cm7.symbol).toBe('Cm7')
    expect([...cm7.tones.values()].sort()).toEqual(['Bb', 'C', 'Eb', 'G'])
    const gsm7 = spellChord(8, 'm7', null, 'key', { tonic: 4, mode: 'major' })
    expect(gsm7.symbol).toBe('G#m7')
    expect(chordName(1, '7', 'key', C)).toBe('Db7')
    expect(chordName(1, 'dim7', 'key', C)).toBe('C#°7')
    expect(chordName(8, 'maj', 'key', C)).toBe('Ab')
  })
  it('Tonartnamen in allen Schreibweisen', () => {
    expect(keyName({ tonic: 10, mode: 'major' }, 'sharp')).toBe('A# Major')
    expect(keyName({ tonic: 10, mode: 'major' }, 'key')).toBe('Bb Major')
    expect(keyName({ tonic: 6, mode: 'minor' }, 'key')).toBe('F# Minor')
  })
})

describe('Vorschläge zu Dm7 in C Major', () => {
  const groups = suggest({ key: C, current: { root: 2, typeId: 'm7' }, nameOf, tonicName: 'C' })
  const g = (id: string) => groups.find((x) => x.id === id)?.items ?? []
  it('naheliegend: G7, Em7, Fmaj7', () => {
    expect(g('next').map((s) => nameOf(s.root, s.typeId))).toEqual(['G7', 'Em7', 'Fmaj7'])
    expect(g('next')[0].numeral).toBe('V7')
  })
  it('Zwischendominanten: A7 → Dm7, D7 → G7', () => {
    expect(g('secondary').map((s) => [nameOf(s.root, s.typeId), s.numeral, s.hint])).toEqual([
      ['A7', 'V7/ii', 'zielt auf Dm7'],
      ['D7', 'V7/V', 'zielt auf G7']
    ])
  })
  it('Tritonus-Ersatz: C#7 statt G7, D#7 statt A7', () => {
    expect(g('tritone').map((s) => [nameOf(s.root, s.typeId), s.numeral])).toEqual([
      ['C#7', 'subV7'],
      ['D#7', 'subV7/ii']
    ])
  })
  it('ii–V davor: Em7 – A7', () => {
    const s = g('iiV')[0]
    expect(nameOf(s.root, s.typeId)).toBe('Em7')
    expect(nameOf(s.chain[0].root, s.chain[0].typeId)).toBe('A7')
    expect(s.hint).toBe('landet auf Dm7')
  })
  it('geliehen: Fm6 und A#7 (Backdoor)', () => {
    expect(g('borrowed').map((s) => [nameOf(s.root, s.typeId), s.numeral])).toEqual([
      ['Fm6', 'iv6'],
      ['A#7', '♭VII7']
    ])
  })
  it('verminderter Durchgang: C#°7', () => {
    expect(g('passing').map((s) => nameOf(s.root, s.typeId))).toEqual(['C#°7'])
  })
  it('weitere Zwischendominanten über alle Ziele', () => {
    const fromG = suggest({ key: C, current: { root: 7, typeId: '7' }, nameOf, tonicName: 'C' })
    const sec = fromG.find((x) => x.id === 'secondary')!.items.map((s) => nameOf(s.root, s.typeId))
    expect(sec).toContain('E7') // V7/vi über den Trugschluss nach Am
    const fromAm = suggest({ key: C, current: { root: 9, typeId: 'm7' }, nameOf, tonicName: 'C' })
    expect(fromAm.find((x) => x.id === 'secondary')!.items[0].numeral).toBe('V7/vi')
  })
})

describe('Tonart-Erkennung', () => {
  const T = (tonic: number, mode: Key['mode']): Key => ({ tonic, mode })
  const ev = (root: number, typeId: string): ChordEvent => ({ root, typeId, pcs: typeTones(root, TYPE_BY_ID[typeId], false), weight: 1 })
  const cases: [string, ChordEvent[], Key][] = [
    ['C: I–IV–V–I', [ev(0, 'maj'), ev(5, 'maj'), ev(7, 'maj'), ev(0, 'maj')], T(0, 'major')],
    ['C: I–vi–IV–V', [ev(0, 'maj'), ev(9, 'min'), ev(5, 'maj'), ev(7, 'maj')], T(0, 'major')],
    ['C: ii–V–I', [ev(2, 'm7'), ev(7, '7'), ev(0, 'maj7')], T(0, 'major')],
    ['C: I–V–vi–IV', [ev(0, 'maj'), ev(7, 'maj'), ev(9, 'min'), ev(5, 'maj')], T(0, 'major')],
    ['C: Jazz-Turnaround', [ev(2, 'm7'), ev(7, '7'), ev(0, 'maj7'), ev(9, 'm7'), ev(2, 'm7'), ev(7, '7'), ev(0, 'maj7')], T(0, 'major')],
    ['G: I–IV–V–I', [ev(7, 'maj'), ev(0, 'maj'), ev(2, 'maj'), ev(7, 'maj')], T(7, 'major')],
    ['G: ii–V–I', [ev(9, 'm7'), ev(2, '7'), ev(7, 'maj7')], T(7, 'major')],
    ['G: I–vi–IV–V', [ev(7, 'maj'), ev(4, 'min'), ev(0, 'maj'), ev(2, 'maj')], T(7, 'major')],
    ['F: I–IV–V7–I', [ev(5, 'maj'), ev(10, 'maj'), ev(0, '7'), ev(5, 'maj')], T(5, 'major')],
    ['F: ii–V–I', [ev(7, 'm7'), ev(0, '7'), ev(5, 'maj7')], T(5, 'major')],
    ['F: I–vi–IV–V', [ev(5, 'maj'), ev(2, 'min'), ev(10, 'maj'), ev(0, 'maj')], T(5, 'major')],
    ['D: I–IV–V–I', [ev(2, 'maj'), ev(7, 'maj'), ev(9, 'maj'), ev(2, 'maj')], T(2, 'major')],
    ['D: I–vi–IV–V', [ev(2, 'maj'), ev(11, 'min'), ev(7, 'maj'), ev(9, 'maj')], T(2, 'major')],
    ['Bb: I–IV–V7–I', [ev(10, 'maj'), ev(3, 'maj'), ev(5, '7'), ev(10, 'maj')], T(10, 'major')],
    ['E: I–IV–V7–I', [ev(4, 'maj'), ev(9, 'maj'), ev(11, '7'), ev(4, 'maj')], T(4, 'major')],
    ['Eb: I–IV–V7–I', [ev(3, 'maj'), ev(8, 'maj'), ev(10, '7'), ev(3, 'maj')], T(3, 'major')],
    ['Ab: I–IV–V7–I', [ev(8, 'maj'), ev(1, 'maj'), ev(3, '7'), ev(8, 'maj')], T(8, 'major')],
    ['a: i–iv–V–i', [ev(9, 'min'), ev(2, 'min'), ev(4, 'maj'), ev(9, 'min')], T(9, 'minor')],
    ['a: andalusisch', [ev(9, 'min'), ev(7, 'maj'), ev(5, 'maj'), ev(4, 'maj')], T(9, 'minor')],
    ['a: i–iv–V7–i', [ev(9, 'min'), ev(2, 'min'), ev(4, '7'), ev(9, 'min')], T(9, 'minor')],
    ['e: i–iv–V7–i', [ev(4, 'min'), ev(9, 'min'), ev(11, '7'), ev(4, 'min')], T(4, 'minor')],
    ['d: i–iv–V7–i', [ev(2, 'min'), ev(7, 'min'), ev(9, '7'), ev(2, 'min')], T(2, 'minor')],
    ['c: i–iv–V7–i', [ev(0, 'min'), ev(5, 'min'), ev(7, '7'), ev(0, 'min')], T(0, 'minor')],
    ['f#: i–iv–V7–i', [ev(6, 'min'), ev(11, 'min'), ev(1, '7'), ev(6, 'min')], T(6, 'minor')],
    ['c: i–VI–VII–i', [ev(0, 'min'), ev(8, 'maj'), ev(10, 'maj'), ev(0, 'min')], T(0, 'minor')],
    ['e: i–VI–VII–i', [ev(4, 'min'), ev(0, 'maj'), ev(2, 'maj'), ev(4, 'min')], T(4, 'minor')]
  ]
  it('erkennt mindestens 90 % der Folgen richtig', () => {
    const wrong: string[] = []
    for (const [name, events, expected] of cases) {
      const est = estimateKey(events)
      if (!est || est.key.tonic !== expected.tonic || est.key.mode !== expected.mode) {
        wrong.push(`${name} → ${est ? keyName(est.key) : 'nichts'}`)
      }
    }
    const rate = 1 - wrong.length / cases.length
    if (rate < 0.9) throw new Error(`Trefferquote ${(rate * 100).toFixed(0)} %. Falsch: ${wrong.join('; ')}`)
    expect(rate).toBeGreaterThanOrEqual(0.9)
  })
  it('liefert eine Sicherheit zwischen 0 und 1', () => {
    const est = estimateKey(cases[0][1])!
    expect(est.confidence).toBeGreaterThan(0.3)
    expect(est.confidence).toBeLessThanOrEqual(1)
  })
})

describe('Stimmführung', () => {
  it('Dm7 → G7: D und F bleiben, A → G, C → B', () => {
    const vl = voiceLead([50, 53, 57, 60], canonicalTones(7, TYPE_BY_ID['7']))
    expect(vl.notes).toEqual([50, 53, 55, 59])
    expect(vl.common).toEqual([50, 53])
    expect(vl.distance).toBe(3)
  })
  it('ergänzt fehlende Töne', () => {
    const vl = voiceLead([48, 52, 55], canonicalTones(5, TYPE_BY_ID['maj7']))
    expect(new Set(vl.notes.map((n) => n % 12))).toEqual(new Set([5, 9, 0, 4]))
  })
})

describe('Skalen', () => {
  const name = (root: number, typeId: string, key: Key | null = C) => {
    const info = key ? analyzeNumeral(root, typeId, key) : undefined
    return chordScale(root, typeId, key, info).name
  }
  it('diatonische Modi in C Major', () => {
    expect(name(0, 'maj7')).toBe('Ionian')
    expect(name(2, 'm7')).toBe('Dorian')
    expect(name(4, 'm7')).toBe('Phrygian')
    expect(name(5, 'maj7')).toBe('Lydian')
    expect(name(7, '7')).toBe('Mixolydian')
    expect(name(9, 'm7')).toBe('Aeolian')
    expect(name(11, 'm7b5')).toBe('Locrian')
  })
  it('Zwischendominanten und Sonderfälle', () => {
    expect(name(9, '7')).toBe('Mixolydian b13')
    expect(name(4, '7')).toBe('Phrygian Dominant')
    expect(name(1, '7')).toBe('Lydian Dominant')
    expect(name(10, '7')).toBe('Lydian Dominant')
    expect(name(1, 'dim7')).toBe('Whole-Half Diminished')
    expect(name(7, '7b9')).toBe('Half-Whole Diminished')
    expect(name(4, '7b9')).toBe('Phrygian Dominant')
    expect(name(8, 'maj7')).toBe('Lydian')
    expect(name(5, 'm6')).toBe('Melodic Minor')
  })
})

describe('Muster im Verlauf', () => {
  it('angefangener Turnaround', () => {
    const r = findPatterns(['I', 'vi', 'ii'], 'major')
    expect(r.partial?.name).toBe('turnaround')
    expect(r.partial?.missing).toBe('V')
  })
  it('ii–V–I komplett', () => {
    expect(findPatterns(['IV', 'ii', 'V', 'I'], 'major').complete?.name).toBe('ii–V–I')
  })
  it('andalusische Kadenz', () => {
    expect(findPatterns(['i', 'VII', 'VI', 'V'], 'minor').complete?.name).toBe('andalusische kadenz')
  })
})
