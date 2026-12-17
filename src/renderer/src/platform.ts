/**
 * Brücke zwischen Oberfläche und Plattform: Electron (window.cw) oder Webversion.
 */

export const isDesktop = typeof window !== 'undefined' && !!window.cw
export const isMiniWindow = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mini')

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('chordwatcher') : null
let popup: Window | null = null

export function sendState(snapshot: unknown): void {
  if (window.cw) window.cw.sendState(snapshot)
  else channel?.postMessage({ type: 'state', snapshot })
}

export function onState(cb: (snapshot: unknown) => void): () => void {
  if (window.cw) return window.cw.onState(cb)
  if (!channel) return () => {}
  const h = (e: MessageEvent) => {
    if (e.data?.type === 'state') cb(e.data.snapshot)
  }
  channel.addEventListener('message', h)
  return () => channel.removeEventListener('message', h)
}

/** Mini-Fenster bittet das Hauptfenster um den aktuellen Stand */
export function requestState(): void {
  if (window.cw) window.cw.requestState()
  else channel?.postMessage({ type: 'request' })
}

export function onStateRequested(cb: () => void): () => void {
  if (window.cw) return window.cw.onStateRequested(cb)
  if (!channel) return () => {}
  const h = (e: MessageEvent) => {
    if (e.data?.type === 'request') cb()
  }
  channel.addEventListener('message', h)
  return () => channel.removeEventListener('message', h)
}

export async function toggleMini(): Promise<boolean> {
  if (window.cw) return window.cw.toggleMini()
  if (popup && !popup.closed) {
    popup.close()
    popup = null
    return false
  }
  popup = window.open('?mini=1', 'chordwatcher-mini', 'width=470,height=220,menubar=no,toolbar=no,location=no')
  return !!popup
}

export function onMiniChanged(cb: (open: boolean) => void): () => void {
  if (window.cw) return window.cw.onMiniChanged(cb)
  const t = window.setInterval(() => {
    if (popup && popup.closed) {
      popup = null
      cb(false)
    }
  }, 1000)
  return () => window.clearInterval(t)
}

export function focusMain(): void {
  if (window.cw) window.cw.focusMain()
  else window.opener?.focus()
}

export function closeMini(): void {
  if (window.cw) window.cw.closeMini()
  else window.close()
}

export async function pinMini(pinned: boolean): Promise<boolean> {
  if (window.cw) return window.cw.pinMini(pinned)
  return pinned
}

export function openExternal(url: string): void {
  if (window.cw) window.cw.openExternal(url)
  else window.open(url, '_blank', 'noopener')
}

export async function appVersion(): Promise<string> {
  if (window.cw) return window.cw.version()
  return __APP_VERSION__
}

/** Datei speichern: Desktop mit Speichern-Dialog, Web als Download */
export async function saveFile(name: string, data: Uint8Array | string, mime: string, ext: string): Promise<string | null> {
  if (window.cw) return window.cw.saveFile(name, data, [{ name: ext.toUpperCase(), extensions: [ext] }])
  const blob = new Blob([typeof data === 'string' ? data : new Uint8Array(data)], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return name
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}
