import { intervalLabel, labelDegree, TYPE_BY_ID } from './chordTypes'
import { canonicalTones } from './detect'
import { type Extension } from './extend'
import { type Key, keyScale, parallelKey } from './key'
import { analyzeNumeral, type HarmonicFunction } from './numerals'
import { interval, pc, type PC } from './pitch'
import { type ChordRef, type Suggestion, suggestionChords } from './suggest'

/** Namen in der Schreibweise der Oberfläche */
export interface ExplainNames {
  chord: (root: PC, typeId: string) => string
  note: (p: PC) => string
  key: (k: Key) => string
}

const FUNC_MOVE: Record<string, string> = {
  'tonic>subdominant': 'Von der Tonika zur Subdominante: Du gehst von zuhause weg.',
  'tonic>dominant': 'Von der Tonika direkt zur Dominante: Spannung ohne Umweg.',
  'tonic>tonic': 'Bleibt in der Tonika-Familie: gleiche Ruhe, neue Farbe.',
  'subdominant>dominant': 'Subdominante zur Dominante: Die Spannung steigt, danach will es heim.',
  'subdominant>tonic': 'Subdominante zurück zur Tonika: plagaler Schluss, das „Amen“ aus der Kirche.',
  'subdominant>subdominant': 'Bleibt in der Subdominante: Der Weg zur Dominante wird länger.',
  'dominant>tonic': 'Dominante zur Tonika: Die Spannung löst sich auf.',
  'dominant>subdominant': 'Dominante zurück zur Subdominante: Die Auflösung wird hinausgezögert, typisch für Rock.',
  'dominant>dominant': 'Von Dominante zu Dominante: Die Spannung bleibt stehen.'
}

const common = (a: ChordRef, b: ChordRef): number => {
  const x = new Set(canonicalTones(a.root, TYPE_BY_ID[a.typeId]))
  return canonicalTones(b.root, TYPE_BY_ID[b.typeId]).filter((p) => x.has(p)).length
}

const minorLike = (typeId: string): boolean => {
  const f = TYPE_BY_ID[typeId]?.family
  return f === 'minor' || f === 'halfdim' || f === 'diminished'
}

/** Was der Grundton-Schritt bewirkt */
function rootMotion(from: ChordRef, to: ChordRef): string {
  const iv = interval(from.root, to.root)
  const c = common(from, to)
  const shared = c === 0 ? 'kein gemeinsamer Ton' : c === 1 ? 'ein gemeinsamer Ton' : `${c} gemeinsame Töne`
  switch (iv) {
    case 5:
      return 'Quintfall im Bass: die stärkste Verbindung in der Harmonik.'
    case 7:
      return 'Der Bass steigt eine Quinte: öffnet, klingt nach Aufbruch.'
    case 3:
    case 4:
    case 8:
    case 9:
      return `Terzverwandt, ${shared}: darum klingt der Wechsel weich.`
    case 2:
    case 10:
      return `Der Bass geht einen Ganzton, ${shared}: frischer Farbwechsel.`
    case 1:
    case 11:
      return 'Der Bass rutscht einen Halbton: chromatisch, zieht stark.'
    case 6:
      return 'Tritonusabstand: maximal weit weg, klingt überraschend.'
    default:
      return 'Gleicher Grundton, andere Farbe.'
  }
}

/** Leitton und Septime einer Dominante lösen sich ins Ziel auf */
function resolution(domRoot: PC, target: ChordRef, n: ExplainNames): string {
  const leading = pc(domRoot + 4)
  const seventh = pc(domRoot + 10)
  const third = pc(target.root + (minorLike(target.typeId) ? 3 : 4))
  return `${n.note(leading)} ist der Leitton und steigt nach ${n.note(target.root)}, ${n.note(seventh)} fällt nach ${n.note(third)}.`
}

/** Ziel einer Dominante in der Tonart: Dur oder Moll je nach Stufe */
function diatonicTarget(root: PC, key: Key | null, fallback?: ChordRef): ChordRef {
  if (fallback && fallback.root === root) return fallback
  if (!key) return { root, typeId: 'maj' }
  const rel = interval(key.tonic, root)
  const minorDegrees = key.mode === 'major' ? [2, 4, 9] : [0, 5]
  return { root, typeId: minorDegrees.includes(rel) ? 'min' : 'maj' }
}

