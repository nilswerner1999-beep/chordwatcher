import { useEffect } from 'react'
import { isMusicKey, KEY_OFFSETS, OCTAVE_DOWN, OCTAVE_UP } from '@/input/pcKeyboard'
import { miniSnapshot } from '@/mini'
import { onStateRequested, sendState } from '@/platform'
import { startInput, tracker, useStore } from '@/state/store'

/** MIDI starten, PC-Tastatur und Fokusverlust behandeln */
export function useInputs(): void {
  useEffect(() => {
    void startInput()
    const pressed = new Map<string, number>()
    const down = (e: KeyboardEvent) => {
      if (!isMusicKey(e)) return
      e.preventDefault()
      if (e.repeat) return
      const st = useStore.getState()
      if (e.code === OCTAVE_DOWN || e.code === OCTAVE_UP) {
        const next = Math.min(96, Math.max(24, st.settings.pcOctave + (e.code === OCTAVE_UP ? 12 : -12)))
        st.setSettings({ pcOctave: next })
        st.showToast(`PC-Tastatur ab Oktave ${Math.floor(next / 12) - 1}`)
        return
      }
      const note = st.settings.pcOctave + KEY_OFFSETS[e.code]
      pressed.set(e.code, note)
      tracker.noteOn(note, 'pc')
    }
    const up = (e: KeyboardEvent) => {
      const note = pressed.get(e.code)
      if (note === undefined) return
      pressed.delete(e.code)
      tracker.noteOff(note, 'pc')
    }
    const blur = () => {
      pressed.clear()
      tracker.releaseSource('pc')
      tracker.releaseSource('mouse')
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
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
