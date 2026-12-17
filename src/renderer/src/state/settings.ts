import type { Key, SpellMode } from '@/engine'

export type Theme = 'paper' | 'night'
export type SuggestStyle = 'auto' | 'triads' | 'sevenths'

export interface Settings {
  /** Version der gespeicherten Einstellungen, für Umstellungen zwischen App-Versionen */
  v: number
  theme: Theme
  spelling: SpellMode
  keyMode: 'auto' | 'manual'
  manualKey: Key
  midiInput: string // 'auto' (ohne DAW-Ports), 'all' oder Geräte-ID
  midiChannel: number // 0 = alle, sonst 1..16
  midiOutput: string // '' = aus
  /** Töne außerhalb A0–C8 verwerfen (Steuer-Noten von Controllern) */
  pianoRange: boolean
  usePedal: boolean
  holdMs: number
  arpeggioMs: number // 0 = aus
  split: boolean
  splitNote: number
  rangeStart: number
  octaves: 2 | 3 | 4
  /** Töne der erkannten Tonart auf der Tastatur hervorheben */
  showKeyScale: boolean
  /** Skala zum Akkord als Punkte */
  showScale: boolean
  /** mögliche Erweiterungen (+9, +11 …) auf der Tastatur markieren */
  showExtensions: boolean
  voicingCoach: boolean
  suggestStyle: SuggestStyle
  /** Tastatur-Ausschnitt springt in die Lage, in der gespielt wird */
  followPlay: boolean
  /** alle 88 Tasten zeigen (A0 bis C8) */
  fullRange: boolean
  /** Reibungen (Avoid-Töne, zu enge tiefe Lage) markieren */
  showClashes: boolean
}

export const SETTINGS_VERSION = 2

export const DEFAULT_SETTINGS: Settings = {
  v: SETTINGS_VERSION,
  theme: 'paper',
  spelling: 'sharp',
  keyMode: 'auto',
  manualKey: { tonic: 0, mode: 'major' },
  midiInput: 'auto',
  midiChannel: 0,
  midiOutput: '',
  pianoRange: true,
  usePedal: true,
  holdMs: 300,
  arpeggioMs: 600,
  split: false,
  splitNote: 64,
  rangeStart: 48,
  octaves: 3,
  showKeyScale: true,
  showScale: false,
  showExtensions: true,
  voicingCoach: true,
  suggestStyle: 'auto',
  followPlay: true,
  fullRange: false,
  showClashes: true
}

const LS_KEY = 'chordwatcher.settings.v1'

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<Settings> & Record<string, unknown>
    const s = { ...DEFAULT_SETTINGS, ...parsed }
    // 1.0 → 1.1: „alle Geräte“ war Standard und hörte DAW-Ports mit; jetzt „automatisch“
    if ((parsed.v ?? 1) < 2 && s.midiInput === 'all') s.midiInput = 'auto'
    delete (s as Record<string, unknown>).pcOctave
    delete (s as Record<string, unknown>).showKeyLabels
    s.v = SETTINGS_VERSION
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
