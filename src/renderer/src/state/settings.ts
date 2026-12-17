import type { Key, SpellMode } from '@/engine'

export type Theme = 'paper' | 'night'
export type SuggestStyle = 'auto' | 'triads' | 'sevenths'

export interface Settings {
  theme: Theme
  spelling: SpellMode
  keyMode: 'auto' | 'manual'
  manualKey: Key
  midiInput: string // 'all' oder Geräte-ID
  midiChannel: number // 0 = alle, sonst 1..16
  midiOutput: string // '' = aus
  usePedal: boolean
  holdMs: number
  arpeggioMs: number // 0 = aus
  split: boolean
  splitNote: number
  rangeStart: number
  octaves: 2 | 3 | 4
  showScale: boolean
  showKeyLabels: boolean
  voicingCoach: boolean
  suggestStyle: SuggestStyle
  pcOctave: number // MIDI-Ton für die Taste A
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'paper',
  spelling: 'sharp',
  keyMode: 'auto',
  manualKey: { tonic: 0, mode: 'major' },
  midiInput: 'all',
  midiChannel: 0,
  midiOutput: '',
  usePedal: true,
  holdMs: 300,
  arpeggioMs: 600,
  split: false,
  splitNote: 64,
  rangeStart: 48,
  octaves: 3,
  showScale: false,
  showKeyLabels: true,
  voicingCoach: true,
  suggestStyle: 'auto',
  pcOctave: 60
}

const LS_KEY = 'chordwatcher.settings.v1'

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<Settings>
    const s = { ...DEFAULT_SETTINGS, ...parsed }
    s.holdMs = clamp(s.holdMs, 100, 800)
    s.arpeggioMs = clamp(s.arpeggioMs, 0, 1500)
    s.rangeStart = clamp(s.rangeStart, 21, 84)
    if (![2, 3, 4].includes(s.octaves)) s.octaves = 3
    return s
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s))
  } catch {
    /* privater Modus o. Ä. */
  }
}

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo))
