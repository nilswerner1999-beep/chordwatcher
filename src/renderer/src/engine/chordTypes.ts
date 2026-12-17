/**
 * Akkordschablonen. Intervalle in Halbtönen über dem Grundton.
 * `required` muss gegriffen sein, `tones` darf vorkommen, alles andere macht die Schablone ungültig.
 */

export type Role = 'root' | 'third' | 'fifth' | 'seventh' | 'tension'
export type Family =
  | 'major'
  | 'minor'
  | 'dominant'
  | 'diminished'
  | 'halfdim'
  | 'augmented'
  | 'sus'
  | 'power'

export interface ChordType {
  id: string
  /** Endung im Akkordsymbol, z. B. 'maj7', 'm7b5', '°7' */
  suffix: string
  tones: number[]
  required: number[]
  family: Family
  /** Komplexität: kleiner = wird bei Gleichstand bevorzugt */
  cost: number
  /** Hat der Akkord eine Septime (oder Sexte an ihrer Stelle)? */
  seventh: boolean
  labels?: Partial<Record<number, string>>
  roles?: Partial<Record<number, Role>>
  /** Deutscher Name für Tooltips */
  name: string
}

const DEFAULT_LABELS: Record<number, string> = {
  0: '1',
  1: 'b9',
  2: '9',
  3: 'b3',
  4: '3',
  5: '11',
  6: '#11',
  7: '5',
  8: '#5',
  9: '6',
  10: 'b7',
  11: '7'
}

const DEFAULT_ROLES: Record<number, Role> = {
  0: 'root',
  1: 'tension',
  2: 'tension',
  3: 'third',
  4: 'third',
  5: 'tension',
  6: 'tension',
  7: 'fifth',
  8: 'tension',
  9: 'tension',
  10: 'seventh',
  11: 'seventh'
}

const t = (
  id: string,
  suffix: string,
  tones: number[],
  required: number[],
  family: Family,
  cost: number,
  name: string,
  extra: Partial<Pick<ChordType, 'labels' | 'roles' | 'seventh'>> = {}
): ChordType => ({
  id,
  suffix,
  tones,
  required,
  family,
  cost,
  name,
  seventh: extra.seventh ?? tones.some((i) => i === 10 || i === 11),
  labels: extra.labels,
  roles: extra.roles
})

const SIXTH = { labels: { 9: '6' }, roles: { 9: 'seventh' as Role }, seventh: true }
const DIM5 = { labels: { 6: 'b5' }, roles: { 6: 'fifth' as Role } }
const AUG5 = { labels: { 8: '#5' }, roles: { 8: 'fifth' as Role } }

