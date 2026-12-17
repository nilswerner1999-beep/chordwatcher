import { describe, expect, it } from 'vitest'
import {
  chordName,
  detect,
  type ExplainNames,
  explainChord,
  explainExtension,
  explainSuggestion,
  extensions,
  findClashes,
  type Key,
  keyName,
  midiName,
  parseChord,
  pcName,
  segmentKeys,
  suggest,
  TYPE_BY_ID,
  voicingVariants
} from '@/engine'

const C: Key = { tonic: 0, mode: 'major' }
const names: ExplainNames = {
  chord: (r, t) => chordName(r, t, 'sharp', null),
  note: (p) => pcName(p),
  key: (k) => keyName(k)
}
const show = (p: ReturnType<typeof parseChord>) => (p ? chordName(p.root, p.typeId, 'sharp', null, p.bass) : null)

describe('Akkord nachschlagen: Namen lesen', () => {
  const cases: [string, string | null][] = [
    ['Em9', 'Em9'],
    ['F#m7b5', 'F#m7b5'],
    ['Bbmaj7', 'A#maj7'],
    ['C/E', 'C/E'],
    ['Dm7/G', 'Dm7/G'],
    ['G7b9', 'G7b9'],
    ['Ab6/9', 'G#6/9'],
    ['H7', 'B7'],
    ['cmaj7', 'Cmaj7'],
    ['CΔ', 'Cmaj7'],
    ['CM7', 'Cmaj7'],
    ['C-7', 'Cm7'],
    ['Cmin7', 'Cm7'],
    ['Cø', 'Cm7b5'],
    ['C°7', 'C°7'],
    ['Cdim', 'C°'],
    ['Csus', 'Csus4'],
    ['C7sus', 'C7sus4'],
    ['Caug', 'C+'],
    ['Cm(maj7)', 'Cm(maj7)'],
    ['CmM7', 'Cm(maj7)'],
    ['C13', 'C13'],
    ['Cm11', 'Cm11'],
    ['C7#11', 'C7#11'],
    ['Cadd2', 'Cadd9'],
    ['Db', 'C#'],
    ['E♭m', 'D#m'],
    ['C5', null],
    ['X7', null],
    ['Cfoo', null],
    ['', null]
  ]
  for (const [input, want] of cases) {
    it(`${input || '(leer)'} → ${want}`, () => expect(show(parseChord(input))).toBe(want))
  }
})

describe('Voicing-Varianten', () => {
  const v = (root: number, typeId: string, anchor = 60) =>
    Object.fromEntries(voicingVariants(root, TYPE_BY_ID[typeId], anchor).map((x) => [x.id, x.notes.map((n) => midiName(n)).join(' ')]))
  it('Cmaj7: Grundstellung, Umkehrungen, Drop 2, Shell, Rootless', () => {
    const r = v(0, 'maj7')
    expect(r.close).toBe('C4 E4 G4 B4')
    expect(r.inv1).toBe('E3 G3 B3 C4')
    expect(r.drop2).toBe('C3 G3 B3 E4')
    expect(r.shell).toBe('C3 B3 E4')
    expect(r.rootlessA).toBe('E3 G3 B3 D4')
    expect(r.rootlessB).toBe('B3 D4 E4 G4')
    expect(r.spread).toBe('C2 E3 G3 B3 D4')
  })
  it('G7: Rootless mit 13 statt Quinte', () => {
    const r = v(7, '7')
    expect(r.rootlessA).toBe('B3 E4 F4 A4')
    expect(r.rootlessB).toBe('F3 A3 B3 E4')
  })
  it('Dreiklang: offene Lage, kein Drop 2', () => {
    const r = v(0, 'maj')
    expect(r.open).toBe('C3 G3 E4')
    expect(r.drop2).toBeUndefined()
  })
  it('jede Variante enthält alle Kerntöne bis auf Rootless', () => {
    for (const id of ['maj7', 'm7', '7', 'm7b5', 'dim7', 'maj', 'min', 'sus4']) {
      for (const x of voicingVariants(2, TYPE_BY_ID[id], 60)) {
        expect(x.notes.length).toBeGreaterThanOrEqual(3)
        expect([...x.notes].sort((a, b) => a - b)).toEqual(x.notes)
      }
    }
  })
})

