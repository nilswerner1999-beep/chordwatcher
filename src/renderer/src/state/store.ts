import { create } from 'zustand'
import {
  canonicalTones,
  chordName,
  type ChordEvent,
  type ChordView,
  describe,
  EMPTY_VIEW,
  estimateKey,
  type Extension,
  extensions as findExtensions,
  type Key,
  type KeyEstimate,
  pc,
  sameKey,
  spellPc,
  suggest,
  type SuggestionGroup,
  TYPE_BY_ID,
  voiceLead
} from '@/engine'
import { type MidiLogEntry, MidiManager, type MidiPort, type MidiStatus } from '@/input/midi'
import { NoteTracker, type TrackerSnapshot } from '@/input/noteTracker'
import { clamp, loadSettings, saveSettings, type Settings } from './settings'

export interface HistoryEntry {
  id: number
  at: number
  /** gehalten in Sekunden */
  dur: number
  notes: number[]
  root: number
  typeId: string
  bass: number
}

export interface StageState {
  notes: number[]
  melody: number[]
  view: ChordView
  active: boolean
}

export interface Toast {
  id: number
  text: string
  action?: { label: string; run: () => void }
}

interface State {
  settings: Settings
  midiStatus: MidiStatus
  midiInputs: MidiPort[]
  midiOutputs: MidiPort[]
  midiPulse: number
  held: number[]
  sustained: number[]
  pedal: boolean
  stage: StageState
  autoKey: Key | null
  autoConfidence: number
  history: HistoryEntry[]
  groups: SuggestionGroup[]
  /** Erweiterungen des aktuellen Akkords (Em7 → Em9 …) */
  extensions: Extension[]
  midiLog: MidiLogEntry[]
  hoverId: string | null
  pinId: string | null
  miniOpen: boolean
  toast: Toast | null
  setSettings: (patch: Partial<Settings>) => void
  setHover: (id: string | null) => void
  togglePin: (id: string) => void
  clearHistory: () => void
  removeEntry: (id: number) => void
  showToast: (text: string, action?: Toast['action']) => void
  setMiniOpen: (open: boolean) => void
}

const initialSettings = loadSettings()

export const useStore = create<State>((set, get) => ({
  settings: initialSettings,
  midiStatus: 'idle',
  midiInputs: [],
  midiOutputs: [],
  midiPulse: 0,
  held: [],
  sustained: [],
  pedal: false,
  stage: { notes: [], melody: [], view: EMPTY_VIEW, active: false },
  autoKey: null,
  autoConfidence: 0,
  history: loadHistory(),
  groups: [],
  hoverId: null,
  pinId: null,
  miniOpen: false,
  toast: null,
  extensions: [],
  midiLog: [],
  setSettings: (patch) => {
    const settings = { ...get().settings, ...patch }
    saveSettings(settings)
    set({ settings })
    if ('usePedal' in patch || 'arpeggioMs' in patch) tracker.setOptions(trackerOptions(settings))
    if ('midiInput' in patch || 'midiChannel' in patch || 'midiOutput' in patch || 'pianoRange' in patch) {
      midi.configure(midiConfig(settings))
    }
    if ('keyMode' in patch || 'manualKey' in patch || 'spelling' in patch || 'split' in patch || 'splitNote' in patch || 'suggestStyle' in patch) {
      recompute(true)
    }
  },
  setHover: (id) => set({ hoverId: id }),
  togglePin: (id) => set({ pinId: get().pinId === id ? null : id }),
  clearHistory: () => {
    const before = get().history
    if (before.length === 0) return
    set({ history: [], autoKey: null, autoConfidence: 0 })
    persistHistory([])
    recompute(true)
    get().showToast('Verlauf geleert', {
      label: 'rückgängig',
      run: () => {
        set({ history: before })
        persistHistory(before)
        updateAutoKey()
        recompute(true)
      }
    })
  },
  removeEntry: (id) => {
    const history = get().history.filter((e) => e.id !== id)
    set({ history })
    persistHistory(history)
    updateAutoKey()
    recompute(true)
  },
  showToast: (text, action) => {
    const toast = { id: Date.now(), text, action }
    set({ toast })
    setTimeout(() => {
      if (get().toast?.id === toast.id) set({ toast: null })
    }, action ? 5000 : 2400)
  },
  setMiniOpen: (open) => set({ miniOpen: open })
}))

