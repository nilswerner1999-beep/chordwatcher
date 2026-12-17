import { chordName, keyName, midiName } from '@/engine'
import type { Theme } from '@/state/settings'
import { effectiveKey, useStore } from '@/state/store'

export interface MiniSnapshot {
  theme: Theme
  kind: string
  rootName: string
  suffix: string
  bassName: string | null
  symbol: string
  numeral: string
  label: string
  caption: string
  notes: string
  next: string[]
  keyText: string
  active: boolean
}

export function miniSnapshot(): MiniSnapshot {
  const st = useStore.getState()
  const key = effectiveKey(st)
  const { view, active, notes } = st.stage
  const sp = st.settings.spelling
  const next = (st.groups[0]?.items ?? []).slice(0, 2).map((i) => chordName(i.root, i.typeId, sp, key))
  return {
    theme: st.settings.theme,
    kind: view.kind,
    rootName: view.rootName,
    suffix: view.kind === 'dyad' && view.suffix !== '5' ? view.symbol.slice(view.rootName.length) : view.suffix,
    bassName: view.bassName,
    symbol: view.symbol,
    numeral: view.numeral?.numeral ?? '',
    label: view.numeral?.label ?? view.caption,
    caption: view.caption,
    notes: notes.map((n) => midiName(n, sp === 'flat' ? 'flat' : 'sharp').replace(/-?\d+$/, '')).join(' '),
    next,
    keyText: key ? keyName(key, sp) : '',
    active
  }
}
