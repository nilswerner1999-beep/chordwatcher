import { type Key, pc, type SpellMode, spellPc } from '@/engine'
import type { Preview } from '@/preview'
import { midi, useStore } from '@/state/store'

const KICKER: Record<Preview['kind'], string> = {
  suggestion: 'so greifst du',
  extension: 'mehr farbe',
  lookup: 'nachgeschlagen',
  stage: 'andere griffe',
  history: 'aus dem verlauf'
}

const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11]
const isWhite = (n: number) => WHITE_PCS.includes(pc(n))

/** Kleine Tastatur mit dem Griff und Fingersatz */
function MiniKeys({ p, spelling, keyObj }: { p: Preview; spelling: SpellMode; keyObj: Key | null }) {
  const lo = Math.min(...p.notes)
  const hi = Math.max(...p.notes)
  let start = lo - 1 - pc(lo - 1) // C unter dem tiefsten Ton
  let end = hi + 1 + (11 - pc(hi + 1)) // B über dem höchsten Ton
  if (end - start < 23) end += 12
  if (end - start > 47) start = end - 47
  const keys: { note: number; white: boolean; pos: number }[] = []
  let w = 0
  for (let n = start; n <= end; n++) {
    if (isWhite(n)) keys.push({ note: n, white: true, pos: w++ })
    else keys.push({ note: n, white: false, pos: w })
  }
  const fingerOf = new Map(p.fingers.map((f) => [f.note, f]))
  const nm = (n: number) => spellPc(pc(n), spelling, keyObj)
  const bw = (100 / w) * 0.6

  const keyEl = (k: { note: number; white: boolean; pos: number }) => {
    const role = p.roles.get(k.note)
    const f = fingerOf.get(k.note)
    const isNew = p.added.includes(k.note)
    const cls = ['mk', k.white ? 'white' : 'black']
    if (role) cls.push('r-' + role.role)
    if (role && isNew) cls.push('new')
    const style = k.white ? undefined : { left: `calc(${(k.pos / w) * 100}% - ${bw / 2}%)`, width: `${bw}%` }
    return (
      <div key={k.note} className={cls.join(' ')} style={style}>
        {f && (
          <span className={`finger ${f.hand === 'L' ? 'left' : ''}`} title={f.hand === 'L' ? 'linke Hand' : 'rechte Hand'}>
            {f.finger}
          </span>
        )}
        {role && <span className="mk-name">{nm(k.note)}</span>}
      </div>
    )
  }

  return (
    <div className="minikeys" aria-hidden="true">
      <div className="mk-whites">{keys.filter((k) => k.white).map(keyEl)}</div>
      {keys.filter((k) => !k.white).map(keyEl)}
    </div>
  )
}

interface Props {
  preview: Preview | null
  /** Vorschau ist nur ein Tipp (nichts unter der Maus) */
  idle: boolean
  spelling: SpellMode
  keyObj: Key | null
  current: number[]
}

export function GripCard({ preview, idle, spelling, keyObj, current }: Props) {
  const setVariant = useStore((s) => s.setVariant)
  const midiOutput = useStore((s) => s.settings.midiOutput)
  if (!preview) {
    return (
      <div className="grip sheet">
        <p className="grip-empty">
          Hier siehst du, wie ein Akkord gegriffen wird: Maus über einen Vorschlag, einen Akkord im Verlauf oder oben an der Tastatur einen Namen nachschlagen.
        </p>
      </div>
    )
  }
  const pickVariant = (v: string) => {
    setVariant(preview.id, v)
    const notes = preview.variantNotes[v]
    if (midiOutput && notes?.length) midi.send(notes, 850)
  }
  const nm = (n: number) => spellPc(pc(n), spelling, keyObj)
  const hands = new Set(preview.fingers.map((f) => f.hand))
  const rh = preview.fingers.filter((f) => f.hand === 'R').map((f) => f.finger).join(' ')
  const lh = preview.fingers.filter((f) => f.hand === 'L').map((f) => f.finger).join(' ')
  const isAuto = preview.variant === 'auto'
  const move =
    preview.kind === 'extension' && isAuto
      ? `${preview.added.map(nm).join(' ')} dazu, alles andere bleibt`
      : current.length && preview.kind !== 'history'
        ? [
            preview.kept.length ? `${preview.kept.map(nm).join(' und ')} ${preview.kept.length > 1 ? 'bleiben' : 'bleibt'}` : '',
            ...preview.moves.map((m) => `${nm(m.from)} → ${nm(m.to)}`),
            !isAuto && preview.added.length ? `neu: ${preview.added.map(nm).join(' ')}` : ''
          ]
            .filter(Boolean)
            .join(' · ')
        : ''
  return (
    <div className={`grip sheet ${idle ? 'idle' : ''}`} aria-live="polite">
      <div className="grip-head">
        <span className="grip-kicker">{idle ? 'tipp: als nächstes' : KICKER[preview.kind]}</span>
        <b className="grip-name">{preview.firstName}</b>
        <span className="grip-tag">{preview.kind === 'lookup' || preview.kind === 'stage' || preview.kind === 'history' ? '' : preview.tag}</span>
        {preview.hit && <span className="grip-hit">getroffen ✓</span>}
      </div>
      <MiniKeys p={preview} spelling={spelling} keyObj={keyObj} />
      {!idle && preview.variants.length > 1 && (
        <div className="variants" role="group" aria-label="Griff-Varianten">
          {preview.variants.map((v) => (
            <button
              type="button"
              key={v.id}
              className={v.id === preview.variant ? 'on' : ''}
              aria-pressed={v.id === preview.variant}
              onClick={() => pickVariant(v.id)}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}
      <div className="grip-lines">
        <span>
          <b>töne</b> {preview.notes.map(nm).join(' ')} · {hands.has('L') ? `links ${lh} · rechts ${rh}` : `rechte hand ${rh}`}
        </span>
        {move && (
          <span>
            <b>wechsel</b> {move}
            {preview.kind === 'suggestion' && isAuto && current.length > 0 ? ` (${preview.distance} halbtöne)` : ''}
          </span>
        )}
        {preview.then && (
          <span>
            <b>dann</b> {preview.then}
          </span>
        )}
        {preview.hint && preview.why.length === 0 && <span className="grip-hint">{preview.hint}</span>}
      </div>
      {preview.why.length > 0 && (
        <div className="grip-why">
          <b>warum</b>
          {preview.why.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
      )}
    </div>
  )
}
