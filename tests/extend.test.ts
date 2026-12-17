import { describe, expect, it } from 'vitest'
import { extensions, fingering, type Key, pcName, placeAdded, TYPE_BY_ID } from '@/engine'
import { isControlPort, MidiManager } from '@/input/midi'

const G: Key = { tonic: 7, mode: 'major' }
const C: Key = { tonic: 0, mode: 'major' }
const ext = (root: number, typeId: string, pcs: number[], key: Key | null) =>
  extensions({ root, type: TYPE_BY_ID[typeId], pcs, bass: root }, key).map((e) => pcName(e.root) + TYPE_BY_ID[e.typeId].suffix + ' +' + e.label)

describe('Erweiterungen: ein Ton mehr', () => {
  it('Em7 in G Major → Em9, Em11', () => {
    expect(ext(4, 'm7', [4, 7, 11, 2], G)).toEqual(['Em9 +9', 'Em11 +11'])
  })
  it('Em7 in C Major → Em11, dann Em9 als tonartfremd', () => {
    const r = extensions({ root: 4, type: TYPE_BY_ID.m7, pcs: [4, 7, 11, 2], bass: 4 }, C)
    expect(r.map((e) => e.label)).toEqual(['11', '9'])
    expect(r[1].diatonic).toBe(false)
    expect(r[1].hint).toContain('tonartfremd')
  })
  it('ohne Tonart: nur typische Erweiterungen', () => {
    expect(ext(0, 'maj7', [0, 4, 7, 11], null)).toEqual(['Cmaj9 +9', 'Cmaj13 +13'])
  })
  it('Em in G Major → Em(add9), Em7', () => {
    const r = ext(4, 'min', [4, 7, 11], G)
    expect(r[0]).toBe('Em(add9) +9')
    expect(r).toContain('Em7 +b7')
  })
  it('G7 in C Major → G9, G13, dann alterierte Töne', () => {
    expect(ext(7, '7', [7, 11, 2, 5], C)).toEqual(['G9 +9', 'G13 +13', 'G7b9 +b9', 'G7#11 +#11'])
  })
  it('C in C Major → Cadd9, C6, Cmaj7 vor Cadd11', () => {
    const r = ext(0, 'maj', [0, 4, 7], C)
    expect(r.slice(0, 3)).toEqual(['Cadd9 +9', 'C6 +6', 'Cmaj7 +7'])
  })
  it('Cmaj7 in C Major: kein #11 (tonartfremd)', () => {
    const r = ext(0, 'maj7', [0, 4, 7, 11], C)
    expect(r[0]).toBe('Cmaj9 +9')
    expect(r.some((x) => x.includes('#11'))).toBe(false)
  })
  it('neuer Ton landet knapp über dem Griff', () => {
    expect(placeAdded([52, 55, 59, 62], 6)).toBe(66)
  })
})

describe('Fingersatz', () => {
  const f = (notes: number[]) => fingering(notes).map((x) => x.hand + x.finger).join(' ')
  it('Dreiklang 1 3 5', () => expect(f([60, 64, 67])).toBe('R1 R3 R5'))
  it('Septakkord 1 2 3 5', () => expect(f([60, 64, 67, 71])).toBe('R1 R2 R3 R5'))
  it('Umkehrung mit Sekunde oben 1 2 4 5', () => expect(f([64, 67, 71, 72])).toBe('R1 R2 R4 R5'))
  it('Bass weit unten: linke Hand', () => expect(f([48, 64, 67, 71])).toBe('L5 R1 R3 R5'))
})

describe('MIDI-Ports', () => {
  it('erkennt DAW- und virtuelle Ports', () => {
    expect(isControlPort('MIDIIN2 (KeyLab mkII 49)')).toBe(true)
    expect(isControlPort('Launchkey MK3 49 LKMK3 DAW Out')).toBe(true)
    expect(isControlPort('Komplete Kontrol DAW - 1')).toBe(true)
    expect(isControlPort('loopMIDI Port')).toBe(true)
    expect(isControlPort('Arturia KeyLab mkII 49')).toBe(false)
    expect(isControlPort('Digital Piano')).toBe(false)
  })

  it('automatisch: DAW-Port und Töne unter A0 werden ignoriert', async () => {
    const mk = (id: string, name: string) => ({ id, name, state: 'connected', onmidimessage: null as null | ((e: { data: Uint8Array }) => void) })
    const keys = mk('k', 'KeyLab 49')
    const daw = mk('d', 'MIDIIN2 (KeyLab 49)')
    const access = { inputs: new Map([['k', keys], ['d', daw]]), outputs: new Map(), onstatechange: null }
    Object.defineProperty(globalThis, 'navigator', { value: { requestMIDIAccess: async () => access }, configurable: true })
    const on: number[] = []
    const m = new MidiManager({ noteOn: (n) => on.push(n), noteOff: () => {}, pedal: () => {}, allOff: () => {}, ports: () => {} })
    m.configure({ input: 'auto', channel: 0, output: '', pianoRange: true })
    expect(await m.init()).toBe('ready')
    daw.onmidimessage!({ data: new Uint8Array([0x9f, 12, 127]) })
    keys.onmidimessage!({ data: new Uint8Array([0x90, 12, 100]) })
    keys.onmidimessage!({ data: new Uint8Array([0x90, 60, 100]) })
    expect(on).toEqual([60])
  })
})