describe('Warum-Erklärung', () => {
  const groups = suggest({ key: C, current: { root: 2, typeId: 'm7' }, nameOf: names.chord, tonicName: 'C' })
  const all = groups.flatMap((g) => g.items)
  const why = (id: string) => explainSuggestion(all.find((s) => s.id.startsWith(id))!, { root: 2, typeId: 'm7' }, C, names).join(' ')
  it('Dm7 → G7: Subdominante zur Dominante, Quintfall', () => {
    expect(why('next:7:7')).toContain('Subdominante zur Dominante')
    expect(why('next:7:7')).toContain('Quintfall')
  })
  it('Zwischendominante A7 → Dm7: Leitton C#', () => {
    const w = why('secondary:9:7')
    expect(w).toContain('Dominante von Dm7')
    expect(w).toContain('C# kommt in C Major nicht vor')
  })
  it('Tritonus-Ersatz teilt die Spannungstöne', () => {
    const s = all.find((x) => x.group === 'tritone')!
    expect(explainSuggestion(s, { root: 2, typeId: 'm7' }, C, names).join(' ')).toMatch(/dieselben Spannungstöne/)
  })
  it('G7 → C: Leitton B steigt nach C, F fällt nach E', () => {
    const g = suggest({ key: C, current: { root: 7, typeId: '7' }, nameOf: names.chord, tonicName: 'C' }).flatMap((x) => x.items)
    const toC = g.find((s) => s.group === 'next' && s.root === 0)!
    expect(explainSuggestion(toC, { root: 7, typeId: '7' }, C, names).join(' ')).toContain('B ist der Leitton und steigt nach C, F fällt nach E')
  })
  it('geliehenes Fm in C: Ab will nach G', () => {
    const g = suggest({ key: C, current: { root: 5, typeId: 'maj' }, nameOf: names.chord, tonicName: 'C' }).flatMap((x) => x.items)
    const fm = g.find((s) => s.group === 'borrowed' && s.root === 5)!
    const w = explainSuggestion(fm, { root: 5, typeId: 'maj' }, C, names).join(' ')
    expect(w).toContain('G# kommt in C Major nicht vor')
    expect(w).toContain('abwärts nach G')
  })
  it('Erweiterung Em7 → Em9 in C: tonartfremd erklärt', () => {
    const e = extensions({ root: 4, type: TYPE_BY_ID.m7, pcs: [4, 7, 11, 2], bass: 4 }, C).find((x) => x.label === '9')!
    expect(explainExtension(e, { root: 4, typeId: 'm7' }, C, names)[0]).toContain('F# liegt nicht in C Major')
  })
  it('nachgeschlagener Akkord: Aufbau und Stufe', () => {
    expect(explainChord(6, 'm7b5', { tonic: 4, mode: 'minor' }, names)).toEqual([
      'F#m7b5: halbvermindert, Töne 1 · b3 · b5 · b7.',
      'In E Minor: iiø7, subdominante.'
    ])
  })
})

describe('Reibungs-Warnung', () => {
  const nm = (n: number) => midiName(n)
  const clash = (notes: number[], root: number, typeId: string) => findClashes(notes, root, TYPE_BY_ID[typeId], nm).map((c) => c.kind + ': ' + c.text)
  it('F über Cmaj7 reibt mit E', () => {
    expect(clash([48, 52, 55, 59, 65], 0, 'maj7')).toEqual(['avoid: F4 reibt mit E3 (kleine None)'])
  })
  it('C E F G als add11: F reibt, Vorschlag #11', () => {
    const r = findClashes([60, 64, 65, 67], 0, TYPE_BY_ID.add11, nm)
    expect(r[0].text).toBe('F4 reibt mit E4 (kleine Sekunde)')
    expect(r[0].fix).toBe('besser F#4 (#11) oder weglassen')
  })
  it('b9 auf der Dominante ist gewollt', () => {
    expect(clash([55, 59, 62, 65, 68], 7, '7b9')).toEqual([])
  })
  it('Cmaj7 eng gegriffen reibt nicht', () => {
    expect(clash([60, 64, 67, 71], 0, 'maj7')).toEqual([])
    expect(clash([64, 67, 71, 72], 0, 'maj7')).toEqual([])
  })
  it('gespielt: C E G B + F wird als Cmaj7(add11) erkannt, F reibt', () => {
    const d = detect([48, 52, 55, 59, 65])
    if (d.kind !== 'chord') throw new Error('kein Akkord')
    expect(chordName(d.best.root, d.best.type.id, 'sharp', null)).toBe('Cmaj7(add11)')
    expect(findClashes([48, 52, 55, 59, 65], d.best.root, d.best.type, nm).map((c) => c.text + ' → ' + c.fix)).toEqual([
      'F4 reibt mit E3 (kleine None) → besser F#4 (#11) oder weglassen'
    ])
  })
  it('Spannungston unter dem Akkordton (große Septime) ist keine Reibung', () => {
    expect(clash([53, 64, 67, 71], 0, 'maj7add11')).toEqual([])
  })
  it('Terz in tiefer Lage ist matschig', () => {
    expect(clash([36, 40, 43], 0, 'maj')).toEqual(['mud: C2 und E2 liegen zu tief zu eng (große Terz)', 'mud: E2 und G2 liegen zu tief zu eng (kleine Terz)'])
    expect(clash([36, 48, 52, 55], 0, 'maj')).toEqual([])
  })
})