// ---------------------------------------------------------------------------
// Eingabe

const trackerOptions = (s: Settings) => ({ usePedal: s.usePedal, arpeggioMs: s.arpeggioMs })

const logBuffer: MidiLogEntry[] = []
let logTimer: ReturnType<typeof setTimeout> | null = null

export const tracker = new NoteTracker(trackerOptions(initialSettings), (snap) => onNotes(snap))

export const midi = new MidiManager({
  noteOn: (n) => tracker.noteOn(n, 'midi'),
  noteOff: (n) => tracker.noteOff(n, 'midi'),
  pedal: (down) => tracker.setPedal(down),
  allOff: () => tracker.releaseSource('midi'),
  ports: (midiInputs, midiOutputs) => useStore.setState({ midiInputs, midiOutputs }),
  log: (entry) => {
    logBuffer.push(entry)
    if (logBuffer.length > 14) logBuffer.shift()
    if (!logTimer) {
      logTimer = setTimeout(() => {
        logTimer = null
        useStore.setState({ midiLog: [...logBuffer] })
      }, 150)
    }
  },
  activity: () => {
    const t = performance.now()
    if (t - useStore.getState().midiPulse > 120) useStore.setState({ midiPulse: t })
  }
})

const midiConfig = (s: Settings) => ({ input: s.midiInput, channel: s.midiChannel, output: s.midiOutput, pianoRange: s.pianoRange })

export async function startInput(): Promise<void> {
  midi.configure(midiConfig(useStore.getState().settings))
  const status = await midi.init()
  useStore.setState({ midiStatus: status })
}

/** Alle gehaltenen, gehaltenen-per-Pedal und festgehaltenen Töne lösen */
export function releaseAll(): void {
  tracker.clearAll()
  useStore.getState().showToast('Alle Töne gelöst')
}

/** MIDI erneut versuchen (z. B. nachdem ein Treiber nachgeladen wurde) */
export async function retryMidi(): Promise<void> {
  useStore.setState({ midiStatus: await midi.init() })
}

// ---------------------------------------------------------------------------
// Auswertung

let lastSnap: TrackerSnapshot = { effective: [], held: [], sustained: [], pedal: false }
let prevEffective: number[] = []
let releaseTimer: ReturnType<typeof setTimeout> | null = null
let candidate: { sig: string; since: number; notes: number[]; root: number; typeId: string; bass: number } | null = null
let holdTimer: ReturnType<typeof setTimeout> | null = null
let live: { id: number; since: number } | null = null
let suggestSig = ''

export function effectiveKey(s: State = useStore.getState()): Key | null {
  if (s.settings.keyMode === 'manual') return s.settings.manualKey
  return s.autoKey
}

function onNotes(snap: TrackerSnapshot): void {
  prevEffective = lastSnap.effective
  lastSnap = snap
  useStore.setState({ held: snap.held, sustained: snap.sustained, pedal: snap.pedal })
  recompute(false)
}

function splitNotes(notes: number[], s: Settings): { chord: number[]; melody: number[] } {
  if (!s.split) return { chord: notes, melody: [] }
  return { chord: notes.filter((n) => n < s.splitNote), melody: notes.filter((n) => n >= s.splitNote) }
}

/**
 * Erkennung neu berechnen. `force` auch dann, wenn sich keine Töne geändert haben (Tonart, Schreibweise …).
 * `settled`: Aufruf nach der Gnadenfrist beim Loslassen.
 */
