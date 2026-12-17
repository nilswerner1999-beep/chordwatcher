/**
 * Verfolgt gehaltene Töne aus allen Quellen (MIDI, PC-Tastatur, Maus),
 * dazu Pedal (CC64) und das Arpeggio-Fenster. Liefert die Töne, die gerade als Akkord zählen.
 */

export type Source = 'midi' | 'pc' | 'mouse'

export interface TrackerOptions {
  usePedal: boolean
  /** Töne, die kürzer als dieses Fenster gehalten wurden, klingen für die Erkennung so lange nach; 0 = aus */
  arpeggioMs: number
}

export interface TrackerSnapshot {
  /** Töne für die Erkennung */
  effective: number[]
  /** physisch gehaltene Töne */
  held: number[]
  /** durchs Pedal gehaltene Töne */
  sustained: number[]
  pedal: boolean
}

type Clock = () => number

const BLOCK_RELEASE_MS = 80

export class NoteTracker {
  private held = new Map<number, Set<Source>>()
  private onTime = new Map<number, number>()
  private latched = new Set<number>()
  private sustained = new Set<number>()
  private lingering = new Map<number, number>()
  private pedal = false
  private timer: ReturnType<typeof setTimeout> | null = null
  /** zuletzt losgelassene Töne, um Blockakkorde von Arpeggios zu unterscheiden */
  private recentOffs: { note: number; t: number }[] = []

  constructor(
    private opts: TrackerOptions,
    private onChange: (s: TrackerSnapshot) => void,
    private now: Clock = () => performance.now()
  ) {}

  setOptions(opts: TrackerOptions): void {
    this.opts = opts
    if (!opts.usePedal) this.sustained.clear()
    if (opts.arpeggioMs <= 0) this.lingering.clear()
    this.emit()
  }

  noteOn(note: number, source: Source): void {
    let set = this.held.get(note)
    if (!set) {
      set = new Set()
      this.held.set(note, set)
      this.onTime.set(note, this.now())
    }
    set.add(source)
    this.sustained.delete(note)
    this.lingering.delete(note)
    // ein neuer Blockgriff beendet jedes Arpeggio
    if (new Set([...this.held.keys()].map((n) => n % 12)).size >= 3) this.lingering.clear()
    this.emit()
  }

  noteOff(note: number, source: Source): void {
    const set = this.held.get(note)
    if (!set) return
    set.delete(source)
    if (set.size > 0) return
    this.held.delete(note)
    const pressed = this.onTime.get(note) ?? this.now()
    this.onTime.delete(note)
    if (this.latched.has(note)) return this.emit()
    const t = this.now()
    // Mehrere Tasten fast gleichzeitig los = Blockakkord, dann klingt nichts nach
    this.recentOffs = this.recentOffs.filter((o) => t - o.t < BLOCK_RELEASE_MS)
    this.recentOffs.push({ note, t })
    const block = this.recentOffs.length >= 2
    if (this.pedal && this.opts.usePedal) {
      this.sustained.add(note)
    } else if (this.opts.arpeggioMs > 0 && t - pressed < this.opts.arpeggioMs && !block) {
      this.lingering.set(note, t + this.opts.arpeggioMs)
    }
    if (block) for (const o of this.recentOffs) this.lingering.delete(o.note)
    this.emit()
  }

  /** Umschalt-Klick: Ton festhalten oder lösen */
  toggleLatch(note: number): void {
    if (this.latched.has(note)) this.latched.delete(note)
    else this.latched.add(note)
    this.emit()
  }

  isLatched(note: number): boolean {
    return this.latched.has(note)
  }

  setPedal(down: boolean): void {
    if (this.pedal === down) return
    this.pedal = down
    if (!down) this.sustained.clear()
    this.emit()
  }

  /** alle Töne einer Quelle lösen (z. B. Gerät abgezogen, Fenster verliert den Fokus) */
  releaseSource(source: Source): void {
    for (const [note, set] of [...this.held]) {
      if (set.delete(source) && set.size === 0) {
        this.held.delete(note)
        this.onTime.delete(note)
      }
    }
    if (source === 'midi') {
      this.pedal = false
      this.sustained.clear()
    }
    this.emit()
  }

  clearAll(): void {
    this.held.clear()
    this.onTime.clear()
    this.latched.clear()
    this.sustained.clear()
    this.lingering.clear()
    this.pedal = false
    this.emit()
  }

  snapshot(): TrackerSnapshot {
    const t = this.now()
    for (const [n, exp] of [...this.lingering]) if (exp <= t) this.lingering.delete(n)
    const held = [...new Set([...this.held.keys(), ...this.latched])].sort((a, b) => a - b)
    const sustained = [...this.sustained].filter((n) => !held.includes(n)).sort((a, b) => a - b)
    const pcs = (notes: number[]) => new Set(notes.map((n) => n % 12)).size
    let effective = held
    // Greifst du drei oder mehr Töne, zählen nur diese; sonst helfen Pedal und Arpeggio-Fenster
    if (pcs(held) < 3) {
      const withPedal = [...new Set([...held, ...sustained])]
      effective = withPedal
      if (pcs(withPedal) < 3) effective = [...new Set([...withPedal, ...this.lingering.keys()])]
    }
    return { effective: effective.sort((a, b) => a - b), held, sustained, pedal: this.pedal }
  }

  private emit(): void {
    this.onChange(this.snapshot())
    this.schedule()
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (this.lingering.size === 0) return
    const next = Math.min(...this.lingering.values())
    const wait = Math.max(0, next - this.now()) + 5
    this.timer = setTimeout(() => {
      this.timer = null
      this.emit()
    }, wait)
  }
}