describe('Modulation erkennen', () => {
  const ch = (root: number, typeId: string) => ({ root, typeId, pcs: TYPE_BY_ID[typeId].required.concat(TYPE_BY_ID[typeId].tones.includes(7) ? [7] : []).map((iv) => (root + iv) % 12) })
  it('Halbschluss auf G ist noch keine Modulation (C D7 G am Ende)', () => {
    const seq = [ch(0, 'maj'), ch(5, 'maj'), ch(7, '7'), ch(0, 'maj'), ch(9, 'min'), ch(2, '7'), ch(7, 'maj')]
    expect(segmentKeys(seq).modulations).toEqual([])
  })
  it('G-Major-Teil mit Kadenzen nach C-Major-Teil', () => {
    const c = [ch(0, 'maj'), ch(9, 'min'), ch(5, 'maj'), ch(7, '7'), ch(0, 'maj')]
    const g = [ch(7, 'maj'), ch(4, 'min'), ch(9, 'min'), ch(2, '7'), ch(7, 'maj'), ch(0, 'maj'), ch(2, '7'), ch(7, 'maj')]
    const r = segmentKeys([...c, ...g])
    expect(r.modulations.map((m) => `${keyName(m.from)} → ${keyName(m.to)} (${m.kind})`)).toEqual(['C Major → G Major (in die Dominante)'])
    expect(r.modulations[0].at).toBeGreaterThanOrEqual(5)
    expect(r.modulations[0].at).toBeLessThanOrEqual(8)
  })
  it('wie im Test der Oberfläche: erst ein F#m7b5, dann C-Teil, dann G-Teil', () => {
    const seq = [ch(6, 'm7b5'), ch(0, 'maj'), ch(9, 'min'), ch(5, 'maj'), ch(7, '7'), ch(0, 'maj'), ch(7, 'maj'), ch(4, 'min'), ch(9, 'min'), ch(2, '7'), ch(7, 'maj'), ch(0, 'maj'), ch(2, '7'), ch(7, 'maj')]
    const r = segmentKeys(seq)
    expect(r.modulations.map((m) => `${keyName(m.from)} → ${keyName(m.to)}`)).toContain('C Major → G Major')
    expect(keyName(r.keys[3])).toBe('C Major')
  })
  it('A Minor bleibt A Minor, auch mit E7', () => {
    const seq = [ch(9, 'min'), ch(2, 'min'), ch(4, '7'), ch(9, 'min'), ch(5, 'maj'), ch(4, '7'), ch(9, 'min')]
    const r = segmentKeys(seq)
    expect(r.modulations).toEqual([])
    expect(keyName(r.keys[0])).toBe('A Minor')
  })
  it('C Mixolydisch mit Bb bleibt ohne Modulation', () => {
    const seq = [ch(0, 'maj'), ch(10, 'maj'), ch(5, 'maj'), ch(0, 'maj'), ch(10, 'maj'), ch(5, 'maj'), ch(0, 'maj')]
    expect(segmentKeys(seq).modulations).toEqual([])
  })
  it('eine Zwischendominante allein ist keine Modulation', () => {
    const seq = [ch(0, 'maj'), ch(9, 'min'), ch(2, '7'), ch(7, '7'), ch(0, 'maj'), ch(5, 'maj'), ch(7, '7'), ch(0, 'maj')]
    expect(segmentKeys(seq).modulations).toEqual([])
  })
  it('Rückung einen Halbton hoch', () => {
    const a = [ch(0, 'maj'), ch(9, 'min'), ch(5, 'maj'), ch(7, '7'), ch(0, 'maj')]
    const b = [ch(1, 'maj'), ch(10, 'min'), ch(6, 'maj'), ch(8, '7'), ch(1, 'maj')]
    const r = segmentKeys([...a, ...b])
    expect(r.modulations.map((m) => `${m.at} ${m.kind}`)).toEqual(['5 Rückung einen Halbton hoch'])
  })
  it('Paralleltonart nur bei klarem Moll-Schwerpunkt', () => {
    const seq = [ch(0, 'maj'), ch(9, 'min'), ch(5, 'maj'), ch(7, 'maj')]
    expect(segmentKeys(seq).modulations).toEqual([])
  })
})
