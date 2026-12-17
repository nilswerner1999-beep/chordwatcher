import { useEffect, useState } from 'react'
import { useInputs, useMiniBridge } from './hooks'
import { useStore } from './state/store'
import { Header } from './ui/Header'
import { History } from './ui/History'
import { Keyboard } from './ui/Keyboard'
import { SettingsSheet } from './ui/SettingsSheet'
import { Stage } from './ui/Stage'
import { Suggestions } from './ui/Suggestions'
import { Toast } from './ui/Toast'
import { UpdateBanner } from './ui/UpdateBanner'

export function App() {
  const theme = useStore((s) => s.settings.theme)
  const [settingsOpen, setSettingsOpen] = useState(false)
  useInputs()
  useMiniBridge()

  useEffect(() => {
    document.body.style.background = theme === 'night' ? '#17423a' : '#f2d27c'
    document.documentElement.style.colorScheme = theme === 'night' ? 'dark' : 'light'
  }, [theme])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useStore.setState({ pinId: null })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className={`app th-${theme}`}>
      <Header onSettings={() => setSettingsOpen(true)} />
      <UpdateBanner />
      <div className="main">
        <div className="left">
          <Stage />
          <Keyboard />
        </div>
        <Suggestions />
      </div>
      <History />
      <Toast />
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}
