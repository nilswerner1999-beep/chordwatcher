import { useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { type Key, keyName, pc, spellPc } from '@/engine'
import { akkordLaborJson, chordsText, entryName, entryNumeral, midiFile, numeralsText, patternOf } from '@/export'
import { printSheet } from '@/export/printSheet'
import { copyText, saveFile } from '@/platform'
import { effectiveKey, useStore } from '@/state/store'
import { Popover } from './Popover'

/** Stufe → Akkord in der Tonart (für „fehlt noch V7“) */
function chordForBase(base: string, key: Key, spelling: 'sharp' | 'flat' | 'key'): string {
  const major: Record<string, [number, string]> = { I: [0, ''], ii: [2, 'm'], iii: [4, 'm'], IV: [5, ''], V: [7, '7'], vi: [9, 'm'], 'vii°': [11, '°'] }
  const minor: Record<string, [number, string]> = { i: [0, 'm'], 'ii°': [2, '°'], III: [3, ''], iv: [5, 'm'], V: [7, '7'], VI: [8, ''], VII: [10, ''] }
  const t = (key.mode === 'major' ? major : minor)[base]
  if (!t) return base
  return spellPc(pc(key.tonic + t[0]), spelling, key) + t[1]
}

export function History() {
  const { history, settings } = useStore(useShallow((s) => ({ history: s.history, settings: s.settings })))
  const key = useStore((s) => effectiveKey(s))
  const clearHistory = useStore((s) => s.clearHistory)
  const removeEntry = useStore((s) => s.removeEntry)
  const showToast = useStore((s) => s.showToast)
  const [exportOpen, setExportOpen] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const spelling = settings.spelling

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' })
  }, [history.length])

  const pattern = useMemo(() => patternOf(history, key), [history, key])
  const describePattern = (seq: string[], name: string) => (seq.join('–') === name ? `${name} erkannt` : `${seq.join('–')} erkannt: ${name}`)
  const patternText = pattern.complete
    ? describePattern(pattern.complete.seq, pattern.complete.name)
    : pattern.partial
      ? describePattern(pattern.partial.seq, pattern.partial.name)
      : null

  const copyChords = async () => {
    if (!history.length) return
    const ok = await copyText(chordsText(history, spelling === 'key' ? 'key' : spelling, key))
    showToast(ok ? 'Akkorde kopiert' : 'Kopieren nicht möglich')
  }
  const copyNumerals = async () => {
    if (!history.length || !key) return
    const ok = await copyText(numeralsText(history, key))
    showToast(ok ? 'Stufen kopiert' : 'Kopieren nicht möglich')
  }
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
  const doExport = async (kind: 'midi' | 'labor' | 'png') => {
    setExportOpen(false)
    if (!history.length) return
    const title = key ? keyName(key, spelling) : 'ChordWatcher'
    let res: string | null = null
    if (kind === 'midi') res = await saveFile(`chordwatcher-${stamp()}.mid`, midiFile(history), 'audio/midi', 'mid')
    if (kind === 'labor')
      res = await saveFile(`chordwatcher-${stamp()}.json`, akkordLaborJson(history, key, `ChordWatcher ${new Date().toLocaleDateString('de-DE')}`), 'application/json', 'json')
    if (kind === 'png') {
      const items = history.slice(-40).map((e) => ({ symbol: entryName(e, spelling, key), numeral: entryNumeral(e, key) }))
      const png = await printSheet(items, title, patternText)
      res = await saveFile(`chordwatcher-${stamp()}.png`, png, 'image/png', 'png')
    }
    if (res) showToast(kind === 'labor' ? 'Gespeichert. Im Akkord-Labor über „Backup laden“ öffnen.' : 'Gespeichert')
  }

  return (
    <section className="history" aria-label="Verlauf">
      <div className="history-title">
        <h2 className="h-sec md">verlauf</h2>
        {patternText ? (
          <span className="sticker green">{patternText}</span>
        ) : (
          <span className="quiet">{history.length ? `${history.length} ${history.length === 1 ? 'akkord' : 'akkorde'}` : 'leer'}</span>
        )}
      </div>
      <div className="proofs" ref={scroller}>
        {history.length === 0 && (
          <span className="proof-empty">Hältst du einen Akkord {settings.holdMs} ms lang, landet er hier.</span>
        )}
        {history.map((e, i) => (
          <div className={`proof ${i === history.length - 1 ? 'last' : ''}`} key={e.id}>
            <b>{entryName(e, spelling, key)}</b>
            <span>{entryNumeral(e, key)}</span>
            <button type="button" className="x" aria-label="Eintrag entfernen" onClick={() => removeEntry(e.id)}>
              ×
            </button>
          </div>
        ))}
        {pattern.partial?.missing && key && (
          <div className="proof missing" aria-label="fehlt noch">
            <b>{chordForBase(pattern.partial.missing, key, spelling)}</b>
            <span>{pattern.partial.missing === 'V' ? 'V7' : pattern.partial.missing}, fehlt noch</span>
          </div>
        )}
      </div>
      <div className="history-actions">
        <button type="button" className="btn primary" onClick={copyChords} disabled={!history.length}>
          akkorde kopieren
        </button>
        <button type="button" className="btn" onClick={copyNumerals} disabled={!history.length || !key}>
          stufen kopieren
        </button>
        <span className="anchor">
          <button type="button" className="btn" onClick={() => setExportOpen((o) => !o)} disabled={!history.length} aria-expanded={exportOpen}>
            export
          </button>
          {exportOpen && (
            <Popover onClose={() => setExportOpen(false)} up>
              <h3>verlauf exportieren</h3>
              <button type="button" className="btn" onClick={() => doExport('midi')}>
                midi-datei
              </button>
              <button type="button" className="btn" onClick={() => doExport('labor')}>
                song fürs akkord-labor
              </button>
              <button type="button" className="btn" onClick={() => doExport('png')}>
                druckbogen als png
              </button>
            </Popover>
          )}
        </span>
        <button type="button" className="btn" onClick={clearHistory} disabled={!history.length}>
          leeren
        </button>
      </div>
    </section>
  )
}