function recompute(force: boolean, settled = false): void {
  const st = useStore.getState()
  const s = st.settings
  const { chord, melody } = splitNotes(lastSnap.effective, s)
  let key = effectiveKey(st)
  let view = describe(chord, key, s.spelling)

  // Ohne Verlauf: vorläufige Tonart aus dem Akkord selbst
  if (!key && view.chord) {
    const est = estimateKey([{ root: view.chord.root, typeId: view.chord.type.id, pcs: view.chord.pcs, weight: 1 }])
    if (est) {
      key = est.key
      useStore.setState({ autoKey: est.key, autoConfidence: Math.min(est.confidence, 0.35) })
      view = describe(chord, key, s.spelling)
    }
  }

  let stage = st.stage
  // Nur losgelassen (keine neue Taste): Akkord stehen lassen, statt auf Reste zu springen.
  // Bleibt ein Teilakkord länger als die Gnadenfrist liegen, war das Absicht und wird angezeigt.
  const releasing =
    !force && !settled && lastSnap.effective.every((n) => prevEffective.includes(n)) && lastSnap.effective.length < prevEffective.length
  if (releaseTimer && !releasing) {
    clearTimeout(releaseTimer)
    releaseTimer = null
  }
  if (releasing && stage.view.kind === 'chord') {
    stage = { ...stage, melody, active: false }
    if (view.kind === 'chord') {
      if (releaseTimer) clearTimeout(releaseTimer)
      const at = lastSnap
      releaseTimer = setTimeout(() => {
        releaseTimer = null
        if (lastSnap === at) recompute(false, true)
      }, 140)
    }
  } else if (view.kind !== 'none') {
    stage = { notes: chord, melody, view, active: true }
  } else if (force && stage.notes.length) {
    stage = { ...stage, melody, view: describe(stage.notes, key, s.spelling), active: false }
  } else {
    stage = { ...stage, melody, active: false }
  }
  useStore.setState({ stage })
  holdFilter(view, chord)
  updateSuggestions(force)
}

function holdFilter(view: ChordView, notes: number[]): void {
  const now = performance.now()
  const c = view.kind === 'chord' ? view.chord : null
  const sig = c ? `${c.root}:${c.type.id}:${c.bass}` : ''
  if (candidate && candidate.sig === sig) {
    candidate.notes = notes
    return
  }
  // Wechsel: laufenden Eintrag abschließen
  if (live) finishLive(now)
  if (holdTimer) clearTimeout(holdTimer)
  holdTimer = null
  candidate = c ? { sig, since: now, notes, root: c.root, typeId: c.type.id, bass: c.bass } : null
  if (!candidate) return
  const hold = useStore.getState().settings.holdMs
  holdTimer = setTimeout(() => commit(), hold)
}

function commit(): void {
  holdTimer = null
  if (!candidate) return
  const st = useStore.getState()
  const last = st.history[st.history.length - 1]
  if (last && last.root === candidate.root && last.typeId === candidate.typeId) {
    live = { id: last.id, since: candidate.since - last.dur * 1000 }
    return
  }
  const entry: HistoryEntry = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    at: Date.now(),
    dur: st.settings.holdMs / 1000,
    notes: candidate.notes,
    root: candidate.root,
    typeId: candidate.typeId,
    bass: candidate.bass
  }
  const history = [...st.history, entry].slice(-200)
  useStore.setState({ history })
  live = { id: entry.id, since: candidate.since }
  persistHistory(history)
  updateAutoKey()
  recompute(true)
}

function finishLive(now: number): void {
  if (!live) return
  const id = live.id
  const dur = Math.max(0.1, (now - live.since) / 1000)
  live = null
  const history = useStore.getState().history.map((e) => (e.id === id ? { ...e, dur: Math.max(e.dur, dur) } : e))
  useStore.setState({ history })
  persistHistory(history)
}

