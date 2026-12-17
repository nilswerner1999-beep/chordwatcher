import { type ReactNode, useEffect, useRef } from 'react'

interface Props {
  children: ReactNode
  onClose: () => void
  left?: boolean
  up?: boolean
  width?: number
}

export function Popover({ children, onClose, left, up, width }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = ref.current
      if (!el) return
      const anchor = el.parentElement
      if (anchor && anchor.contains(e.target as Node)) return
      onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  const style: React.CSSProperties = { width }
  if (up) Object.assign(style, { top: 'auto', bottom: 'calc(100% + 12px)' })
  return (
    <div ref={ref} className={`popover ${left ? 'left' : ''}`} style={style} role="dialog">
      {children}
    </div>
  )
}
