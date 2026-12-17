import { useEffect, useState } from 'react'
import type { MiniSnapshot } from '@/mini'
import { closeMini, focusMain, isDesktop, onState, pinMini, requestState } from '@/platform'
import { ExtrudedChord } from './ExtrudedChord'

export function MiniApp() {
  const [snap, setSnap] = useState<MiniSnapshot | null>(null)
  const [pinned, setPinned] = useState(true)

  useEffect(() => {
    const off = onState((s) => setSnap(s as MiniSnapshot))
    requestState()
    return off
  }, [])

  const theme = snap?.theme ?? 'paper'
  const has = snap && snap.kind !== 'none'

  return (
    <div className={`mini th-${theme}`}>
      <div className="mini-chord">
        {has ? (
          <ExtrudedChord
            rootName={snap.rootName}
            suffix={snap.suffix}
            bassName={snap.bassName}
            active={snap.active}
            animKey={snap.symbol + snap.numeral}
            label={snap.symbol}
          />
        ) : (
          <ExtrudedChord rootName="spiel" suffix="" bassName={null} active={false} word />
        )}
      </div>
      <div className="mini-side">
        <div className="mini-top">
          <span className="mini-key">{snap?.keyText ?? ''}</span>
          {isDesktop && (
            <button
              type="button"
              className={`mini-btn ${pinned ? 'on' : ''}`}
              aria-label={pinned ? 'Nicht mehr im Vordergrund halten' : 'Im Vordergrund halten'}
              title={pinned ? 'bleibt im vordergrund' : 'normal'}
              onClick={async () => setPinned(await pinMini(!pinned))}
            >
              <svg viewBox="0 0 24 24">
                <path d="M9 3h6l-1 6 4 4H6l4-4-1-6zM12 13v8" />
              </svg>
            </button>
          )}
          <button type="button" className="mini-btn" aria-label="Großes Fenster öffnen" title="großes fenster" onClick={() => focusMain()}>
            <svg viewBox="0 0 24 24">
              <path d="M14 4h6v6M20 4l-8 8M10 20H4v-6" />
            </svg>
          </button>
          <button type="button" className="mini-btn" aria-label="Mini-Fenster schließen" title="schließen" onClick={() => closeMini()}>
            <svg viewBox="0 0 24 24">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {has && (
          <span className="sticker anim" key={snap.symbol + snap.numeral}>
            {snap.numeral && <b>{snap.numeral}</b>}
            <span>{snap.label}</span>
          </span>
        )}
        <div className="mini-notes">{has ? snap.notes : 'warte auf töne'}</div>
        {has && snap.next.length > 0 && (
          <div className="mini-next">
            danach
            {snap.next.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
