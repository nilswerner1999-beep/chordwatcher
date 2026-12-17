import { describe, expect, it } from 'vitest'
import { NoteTracker, type TrackerSnapshot } from '@/input/noteTracker'
import { parseMidi } from '@/input/midi'

function setup(arpeggioMs = 600, usePedal = true) {
  let t = 0
  let last: TrackerSnapshot = { effective: [], held: [], sustained: [], pedal: false }
  const tr = new NoteTracker({ usePedal, arpeggioMs }, (s) => (last = s), () => t)
  return {
    tr,
    at: (ms: number) => (t = ms),
    snap: () => tr.snapshot(),
    last: () => last
  }
}

describe('Eingabe: gehaltene Töne', () => {
  it('Arpeggio: einzeln angeschlagene Töne ergeben den Akkord', () => {
    const { tr, at, snap } = setup()
    at(0); tr.noteOn(48, 'midi')
    at(120); tr.noteOff(48, 'midi'); tr.noteOn(52, 'midi')
    at(240); tr.noteOff(52, 'midi'); tr.noteOn(55, 'midi')
    at(360); tr.noteOff(55, 'midi')
    expect(snap().effective).toEqual([48, 52, 55])
    at(1200)
    expect(snap().effective).toEqual([])
  })
  it('Blockakkord loslassen: nichts klingt in den nächsten Akkord hinein', () => {
    const { tr, at, snap } = setup()
    at(0); [48, 52, 55].forEach((n) => tr.noteOn(n, 'midi'))
    at(400); [48, 52, 55].forEach((n) => tr.noteOff(n, 'midi'))
    expect(snap().effective).toEqual([])
    at(420); tr.noteOn(53, 'midi')
    expect(snap().effective).toEqual([53])
  })
  it('Pedal hält Töne, ein neuer Griff mit drei Tönen zählt allein', () => {
    const { tr, at, snap } = setup()
    at(0); [48, 52, 55].forEach((n) => tr.noteOn(n, 'midi'))
    tr.setPedal(true)
    at(800); [48, 52, 55].forEach((n) => tr.noteOff(n, 'midi'))
    expect(snap().effective).toEqual([48, 52, 55])
    at(900); tr.noteOn(53, 'midi')
    expect(snap().effective).toEqual([48, 52, 53, 55])
    tr.noteOn(57, 'midi'); tr.noteOn(60, 'midi')
    expect(snap().effective).toEqual([53, 57, 60])
    tr.setPedal(false)
    expect(snap().sustained).toEqual([])
  })
  it('mehrere Quellen: Ton bleibt, bis alle Quellen loslassen', () => {
    const { tr, snap } = setup(0)
    tr.noteOn(60, 'midi'); tr.noteOn(60, 'mouse')
    tr.noteOff(60, 'midi')
    expect(snap().held).toEqual([60])
    tr.noteOff(60, 'mouse')
    expect(snap().held).toEqual([])
  })
  it('festgehaltene Töne (⇧-Klick) bleiben stehen', () => {
    const { tr, snap } = setup(0)
    tr.toggleLatch(50); tr.toggleLatch(53)
    tr.noteOn(57, 'mouse'); tr.noteOff(57, 'mouse')
    expect(snap().held).toEqual([50, 53])
  })
})

describe('MIDI-Bytes', () => {
  it('Note-On mit Anschlag 0 ist Note-Off, CC64 ist Pedal, Kanalfilter greift', () => {
    const log: string[] = []
    const h = {
      noteOn: (n: number) => log.push('on' + n),
      noteOff: (n: number) => log.push('off' + n),
      pedal: (d: boolean) => log.push('pedal' + d),
      allOff: () => log.push('alloff')
    }
    parseMidi([0x90, 60, 100], 0, h)
    parseMidi([0x90, 60, 0], 0, h)
    parseMidi([0x80, 62, 40], 0, h)
    parseMidi([0xb0, 64, 127], 0, h)
    parseMidi([0xb0, 64, 0], 0, h)
    parseMidi([0xb0, 123, 0], 0, h)
    parseMidi([0x91, 64, 90], 1, h) // Kanal 2, Filter Kanal 1
    parseMidi([0xf8], 0, h) // Clock ignorieren
    expect(log).toEqual(['on60', 'off60', 'off62', 'pedaltrue', 'pedalfalse', 'alloff'])
  })
})
