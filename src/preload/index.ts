import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

type Listener<T> = (value: T) => void

function subscribe<T>(channel: string, cb: Listener<T>): () => void {
  const handler = (_e: IpcRendererEvent, value: T) => cb(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api = {
  desktop: true as const,
  platform: process.platform,
  sendState: (snapshot: unknown) => ipcRenderer.send('cw:state', snapshot),
  onState: (cb: Listener<unknown>) => subscribe('cw:state', cb),
  requestState: () => ipcRenderer.send('cw:mini-request-state'),
  onStateRequested: (cb: Listener<void>) => subscribe('cw:mini-request-state', cb),
  toggleMini: () => ipcRenderer.invoke('cw:mini-toggle') as Promise<boolean>,
  onMiniChanged: (cb: Listener<boolean>) => subscribe('cw:mini-changed', cb),
  pinMini: (pinned: boolean) => ipcRenderer.invoke('cw:mini-pin', pinned) as Promise<boolean>,
  closeMini: () => ipcRenderer.send('cw:mini-close'),
  focusMain: () => ipcRenderer.send('cw:focus-main'),
  openExternal: (url: string) => ipcRenderer.send('cw:open-external', url),
  version: () => ipcRenderer.invoke('cw:version') as Promise<string>,
  saveFile: (name: string, data: Uint8Array | string, filters?: { name: string; extensions: string[] }[]) =>
    ipcRenderer.invoke('cw:save-file', { name, data, filters }) as Promise<string | null>
}

export type DesktopApi = typeof api

contextBridge.exposeInMainWorld('cw', api)
