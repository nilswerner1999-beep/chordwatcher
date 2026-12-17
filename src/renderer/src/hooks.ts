import { useEffect } from 'react'
import { miniSnapshot } from '@/mini'
import { onStateRequested, sendState } from '@/platform'
import { startInput, tracker, useStore } from '@/state/store'

/** MIDI starten; beim Fokusverlust Maustöne lösen (MIDI läuft im Hintergrund weiter) */
export function useInputs(): void {
  useEffect(() => {
    void startInput()
    const blur = () => tracker.releaseSource('mouse')
    window.addEventListener('blur', blur)
    return () => window.removeEventListener('blur', blur)
  }, [])
}

/** Stand ans Mini-Fenster schicken, höchstens einmal pro Frame */
export function useMiniBridge(): void {
  useEffect(() => {
    let frame = 0
    const push = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (useStore.getState().miniOpen) sendState(miniSnapshot())
      })
    }
    const unsub = useStore.subscribe((s, prev) => {
      if (s.stage !== prev.stage || s.groups !== prev.groups || s.settings !== prev.settings || s.autoKey !== prev.autoKey || s.miniOpen !== prev.miniOpen) push()
    })
    const offReq = onStateRequested(() => sendState(miniSnapshot()))
    return () => {
      unsub()
      offReq()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])
}
