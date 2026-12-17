import { describe, expect, it } from 'vitest'
import { CHORD_TYPES, detect, type Chord, describe as describeNotes } from '@/engine'

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const sym = (c: Chord) => NAMES[c.root] + c.type.suffix + (c.bass !== c.root ? '/' + NAMES[c.bass] : '')

function closeVoicing(root: number, ivs: number[], base = 48): number[] {
  return ivs.map((iv) => base + root + iv)
}

function openVoicing(root: number, ivs: number[]): number[] {
  // Grundton tief, übrige Töne abwechselnd eine Oktave höher
  return ivs.map((iv, i) => 36 + root + iv + (i > 0 && i % 2 === 0 ? 12 : 0))
}

function invert(root: number, ivs: number[], bassIv: number): number[] {
  const notes = ivs.map((iv) => 48 + root + iv)
  const bass = 48 + root + bassIv - 12
  return [bass, ...notes.filter((n) => (n - bass) % 12 !== 0)]
}

/** Gleichwertige Deutungen (enharmonisch symmetrisch oder Sext/Sept-Doppeldeutung) gelten, wenn die erwartete als Alternative auftaucht */
function expectInterpretation(notes: number[], root: number, typeId: string) {
  const d = detect(notes)
  expect(d.kind).toBe('chord')
  if (d.kind !== 'chord') return
  const all = [d.best, ...d.alternatives]
  // gleicher Grundton = nur andere Schreibweise derselben Töne (z. B. C7/D statt C9 mit D im Bass, Cm/B statt Cm(maj7)/B)
  const found = all.some((c) => c.root === root && (c.type.id === typeId || c.inversion !== 'root' || c.slash))
  if (!found) {
    throw new Error(
      `Erwartet ${NAMES[root]}${typeId} für [${notes.join(',')}], erkannt ${sym(d.best)} (alt: ${d.alternatives.map(sym).join(', ')})`
    )
  }
}

// Wo zwei Deutungen gleich gut sind, ist der Erstplatz festgelegt
const ROOT_POSITION_EXCEPTIONS: Record<string, string> = {
  'maj7#5': 'E/C' // C E G# B wird meist als E/C gelesen
}

describe('Akkorderkennung: alle Typen × 12 Grundtöne', () => {
  for (const type of CHORD_TYPES) {
    for (let root = 0; root < 12; root++) {
      const ivs = [...type.tones].sort((a, b) => a - b)
      it(`${NAMES[root]}${type.suffix || ' (Dur)'} eng, Grundstellung`, () => {
        const d = detect(closeVoicing(root, ivs))
        expect(d.kind).toBe('chord')
        if (d.kind !== 'chord') return
        if (ROOT_POSITION_EXCEPTIONS[type.id] && root === 0) {
          expect(sym(d.best)).toBe(ROOT_POSITION_EXCEPTIONS[type.id])
          return
        }
        if (type.id === 'maj7#5') {
          expectInterpretation(closeVoicing(root, ivs), root, type.id)
          return
        }
        expect(sym(d.best)).toBe(NAMES[root] + type.suffix)
      })
      it(`${NAMES[root]}${type.suffix || ' (Dur)'} weit gesetzt`, () => {
        expectInterpretation(openVoicing(root, ivs), root, type.id)
      })
      it(`${NAMES[root]}${type.suffix || ' (Dur)'} mit verdoppeltem Grundton`, () => {
        expectInterpretation([...closeVoicing(root, ivs), 60 + root + 12], root, type.id)
      })
    }
  }
})

describe('Akkorderkennung: Umkehrungen', () => {
  const basic = ['maj', 'min', 'dim', 'aug', '7', 'maj7', 'm7', 'm7b5', 'dim7', '6', 'm6', 'sus4', '9', 'mmaj7']
  for (const id of basic) {
    const type = CHORD_TYPES.find((t) => t.id === id)!
    const chordTones = type.required.filter((iv) => iv !== 0)
    for (let root = 0; root < 12; root++) {
      for (const bassIv of chordTones) {
        it(`${NAMES[root]}${type.suffix} mit ${NAMES[(root + bassIv) % 12]} im Bass`, () => {
          expectInterpretation(invert(root, [...type.tones].sort((a, b) => a - b), bassIv), root, id)
        })
      }
    }
  }

  it('benennt die Umkehrung richtig', () => {
    const first = detect([52, 55, 60])
    expect(first.kind === 'chord' && first.best.inversion).toBe('first')
    const second = detect([43, 48, 52])
    expect(second.kind === 'chord' && second.best.inversion).toBe('second')
    const third = detect([46, 48, 52, 55])
    expect(third.kind === 'chord' && third.best.inversion).toBe('third')
  })
})

describe('Mehrdeutige Klassiker', () => {
  it('Dm7 mit Alternative F6/D', () => {
    const v = describeNotes([50, 53, 57, 60], null, 'sharp')
    expect(v.symbol).toBe('Dm7')
    expect(v.alternatives).toContain('F6/D')
  })
  it('C6 mit Alternative Am7/C', () => {
    const v = describeNotes([48, 52, 55, 57], null, 'sharp')
    expect(v.symbol).toBe('C6')
    expect(v.alternatives).toContain('Am7/C')
  })
  it('dim7 hat vier mögliche Namen', () => {
    const d = detect([48, 51, 54, 57])
    expect(d.kind).toBe('chord')
    if (d.kind !== 'chord') return
    expect(d.best.type.id).toBe('dim7')
    const roots = new Set([d.best, ...d.alternatives].filter((c) => c.type.id === 'dim7').map((c) => c.root))
    expect([...roots].sort((a, b) => a - b)).toEqual([0, 3, 6, 9])
  })
  it('übermäßig hat drei mögliche Namen', () => {
    const d = detect([48, 52, 56])
    expect(d.kind).toBe('chord')
    if (d.kind !== 'chord') return
    const roots = new Set([d.best, ...d.alternatives].filter((c) => c.type.id === 'aug').map((c) => c.root))
    expect([...roots].sort((a, b) => a - b)).toEqual([0, 4, 8])
  })
  it('F/G als Slash-Akkord', () => {
    const v = describeNotes([43, 53, 57, 60], null, 'sharp')
    expect(v.symbol).toBe('F/G')
    expect(v.inversion).toBe('G im Bass')
  })
  it('C7 ohne Quinte', () => {
    expect(describeNotes([48, 52, 58], null, 'sharp').symbol).toBe('C7')
  })
  it('Zwei Töne: Intervall statt Akkord', () => {
    expect(describeNotes([48, 52], null, 'sharp').caption).toBe('große terz')
    expect(describeNotes([48, 55], null, 'sharp').symbol).toBe('C5')
    expect(describeNotes([62], null, 'sharp').symbol).toBe('D')
  })
  it('Pedal-Cluster bleibt deutbar', () => {
    const d = detect([48, 52, 55, 59, 61])
    expect(d.kind).toBe('chord')
  })
})