export const CHORD_TYPES: ChordType[] = [
  // Dreiklänge
  t('maj', '', [0, 4, 7], [0, 4, 7], 'major', 0, 'Dur'),
  t('min', 'm', [0, 3, 7], [0, 3, 7], 'minor', 0.05, 'Moll'),
  t('dim', '°', [0, 3, 6], [0, 3, 6], 'diminished', 0.5, 'vermindert', DIM5),
  t('aug', '+', [0, 4, 8], [0, 4, 8], 'augmented', 0.6, 'übermäßig', AUG5),
  t('sus2', 'sus2', [0, 2, 7], [0, 2, 7], 'sus', 0.45, 'sus2', { labels: { 2: '2' }, roles: { 2: 'third' } }),
  t('sus4', 'sus4', [0, 5, 7], [0, 5, 7], 'sus', 0.4, 'sus4', { labels: { 5: '4' }, roles: { 5: 'third' } }),

  // Sexten
  t('6', '6', [0, 4, 7, 9], [0, 4, 9], 'major', 1.15, 'Sextakkord', SIXTH),
  t('m6', 'm6', [0, 3, 7, 9], [0, 3, 9], 'minor', 1.2, 'Moll-Sextakkord', SIXTH),
  t('69', '6/9', [0, 4, 7, 9, 2], [0, 4, 9, 2], 'major', 1.5, 'Sext-None', SIXTH),
  t('m69', 'm6/9', [0, 3, 7, 9, 2], [0, 3, 9, 2], 'minor', 1.6, 'Moll-Sext-None', SIXTH),

  // Septakkorde
  t('7', '7', [0, 4, 7, 10], [0, 4, 10], 'dominant', 1.0, 'Dominantseptakkord'),
  t('maj7', 'maj7', [0, 4, 7, 11], [0, 4, 11], 'major', 1.0, 'großer Septakkord'),
  t('m7', 'm7', [0, 3, 7, 10], [0, 3, 10], 'minor', 1.0, 'Moll-Septakkord'),
  t('m7b5', 'm7b5', [0, 3, 6, 10], [0, 3, 6, 10], 'halfdim', 1.1, 'halbvermindert', DIM5),
  t('dim7', '°7', [0, 3, 6, 9], [0, 3, 6, 9], 'diminished', 1.1, 'vermindert mit Septime', {
    labels: { 6: 'b5', 9: 'bb7' },
    roles: { 6: 'fifth', 9: 'seventh' },
    seventh: true
  }),
  t('mmaj7', 'm(maj7)', [0, 3, 7, 11], [0, 3, 11], 'minor', 1.4, 'Moll mit großer Septime'),
  t('7sus4', '7sus4', [0, 5, 7, 10], [0, 5, 10], 'sus', 1.3, 'Dominant-sus4', { labels: { 5: '4' }, roles: { 5: 'third' } }),
  t('7b5', '7b5', [0, 4, 6, 10], [0, 4, 6, 10], 'dominant', 1.7, 'Dominant mit b5', DIM5),
  t('7#5', '7#5', [0, 4, 8, 10], [0, 4, 8, 10], 'dominant', 1.6, 'übermäßig mit Septime', AUG5),
  t('maj7#5', 'maj7#5', [0, 4, 8, 11], [0, 4, 8, 11], 'augmented', 1.7, 'übermäßig mit großer Septime', AUG5),

  // Add-Akkorde
  t('add9', 'add9', [0, 4, 7, 2], [0, 4, 2], 'major', 1.2, 'Dur mit None'),
  t('madd9', 'm(add9)', [0, 3, 7, 2], [0, 3, 2], 'minor', 1.25, 'Moll mit None'),
  t('add11', 'add11', [0, 4, 7, 5], [0, 4, 7, 5], 'major', 1.7, 'Dur mit Undezime'),
  // Undezime über großer Terz: selten gewollt, aber so heißt der Griff (für die Reibungs-Warnung)
  t('maj7add11', 'maj7(add11)', [0, 4, 7, 11, 5, 2], [0, 4, 11, 5], 'major', 2.3, 'großer Septakkord mit Undezime'),
  t('7add11', '7(add11)', [0, 4, 7, 10, 5], [0, 4, 10, 5], 'dominant', 2.3, 'Dominantseptakkord mit Undezime'),

  // Nonen
  t('9', '9', [0, 4, 7, 10, 2], [0, 4, 10, 2], 'dominant', 1.5, 'Dominant-None'),
  t('maj9', 'maj9', [0, 4, 7, 11, 2], [0, 4, 11, 2], 'major', 1.6, 'große None'),
  t('m9', 'm9', [0, 3, 7, 10, 2], [0, 3, 10, 2], 'minor', 1.55, 'Moll-None'),
  t('7b9', '7b9', [0, 4, 7, 10, 1], [0, 4, 10, 1], 'dominant', 1.8, 'Dominant mit b9'),
  t('7#9', '7#9', [0, 4, 7, 10, 3], [0, 4, 10, 3], 'dominant', 1.8, 'Dominant mit #9', {
    labels: { 3: '#9' },
    roles: { 3: 'tension' }
  }),
  t('9sus4', '9sus4', [0, 5, 7, 10, 2], [0, 5, 10, 2], 'sus', 1.8, 'Dominant-sus4 mit None', {
    labels: { 5: '4' },
    roles: { 5: 'third' }
  }),

  // Undezimen und Tredezimen
  t('7#11', '7#11', [0, 4, 7, 10, 6, 2], [0, 4, 10, 6], 'dominant', 1.9, 'lydisch-dominant'),
  t('maj7#11', 'maj7#11', [0, 4, 7, 11, 6, 2], [0, 4, 11, 6], 'major', 1.9, 'lydisch'),
  t('7b13', '7b13', [0, 4, 7, 10, 8, 2], [0, 4, 10, 8], 'dominant', 1.9, 'Dominant mit b13', {
    labels: { 8: 'b13' },
    roles: { 8: 'tension' }
  }),
  t('11', '11', [0, 4, 7, 10, 2, 5], [0, 10, 5, 2], 'dominant', 2.1, 'Dominant-Undezime'),
  t('m11', 'm11', [0, 3, 7, 10, 2, 5], [0, 3, 10, 5], 'minor', 2.0, 'Moll-Undezime'),
  t('13', '13', [0, 4, 7, 10, 2, 9], [0, 4, 10, 9], 'dominant', 2.2, 'Dominant-Tredezime', {
    labels: { 9: '13' },
    roles: { 9: 'tension' }
  }),
  t('maj13#11', 'maj13#11', [0, 4, 7, 11, 2, 6, 9], [0, 4, 11, 6, 9], 'major', 2.4, 'lydisch mit Tredezime', {
    labels: { 9: '13' },
    roles: { 9: 'tension' }
  }),
  t('13#11', '13#11', [0, 4, 7, 10, 2, 6, 9], [0, 4, 10, 6, 9], 'dominant', 2.4, 'lydisch-dominant mit Tredezime', {
    labels: { 9: '13' },
    roles: { 9: 'tension' }
  }),
  t('maj13', 'maj13', [0, 4, 7, 11, 2, 9], [0, 4, 11, 9], 'major', 2.3, 'große Tredezime', {
    labels: { 9: '13' },
    roles: { 9: 'tension' }
  }),
  t('m13', 'm13', [0, 3, 7, 10, 2, 5, 9], [0, 3, 10, 9], 'minor', 2.3, 'Moll-Tredezime', {
    labels: { 9: '13' },
    roles: { 9: 'tension' }
  })
]

export const TYPE_BY_ID: Record<string, ChordType> = Object.fromEntries(CHORD_TYPES.map((c) => [c.id, c]))

export function intervalLabel(type: ChordType, iv: number): string {
  return type.labels?.[iv] ?? DEFAULT_LABELS[iv]
}

export function intervalRole(type: ChordType, iv: number): Role {
  return type.roles?.[iv] ?? DEFAULT_ROLES[iv]
}

/** Grad-Nummer eines Intervall-Labels: 'b3' → 3, '#11' → 11, 'bb7' → 7 */
export function labelDegree(label: string): number {
  return parseInt(label.replace(/[b#]/g, ''), 10)
}

export const isMinorish = (f: Family): boolean => f === 'minor' || f === 'diminished' || f === 'halfdim'
