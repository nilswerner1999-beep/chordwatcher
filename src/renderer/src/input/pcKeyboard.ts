/**
 * PC-Tastatur als Klaviatur, belegt wie in Ableton über physische Tastencodes.
 * Deutsches Layout: weiße Tasten A S D F G H J K L Ö Ä, schwarze W E T Z U O P, Oktave Y/X.
 */

export const KEY_OFFSETS: Record<string, number> = {
  KeyA: 0,
  KeyW: 1,
  KeyS: 2,
  KeyE: 3,
  KeyD: 4,
  KeyF: 5,
  KeyT: 6,
  KeyG: 7,
  KeyY: 8,
  KeyH: 9,
  KeyU: 10,
  KeyJ: 11,
  KeyK: 12,
  KeyO: 13,
  KeyL: 14,
  KeyP: 15,
  Semicolon: 16,
  Quote: 17
}

export const OCTAVE_DOWN = 'KeyZ'
export const OCTAVE_UP = 'KeyX'

/** Beschriftung auf deutscher QWERTZ-Tastatur, falls das System kein Layout liefert */
const DE_LABELS: Record<string, string> = {
  KeyA: 'A',
  KeyW: 'W',
  KeyS: 'S',
  KeyE: 'E',
  KeyD: 'D',
  KeyF: 'F',
  KeyT: 'T',
  KeyG: 'G',
  KeyY: 'Z',
  KeyH: 'H',
  KeyU: 'U',
  KeyJ: 'J',
  KeyK: 'K',
  KeyO: 'O',
  KeyL: 'L',
  KeyP: 'P',
  Semicolon: 'Ö',
  Quote: 'Ä',
  KeyZ: 'Y',
  KeyX: 'X'
}

interface LayoutMap {
  get(code: string): string | undefined
}

/** Beschriftung je Code; nutzt die echte Belegung, wenn der Browser sie kennt */
export async function keyLabels(): Promise<Record<string, string>> {
  const out = { ...DE_LABELS }
  try {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap?: () => Promise<LayoutMap> } }).keyboard
    const map = kb?.getLayoutMap ? await kb.getLayoutMap() : null
    if (map) {
      for (const code of Object.keys(out)) {
        const v = map.get(code)
        if (v) out[code] = v.toUpperCase()
      }
    }
  } catch {
    /* Standard bleibt */
  }
  return out
}

/** Soll dieser Tastendruck als Note zählen? Nicht in Eingabefeldern und nicht mit Strg/Alt/Cmd */
export function isMusicKey(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false
  const t = e.target as HTMLElement | null
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return false
  return e.code in KEY_OFFSETS || e.code === OCTAVE_DOWN || e.code === OCTAVE_UP
}
