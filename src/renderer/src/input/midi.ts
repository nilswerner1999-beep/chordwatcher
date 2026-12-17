/**
 * Web MIDI: Eingänge mit Hot-Plug, Kanalfilter, Pedal (CC64) und optional ein Ausgang für Vorschläge.
 * Standard ist „automatisch“: alle Keyboards, aber keine DAW- oder virtuellen Ports, denn die schicken
 * oft Steuer-Noten ohne Note-Off (typisch: ein hängendes C0).
 */

export type MidiStatus = 'idle' | 'unsupported' | 'denied' | 'unavailable' | 'ready'

export interface MidiPort {
  id: string
  name: string
  /** DAW-, Steuer- oder virtueller Port: im Modus „automatisch“ nicht abgehört */
  control: boolean
}

export interface MidiLogEntry {
  t: number
  port: string
  text: string
  ignored?: string
}

export interface MidiHandlers {
  noteOn: (note: number, velocity: number) => void
  noteOff: (note: number) => void
  pedal: (down: boolean) => void
  allOff: () => void
  ports: (inputs: MidiPort[], outputs: MidiPort[]) => void
  activity?: () => void
  log?: (e: MidiLogEntry) => void
}

/** Namen, an denen man Steuer- und virtuelle Ports erkennt */
const CONTROL_PORT = /\b(DAW|MIDIIN[2-9]|InControl|MCU|HUI|Mackie|loopMIDI|Virtual|IAC)\b/i

export const isControlPort = (name: string): boolean => CONTROL_PORT.test(name)

/** Klavierumfang A0 bis C8 */
export const PIANO_LOW = 21
export const PIANO_HIGH = 108

type NoteHandlers = Pick<MidiHandlers, 'noteOn' | 'noteOff' | 'pedal' | 'allOff'>