function updateAutoKey(): void {
  const st = useStore.getState()
  const events: ChordEvent[] = st.history.slice(-8).map((e) => ({
    root: e.root,
    typeId: e.typeId,
    pcs: [...new Set(e.notes.map(pc))],
    weight: clamp(e.dur, 0.25, 4)
  }))
  const raw: KeyEstimate | null = estimateKey(events)
  if (!raw) {
    useStore.setState({ autoKey: null, autoConfidence: 0 })
    return
  }
  // Wenige Akkorde = wenig Beleg: Sicherheit erst ab vier verschiedenen Akkorden voll
  const distinct = new Set(events.map((e) => `${e.root}:${e.typeId}`)).size
  const est = { ...raw, confidence: raw.confidence * Math.min(1, distinct / 4) }
  const cur = st.autoKey
  if (!cur || st.history.length <= 2) {
    useStore.setState({ autoKey: est.key, autoConfidence: est.confidence })
    return
  }
  if (sameKey(cur, est.key)) {
    useStore.setState({ autoConfidence: est.confidence })
    return
  }
  const rank = est.ranking.findIndex((r) => sameKey(r.key, cur))
  const curScore = rank >= 0 ? est.ranking[rank].score : -1
  if (rank > 2 || est.ranking[0].score - curScore > 0.05) {
    useStore.setState({ autoKey: est.key, autoConfidence: est.confidence })
  }
}

function updateSuggestions(_force: boolean): void {
  const st = useStore.getState()
  const key = effectiveKey(st)
  const c = st.stage.view.chord
  const s = st.settings
  if (!key || !c) {
    if (st.groups.length && !c) return
    useStore.setState({ groups: [], extensions: [] })
    return
  }
  const sig = `${key.tonic}${key.mode}:${c.root}:${c.type.id}:${c.bass}:${c.pcs.join(',')}:${s.spelling}:${s.suggestStyle}`
  if (sig === suggestSig) return
  suggestSig = sig
  const sevenths = s.suggestStyle === 'auto' ? undefined : s.suggestStyle === 'sevenths'
  const groups = suggest({
    key,
    current: { root: c.root, typeId: c.type.id },
    currentPcs: c.pcs,
    sevenths,
    nameOf: (root, typeId) => chordName(root, typeId, s.spelling, key),
    tonicName: spellPc(key.tonic, s.spelling, key)
  })
  const extensions = findExtensions({ root: c.root, type: c.type, pcs: c.pcs, bass: c.bass }, key)
  const ids = new Set([...groups.flatMap((g) => g.items.map((i) => i.id)), ...extensions.map((e) => e.id)])
  useStore.setState({
    groups,
    extensions,
    pinId: st.pinId && ids.has(st.pinId) ? st.pinId : null,
    hoverId: st.hoverId && ids.has(st.hoverId) ? st.hoverId : null
  })
}

/** Töne eines Vorschlags als Voicing nahe am aktuellen Griff */
export function suggestionVoicing(root: number, typeId: string): ReturnType<typeof voiceLead> {
  const notes = useStore.getState().stage.notes
  return voiceLead(notes, canonicalTones(root, TYPE_BY_ID[typeId]))
}

// ---------------------------------------------------------------------------
// Verlauf speichern

const HISTORY_LS = 'chordwatcher.history.v1'

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_LS)
    const list = raw ? (JSON.parse(raw) as HistoryEntry[]) : []
    return Array.isArray(list) ? list.filter((e) => TYPE_BY_ID[e.typeId]) : []
  } catch {
    return []
  }
}

let persistTimer: ReturnType<typeof setTimeout> | null = null
function persistHistory(h: HistoryEntry[]): void {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    try {
      localStorage.setItem(HISTORY_LS, JSON.stringify(h.slice(-200)))
    } catch {
      /* egal */
    }
  }, 400)
}

// Beim Start: Tonart aus gespeichertem Verlauf
updateAutoKey()