/**
 * Warum passt der Vorschlag? Ein bis zwei kurze Sätze aus Funktion, Stimmführung und Herkunft.
 */
export function explainSuggestion(s: Suggestion, current: ChordRef, key: Key, n: ExplainNames): string[] {
  const chords = suggestionChords(s)
  const first = chords[0]
  const name = n.chord(first.root, first.typeId)
  const curType = TYPE_BY_ID[current.typeId]
  switch (s.group) {
    case 'next': {
      const a = analyzeNumeral(current.root, current.typeId, key)
      const b = analyzeNumeral(first.root, first.typeId, key)
      const lines: string[] = []
      const deceptive = a.func === 'dominant' && a.degree === 7 && b.degree === (key.mode === 'major' ? 9 : 8)
      if (deceptive) lines.push(`Trugschluss: Die Dominante löst nicht nach Hause auf, sondern auf ${name}.`)
      else if (a.category !== 'diatonic' && b.category === 'diatonic')
        lines.push(`Zurück in die Tonart: ${name} gehört wieder zu ${n.key(key)}.`)
      else {
        const move = FUNC_MOVE[`${a.func}>${b.func as HarmonicFunction}`]
        if (move) lines.push(move)
      }
      if (curType.family === 'dominant' && interval(current.root, first.root) === 5) lines.push(resolution(current.root, first, n))
      else lines.push(rootMotion(current, first))
      return lines.slice(0, 2)
    }
    case 'secondary': {
      const target = diatonicTarget(pc(first.root + 5), key, current)
      const leading = pc(first.root + 4)
      const outside = !keyScale(key).includes(interval(key.tonic, leading))
      return [
        `${name} ist die Dominante von ${n.chord(target.root, target.typeId)}.`,
        outside
          ? `${n.note(leading)} kommt in ${n.key(key)} nicht vor und zieht als Leitton nach ${n.note(target.root)}: darum so zielstrebig.`
          : resolution(first.root, target, n)
      ]
    }
    case 'tritone': {
      const dom = pc(first.root + 6)
      const target = pc(first.root - 1)
      return [
        `${name} hat dieselben Spannungstöne wie ${n.chord(dom, '7')}: ${n.note(pc(first.root + 4))} und ${n.note(pc(first.root + 10))}, nur der Grundton liegt einen Tritonus weiter.`,
        `Danach rutscht der Bass einen Halbton nach ${n.note(target)}.`
      ]
    }
    case 'iiV': {
      const v = chords[1] ?? { root: pc(first.root + 5), typeId: '7' }
      return [
        `Zwei Quintfälle hintereinander: ${name} → ${n.chord(v.root, v.typeId)} → ${n.chord(current.root, current.typeId)}. Die Standard-Kadenz in Jazz und Soul.`,
        resolution(v.root, current, n)
      ]
    }
    case 'borrowed': {
      const par = parallelKey(key)
      const tones = canonicalTones(first.root, TYPE_BY_ID[first.typeId]).filter((p) => !keyScale(key).includes(interval(key.tonic, p)))
      const lines = [
        tones.length
          ? `Geliehen aus ${n.key(par)}: ${tones.map(n.note).join(' und ')} ${tones.length > 1 ? 'kommen' : 'kommt'} in ${n.key(key)} nicht vor.`
          : `Geliehen aus ${n.key(par)}.`
      ]
      const has = (iv: number) => tones.includes(pc(key.tonic + iv))
      if (key.mode === 'major') {
        if (has(8)) lines.push(`${n.note(pc(key.tonic + 8))} will einen Halbton abwärts nach ${n.note(pc(key.tonic + 7))}: deshalb bittersüß.`)
        else if (has(10)) lines.push(`${n.note(pc(key.tonic + 10))} statt Leitton ${n.note(pc(key.tonic + 11))}: weniger Zug nach Hause, klingt rockig.`)
        else if (has(3)) lines.push(`${n.note(pc(key.tonic + 3))} macht aus Dur Moll: dunkler, ernster.`)
      } else {
        if (has(9)) lines.push(`${n.note(pc(key.tonic + 9))} ist die dorische Sexte: heller als normales Moll.`)
        else if (has(4)) lines.push(`${n.note(pc(key.tonic + 4))} macht den Schluss hell: die Picardie-Terz.`)
        else if (has(1)) lines.push(`${n.note(pc(key.tonic + 1))} liegt einen Halbton über dem Grundton: dramatisch, zieht zur Dominante.`)
      }
      return lines
    }
    case 'passing': {
      const target = pc(first.root + 1)
      const targetRef = diatonicTarget(target, key, current)
      const dom = pc(target + 7)
      const lines = [`${name} wirkt wie ${n.chord(dom, '7b9')} ohne Grundton: darum zieht es nach ${n.chord(targetRef.root, targetRef.typeId)}.`]
      if (pc(current.root + 1) === first.root) lines.push(`Der Bass steigt chromatisch: ${n.note(current.root)} → ${n.note(first.root)} → ${n.note(target)}.`)
      else lines.push(`Jeder Ton liegt einen Halbton neben dem Ziel: der Bass steigt chromatisch in ${n.chord(current.root, current.typeId)}.`)
      return lines
    }
  }
  return []
}

