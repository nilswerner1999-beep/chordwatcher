/// <reference types="vite/client" />
import type { DesktopApi } from '../../preload'

declare global {
  interface Window {
    cw?: DesktopApi
  }
}

export {}

declare global {
  const __APP_VERSION__: string
}
