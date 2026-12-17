import { useLayoutEffect, useMemo, useRef, useState } from 'react'

interface Part {
  text: string
  size: number
  rise: number
}

const F = 290

/** Akkordsymbol im Leadsheet-Satz: Vorzeichen und Erweiterungen hochgestellt, Bass klein dahinter */
export function typeset(rootName: string, suffix: string, bassName: string | null, word = false): Part[] {
  if (word) return [{ text: rootName, size: 1, rise: 0 }]
  const parts: Part[] = []
  const letter = rootName.slice(0, 1)
  const acc = rootName.slice(1)
  if (letter) parts.push({ text: letter, size: 1, rise: 0 })
  if (acc) parts.push({ text: acc, size: 0.56, rise: 0.38 })
  let rest = suffix
  if (rest.startsWith('m') && !rest.startsWith('maj')) {
    parts.push({ text: 'm', size: 1, rise: 0 })
    rest = rest.slice(1)
  }
  if (rest) parts.push({ text: rest, size: rest.length > 4 ? 0.46 : 0.58, rise: 0.41 })
  if (bassName) parts.push({ text: '/' + bassName, size: 0.44, rise: 0 })
  return parts
}

function Tspans({ parts }: { parts: Part[] }) {
  let prevRise = 0
  return (
    <>
      {parts.map((p, i) => {
        const dy = -(p.rise - prevRise) * F
        prevRise = p.rise
        return (
          <tspan key={i} dy={dy || undefined} fontSize={p.size * F} dx={i > 0 && p.text.startsWith('/') ? 0.04 * F : undefined}>
            {p.text}
          </tspan>
        )
      })}
    </>
  )
}

const LAYERS = [8, 7, 6, 5, 4, 3, 2, 1]
const EX = 2.7
const EY = 3.2

interface Props {
  rootName: string
  suffix: string
  bassName: string | null
  /** gedrückt oder nur zuletzt gespielt */
  active?: boolean
  /** ändert sich bei jedem neuen Akkord und startet die Animation */
  animKey?: string
  className?: string
  label?: string
  /** normales Wort statt Akkordsymbol */
  word?: boolean
}

export function ExtrudedChord({ rootName, suffix, bassName, active = true, animKey, className = '', label, word = false }: Props) {
  const parts = useMemo(() => typeset(rootName, suffix, bassName, word), [rootName, suffix, bassName, word])
  const faceRef = useRef<SVGTextElement>(null)
  const estimate = parts.reduce((w, p) => w + p.text.length * p.size * F * 0.62, 0)
  const [box, setBox] = useState({ x: -10, y: -F * 0.95, w: estimate + 60, h: F * 1.12 })

  useLayoutEffect(() => {
    const measure = () => {
      const el = faceRef.current
      if (!el) return
      try {
        const b = el.getBBox()
        if (b.width > 0) {
          setBox({ x: b.x - 14, y: b.y - 12, w: b.width + 14 + 8 * EX + 22, h: b.height + 12 + 8 * EY + 14 })
        }
      } catch {
        /* nicht gerendert */
      }
    }
    measure()
    void document.fonts?.ready.then(measure)
  }, [parts])

  const text = (cls: string, extra: Record<string, unknown> = {}) => (
    <text x={0} y={0} className={cls} {...extra}>
      <Tspans parts={parts} />
    </text>
  )

  return (
    <svg
      className={`chord-svg ${active ? '' : 'inactive'} ${className}`}
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      preserveAspectRatio="xMinYMid meet"
      style={{ aspectRatio: `${box.w} / ${box.h}` }}
      role="img"
      aria-label={label ?? rootName + suffix + (bassName ? '/' + bassName : '')}
    >
      {LAYERS.map((i) => (
        <g key={i} transform={`translate(${EX * i} ${EY * i})`}>
          {text('layer', { 'aria-hidden': true })}
        </g>
      ))}
      <g key={'f' + animKey}>
        <text x={0} y={0} className={`face ${animKey ? 'anim' : ''}`} ref={faceRef}>
          <Tspans parts={parts} />
        </text>
        {text(`contour ${animKey ? 'anim' : ''}`, { 'aria-hidden': true })}
      </g>
    </svg>
  )
}