/** Rohe MIDI-Bytes deuten (auch für Tests ohne Web MIDI) */
export function parseMidi(data: ArrayLike<number>, channelFilter: number, h: NoteHandlers): void {
  if (data.length < 1) return
  const status = data[0] & 0xf0
  const channel = (data[0] & 0x0f) + 1
  if (status < 0x80 || status > 0xe0) return
  if (channelFilter > 0 && channel !== channelFilter) return
  const d1 = data[1] ?? 0
  const d2 = data[2] ?? 0
  switch (status) {
    case 0x90:
      if (d2 > 0) h.noteOn(d1, d2)
      else h.noteOff(d1)
      break
    case 0x80:
      h.noteOff(d1)
      break
    case 0xb0:
      if (d1 === 64) h.pedal(d2 >= 64)
      else if (d1 === 123 || d1 === 120) h.allOff()
      break
  }
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const noteText = (n: number) => `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 1}`

/** Kurzbeschreibung einer Nachricht für den Monitor */
export function describeMidi(data: ArrayLike<number>): string {
  const status = data[0] & 0xf0
  const ch = (data[0] & 0x0f) + 1
  const d1 = data[1] ?? 0
  const d2 = data[2] ?? 0
  switch (status) {
    case 0x90:
      return d2 > 0 ? `Note an ${noteText(d1)} (${d1}), Anschlag ${d2}, Kanal ${ch}` : `Note aus ${noteText(d1)} (${d1}), Kanal ${ch}`
    case 0x80:
      return `Note aus ${noteText(d1)} (${d1}), Kanal ${ch}`
    case 0xb0:
      return d1 === 64 ? `Pedal ${d2 >= 64 ? 'gedrückt' : 'los'}, Kanal ${ch}` : `Regler CC${d1} = ${d2}, Kanal ${ch}`
    case 0xe0:
      return `Pitchbend, Kanal ${ch}`
    case 0xd0:
    case 0xa0:
      return `Aftertouch, Kanal ${ch}`
    case 0xc0:
      return `Programm ${d1 + 1}, Kanal ${ch}`
    default:
      return 'Systemnachricht'
  }
}

export interface MidiConfig {
  input: string // 'auto' | 'all' | Port-ID
  channel: number
  output: string
  pianoRange: boolean
}

export class MidiManager {
  status: MidiStatus = 'idle'
  private access: MIDIAccess | null = null
  private cfg: MidiConfig = { input: 'auto', channel: 0, output: '', pianoRange: true }
  private bound = new Set<string>()

  constructor(private h: MidiHandlers) {}

  async init(): Promise<MidiStatus> {
    if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) {
      this.status = 'unsupported'
      return this.status
    }
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false })
    } catch (e) {
      const name = (e as { name?: string })?.name
      // verweigert vs. Treiber/System nicht bereit
      this.status = name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable'
      return this.status
    }
    this.status = 'ready'
    this.access.onstatechange = () => this.refresh()
    this.refresh()
    return this.status
  }

  configure(cfg: MidiConfig): void {
    const changedInputs = cfg.input !== this.cfg.input || cfg.output !== this.cfg.output
    this.cfg = cfg
    if (changedInputs) this.h.allOff()
    this.refresh()
  }

  /** Hört dieser Port nach den aktuellen Einstellungen mit? */
  private listens(port: MidiPort, outputName: string | null): boolean {
    if (outputName && port.name === outputName) return false // eigenes MIDI-Out nicht zurückhören
    if (this.cfg.input === 'all') return true
    if (this.cfg.input === 'auto') return !port.control
    return this.cfg.input === port.id
  }

  private refresh(): void {
    if (!this.access) return
    const inputs: MidiPort[] = []
    const outputs: MidiPort[] = []
    const present = new Set<string>()
    let outputName: string | null = null
    this.access.outputs.forEach((port) => {
      if (port.state === 'disconnected') return
      const name = port.name || 'MIDI-Ausgang'
      outputs.push({ id: port.id, name, control: isControlPort(name) })
      if (port.id === this.cfg.output) outputName = name
    })
    this.access.inputs.forEach((port) => {
      if (port.state === 'disconnected') return
      const name = port.name || 'MIDI-Eingang'
      const info: MidiPort = { id: port.id, name, control: isControlPort(name) }
      inputs.push(info)
      present.add(port.id)
      if (this.listens(info, outputName)) {
        port.onmidimessage = (e: MIDIMessageEvent) => {
          if (!e.data) return
          this.handle(name, e.data)
        }
        this.bound.add(port.id)
      } else {
        // nicht gewählte Ports nur für den Monitor mitlesen
        port.onmidimessage = (e: MIDIMessageEvent) => {
          if (!e.data || (e.data[0] & 0xf0) < 0x80 || e.data[0] >= 0xf0) return
          this.h.log?.({ t: performance.now(), port: name, text: describeMidi(e.data), ignored: 'port nicht gewählt' })
        }
        if (this.bound.delete(port.id)) this.h.allOff()
      }
    })
    // ausgesteckte Geräte: hängende Töne lösen
    for (const id of [...this.bound]) {
      if (!present.has(id)) {
        this.bound.delete(id)
        this.h.allOff()
      }
    }
    this.h.ports(inputs, outputs)
  }

  private handle(port: string, data: Uint8Array): void {
    if (data.length < 1 || (data[0] & 0xf0) < 0x80 || data[0] >= 0xf0) return
    const status = data[0] & 0xf0
    const isNote = status === 0x90 || status === 0x80
    const note = data[1] ?? 0
    const outside = isNote && this.cfg.pianoRange && (note < PIANO_LOW || note > PIANO_HIGH)
    const otherChannel = this.cfg.channel > 0 && (data[0] & 0x0f) + 1 !== this.cfg.channel
    if (isNote || status === 0xb0) {
      this.h.log?.({
        t: performance.now(),
        port,
        text: describeMidi(data),
        ignored: outside ? 'außerhalb A0–C8' : otherChannel ? 'anderer kanal' : undefined
      })
    }
    if (outside) return
    this.h.activity?.()
    parseMidi(data, this.cfg.channel, this.h)
  }

  /** Töne an den gewählten Ausgang schicken (stummes Vorhören in der DAW) */
  send(notes: number[], durationMs = 900, velocity = 92): boolean {
    if (!this.access || !this.cfg.output) return false
    const out = this.access.outputs.get(this.cfg.output)
    if (!out) return false
    const ch = this.cfg.channel > 0 ? this.cfg.channel - 1 : 0
    const t = performance.now()
    for (const n of notes) out.send([0x90 | ch, n & 0x7f, velocity], t)
    for (const n of notes) out.send([0x80 | ch, n & 0x7f, 0], t + durationMs)
    return true
  }
}
