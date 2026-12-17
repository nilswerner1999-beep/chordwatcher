/**
 * Web MIDI: Eingänge mit Hot-Plug, Kanalfilter, Pedal (CC64) und optional ein Ausgang für Vorschläge.
 */

export type MidiStatus = 'idle' | 'unsupported' | 'denied' | 'unavailable' | 'ready'

export interface MidiPort {
  id: string
  name: string
}

export interface MidiHandlers {
  noteOn: (note: number, velocity: number) => void
  noteOff: (note: number) => void
  pedal: (down: boolean) => void
  allOff: () => void
  ports: (inputs: MidiPort[], outputs: MidiPort[]) => void
  activity?: () => void
}

/** Rohe MIDI-Bytes deuten (auch für Tests ohne Web MIDI) */
export function parseMidi(data: ArrayLike<number>, channelFilter: number, h: Pick<MidiHandlers, 'noteOn' | 'noteOff' | 'pedal' | 'allOff'>): void {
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

export class MidiManager {
  status: MidiStatus = 'idle'
  private access: MIDIAccess | null = null
  private inputFilter = 'all'
  private channel = 0
  private outputId = ''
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

  configure(input: string, channel: number, output: string): void {
    this.inputFilter = input
    this.channel = channel
    this.outputId = output
    this.refresh()
  }

  private refresh(): void {
    if (!this.access) return
    const inputs: MidiPort[] = []
    const outputs: MidiPort[] = []
    const present = new Set<string>()
    this.access.inputs.forEach((port) => {
      if (port.state === 'disconnected') return
      inputs.push({ id: port.id, name: port.name || 'MIDI-Eingang' })
      present.add(port.id)
      const wanted = this.inputFilter === 'all' || this.inputFilter === port.id
      if (wanted) {
        port.onmidimessage = (e: MIDIMessageEvent) => {
          if (!e.data) return
          this.h.activity?.()
          parseMidi(e.data, this.channel, this.h)
        }
        this.bound.add(port.id)
      } else if (this.bound.has(port.id)) {
        port.onmidimessage = null
        this.bound.delete(port.id)
      }
    })
    // ausgesteckte Geräte: hängende Töne lösen
    for (const id of [...this.bound]) {
      if (!present.has(id)) {
        this.bound.delete(id)
        this.h.allOff()
      }
    }
    this.access.outputs.forEach((port) => {
      if (port.state === 'disconnected') return
      outputs.push({ id: port.id, name: port.name || 'MIDI-Ausgang' })
    })
    this.h.ports(inputs, outputs)
  }

  /** Töne an den gewählten Ausgang schicken (stummes Vorhören in der DAW) */
  send(notes: number[], durationMs = 900, velocity = 92): boolean {
    if (!this.access || !this.outputId) return false
    const out = this.access.outputs.get(this.outputId)
    if (!out) return false
    const ch = this.channel > 0 ? this.channel - 1 : 0
    const t = performance.now()
    for (const n of notes) out.send([0x90 | ch, n & 0x7f, velocity], t)
    for (const n of notes) out.send([0x80 | ch, n & 0x7f, 0], t + durationMs)
    return true
  }
}