const EXT_WHY: Record<string, string> = {
  '9': 'Die 9 liegt einen Ganzton über dem Grundton: mehr Farbe ohne harte Reibung.',
  '11:minor': 'Auf Moll reibt die 11 nicht mit der Terz: offen und modern.',
  '11': 'Die 11 liegt einen Halbton über der großen Terz und reibt: lieber #11 oder sus4.',
  '13:dominant': 'Die 13 macht die Dominante voller, ohne die Spannung zu ändern.',
  '13': 'Die 13 breitet den Akkord nach oben aus.',
  '6': 'Die Sexte ersetzt die Septime: ruhiger als maj7, klingt nach Swing und Bossa.',
  '7': 'Die große Septime liegt einen Halbton unter dem Grundton: verträumt, ohne zu drängen.',
  'b7:minor': 'Die kleine Septime rundet Moll ab: weicher als der reine Dreiklang.',
  b9: 'Die b9 liegt einen Halbton über dem Grundton: dunkle Spannung, löst gut nach Moll auf.',
  '#9': 'Die #9 reibt mit der großen Terz: der Hendrix-Akkord, bluesig.',
  '#11': 'Die #11 umgeht die Reibung der normalen 11 mit der Terz: lydisch, schwebend.',
  b13: 'Die b13 zieht abwärts zur Quinte des Zielakkords: melancholische Spannung.'
}

/** Warum klingt die Erweiterung so? */
export function explainExtension(e: Extension, chord: ChordRef, key: Key | null, n: ExplainNames): string[] {
  const name = n.chord(e.root, e.typeId)
  const fam = TYPE_BY_ID[chord.typeId]?.family
  const famKey = fam === 'minor' || fam === 'halfdim' ? 'minor' : fam === 'dominant' ? 'dominant' : 'major'
  const first = !key
    ? `${n.note(e.add)} ist die ${e.label} auf ${n.note(e.root)}.`
    : e.diatonic
      ? `${n.note(e.add)} ist die ${e.label} auf ${n.note(e.root)} und liegt in ${n.key(key)}.`
      : `${n.note(e.add)} liegt nicht in ${n.key(key)}; als ${e.label} auf ${name} klingt es trotzdem typisch.`
  let second = EXT_WHY[`${e.label}:${famKey}`] ?? EXT_WHY[e.label] ?? ''
  if (e.label === 'b7' && famKey === 'major') second = `Mit der kleinen Septime wird daraus eine Dominante, die nach ${n.note(pc(e.root + 5))} will.`
  return second ? [first, second] : [first]
}

/** Aufbau eines nachgeschlagenen Akkords und seine Rolle in der Tonart */
export function explainChord(root: PC, typeId: string, key: Key | null, n: ExplainNames): string[] {
  const t = TYPE_BY_ID[typeId]
  const labels = t.tones
    .filter((iv) => t.required.includes(iv) || iv === 7)
    .map((iv) => intervalLabel(t, iv))
    .sort((a, b) => labelDegree(a) - labelDegree(b))
  const lines = [`${n.chord(root, typeId)}: ${t.name}, Töne ${labels.join(' · ')}.`]
  if (key) {
    const info = analyzeNumeral(root, t, key)
    lines.push(`In ${n.key(key)}: ${info.numeral}, ${info.label}.`)
  }
  return lines
}
