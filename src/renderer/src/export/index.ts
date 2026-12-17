import { analyzeNumeral, chordName, findPatterns, type Key, keyName, pc, type SpellMode, TYPE_BY_ID } from '@/engine'
import type { HistoryEntry } from '@/state/store'

const bassOf = (e: HistoryEntry) => (e.bass !== e.root ? e.bass : null)
const pcsOf = (e: HistoryEntry) => [...new Set(e.notes.map(pc))]

export function entryName(e: HistoryEntry, spelling: SpellMode, key: Key | null): string {
  return chordName(e.root, e.typeId, spelling, key, bassOf(e))
}

export function entryNumeral(e: HistoryEntry, key: Key | null): string {
  return key ? analyzeNumeral(e.root, e.typeId, key, pcsOf(e)).numeral : ''
}

export function entryBase(e: HistoryEntry, key: Key): string {
  return analyzeNumeral(e.root, e.typeId, key, pcsOf(e)).base
}

/** Akkorde als Text, für Notizen, Chats oder das Akkord-Labor */
export function chordsText(h: HistoryEntry[], spelling: SpellMode, key: Key | null): string {
  return h.map((e) => entryName(e, spelling, key)).join(' | ')
}

export function numeralsText(h: HistoryEntry[], key: Key | null): string {
  if (!key) return ''
  return `${keyName(key)}: ` + h.map((e) => entryNumeral(e, key)).join(' | ')
}

export function patternOf(h: HistoryEntry[], key: Key | null) {
  if (!key || h.length < 2) return { complete: null, partial: null }
  return findPatterns(
    h.slice(-6).map((e) => entryBase(e, key)),
    key.mode
  )
}

// ---------------------------------------------------------------------------
// Standard-MIDI-Datei: ein Takt pro Akkord, gespielte Töne

function vlq(n: number): number[] {
  const bytes = [n & 0x7f]
  while ((n >>= 7)) bytes.unshift((n & 0x7f) | 0x80)
  return bytes
}

const str = (s: string) => [...s].map((c) => c.charCodeAt(0))
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const u16 = (n: number) => [(n >>> 8) & 255, n & 255]

export function midiFile(h: HistoryEntry[], bpm = 100, beatsPerChord = 4): Uint8Array {
  const ppq = 480
  const len = ppq * beatsPerChord
  const ev: number[] = []
  const tempo = Math.round(60000000 / bpm)
  ev.push(0, 0xff, 0x51, 0x03, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255)
  ev.push(0, 0xff, 0x58, 0x04, beatsPerChord, 2, 24, 8)
  const name = str('ChordWatcher')
  ev.push(0, 0xff, 0x03, name.length, ...name)
  for (const e of h) {
    const notes = [...new Set(e.notes)].sort((a, b) => a - b)
    notes.forEach((n) => ev.push(0, 0x90, n & 0x7f, 84))
    notes.forEach((n, i) => ev.push(...vlq(i === 0 ? len - 10 : 0), 0x80, n & 0x7f, 0))
    if (notes.length) ev.push(...vlq(10), 0xb0, 0x7b, 0) // kleine Lücke, dann "alle aus" als sauberes Ende
  }
  ev.push(0, 0xff, 0x2f, 0x00)
  const header = [...str('MThd'), ...u32(6), ...u16(0), ...u16(1), ...u16(ppq)]
  const track = [...str('MTrk'), ...u32(ev.length), ...ev]
  return new Uint8Array([...header, ...track])
}

// ---------------------------------------------------------------------------
// Akkord-Labor: Backup-Format, das dort über „Backup laden“ importiert wird

const AL_QUALITY: Record<string, string> = {
  maj: '',
  min: 'm',
  '7': '7',
  maj7: 'maj7',
  m7: 'm7',
  sus2: 'sus2',
  sus4: 'sus4',
  add9: 'add9',
  madd9: 'madd9',
  '6': '6',
  m6: 'm6',
  '7sus4': '7sus4',
  '9': '9',
  maj9: 'maj9',
  m9: 'm9',
  m11: 'm11',
  '69': '6/9',
  mmaj7: 'mMaj7',
  '9sus4': '9sus4',
  '11': '11',
  '13': '13',
  dim: 'dim',
  dim7: 'dim7',
  m7b5: 'm7b5',
  aug: 'aug',
  '7b5': '7b5',
  '7#5': '7#5',
  '7b9': '7b9',
  '7#9': '7#9',
  '7#11': '7#11',
  // ohne eigenes Gegenstück im Akkord-Labor: nächster Verwandter
  m69: 'm6',
  'maj7#5': 'maj7',
  add11: '',
  '7b13': '7',
  'maj7#11': 'maj7',
  'maj13#11': 'maj9',
  '13#11': '13',
  maj13: 'maj9',
  m13: 'm11'
}

export function akkordLaborJson(h: HistoryEntry[], key: Key | null, name: string): string {
  const uid = () => Math.random().toString(36).slice(2, 10)
  const secId = uid()
  const project = {
    id: uid(),
    name,
    created: Date.now(),
    updated: Date.now(),
    key: key ? { root: key.tonic, mode: key.mode } : { root: 0, mode: 'major' },
    bpm: 90,
    swing: 0,
    sound: 'ep',
    meter: '4/4',
    metro: false,
    countIn: false,
    sections: [
      {
        id: secId,
        type: 'verse',
        name: 'Aus ChordWatcher',
        chords: h.map((e) => ({ r: e.root, q: AL_QUALITY[e.typeId] ?? '', b: e.bass !== e.root ? e.bass : null, beats: 4 })),
        chordStyle: 'hold',
        bassStyle: 'root',
        notes: 'Mitgeschnitten mit ChordWatcher',
        melodies: []
      }
    ],
    arrangement: [secId]
  }
  return JSON.stringify({ app: 'Akkord-Labor', v: 1, projects: [project] }, null, 1)
}

export const knownType = (id: string): boolean => !!TYPE_BY_ID[id]
