import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/app.css'
import { isMiniWindow } from './platform'

const root = createRoot(document.getElementById('root')!)

async function boot() {
  if (isMiniWindow) {
    const { MiniApp } = await import('./ui/MiniApp')
    document.title = 'ChordWatcher Mini'
    root.render(
      <StrictMode>
        <MiniApp />
      </StrictMode>
    )
  } else {
    const { App } = await import('./App')
    root.render(
      <StrictMode>
        <App />
      </StrictMode>
    )
  }
}

void boot()
