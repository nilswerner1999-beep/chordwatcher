import { useEffect, useState } from 'react'
import { appVersion, isDesktop, openExternal } from '@/platform'

const API = 'https://api.github.com/repos/nilswerner1999-beep/chordwatcher/releases/latest'

function newer(a: string, b: string): boolean {
  const pa = a.replace(/^v/, '').split('.').map(Number)
  const pb = b.replace(/^v/, '').split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) > (pb[i] ?? 0)) return true
    if ((pa[i] ?? 0) < (pb[i] ?? 0)) return false
  }
  return false
}

/** Hinweis auf eine neue Version (nur Desktop, ein Abruf beim Start) */
export function UpdateBanner() {
  const [info, setInfo] = useState<{ tag: string; url: string } | null>(null)
  useEffect(() => {
    if (!isDesktop) return
    let gone = false
    const t = setTimeout(async () => {
      try {
        const [current, res] = await Promise.all([appVersion(), fetch(API, { headers: { Accept: 'application/vnd.github+json' } })])
        if (!res.ok) return
        const data = (await res.json()) as { tag_name?: string; html_url?: string }
        if (!gone && data.tag_name && data.html_url && newer(data.tag_name, current)) setInfo({ tag: data.tag_name, url: data.html_url })
      } catch {
        /* offline */
      }
    }, 4000)
    return () => {
      gone = true
      clearTimeout(t)
    }
  }, [])
  if (!info) return null
  return (
    <div className="update-banner" role="status">
      Neue Version {info.tag} ist da.
      <button type="button" className="btn" onClick={() => openExternal(info.url)}>
        herunterladen
      </button>
      <button type="button" className="btn" onClick={() => setInfo(null)}>
        später
      </button>
    </div>
  )
}
