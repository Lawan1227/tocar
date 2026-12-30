import { midiToFrequency, midiToLabels } from './notes.ts'

export type HarmonicaAction = 'blow' | 'draw'
export type BendSteps = 0 | 1 | 2 | 3

export interface HarmonicaPosition {
  tab: string
  hole: number
  action: HarmonicaAction
  bendSteps: BendSteps
  midi: number
  frequencyHz: number
  arrow: '↑' | '↓'
  arrowWithBend: string
  noteIntl: string
  notePt: string
  displayNote: string
  actionLabelPt: string
  shortTechniquePt: string
  isBend: boolean
}

export interface HarmonicaContext {
  expectedTab?: string | null
  preferredHole?: number | null
  lastHole?: number | null
  position?: '1st' | '2nd'
}

export interface HarmonicaResolution {
  primary: HarmonicaPosition
  alternatives: HarmonicaPosition[]
  isEquivalent: boolean
  isExactMidi: boolean
  midiDistance: number
}

export interface HarmonicaHoleLayout {
  hole: number
  blow: HarmonicaPosition
  draw: HarmonicaPosition
  blowBends: HarmonicaPosition[]
  drawBends: HarmonicaPosition[]
  allPositions: HarmonicaPosition[]
}

interface RawPositionDef {
  hole: number
  action: HarmonicaAction
  bendSteps: BendSteps
  midi: number
}

const RAW_RICHTER_C_POSITIONS: readonly RawPositionDef[] = [
  // Furo 1
  { hole: 1, action: 'blow', bendSteps: 0, midi: 60 },
  { hole: 1, action: 'draw', bendSteps: 1, midi: 61 },
  { hole: 1, action: 'draw', bendSteps: 0, midi: 62 },
  // Furo 2
  { hole: 2, action: 'blow', bendSteps: 0, midi: 64 },
  { hole: 2, action: 'draw', bendSteps: 2, midi: 65 },
  { hole: 2, action: 'draw', bendSteps: 1, midi: 66 },
  { hole: 2, action: 'draw', bendSteps: 0, midi: 67 },
  // Furo 3
  { hole: 3, action: 'blow', bendSteps: 0, midi: 67 },
  { hole: 3, action: 'draw', bendSteps: 3, midi: 68 },
  { hole: 3, action: 'draw', bendSteps: 2, midi: 69 },
  { hole: 3, action: 'draw', bendSteps: 1, midi: 70 },
  { hole: 3, action: 'draw', bendSteps: 0, midi: 71 },
  // Furo 4
  { hole: 4, action: 'blow', bendSteps: 0, midi: 72 },
  { hole: 4, action: 'draw', bendSteps: 1, midi: 73 },
  { hole: 4, action: 'draw', bendSteps: 0, midi: 74 },
  // Furo 5
  { hole: 5, action: 'blow', bendSteps: 0, midi: 76 },
  { hole: 5, action: 'draw', bendSteps: 0, midi: 77 },
  // Furo 6
  { hole: 6, action: 'blow', bendSteps: 0, midi: 79 },
  { hole: 6, action: 'draw', bendSteps: 1, midi: 80 },
  { hole: 6, action: 'draw', bendSteps: 0, midi: 81 },
  // Furo 7
  { hole: 7, action: 'draw', bendSteps: 0, midi: 83 },
  { hole: 7, action: 'blow', bendSteps: 0, midi: 84 },
  // Furo 8
  { hole: 8, action: 'draw', bendSteps: 0, midi: 86 },
  { hole: 8, action: 'blow', bendSteps: 1, midi: 87 },
  { hole: 8, action: 'blow', bendSteps: 0, midi: 88 },
  // Furo 9
  { hole: 9, action: 'draw', bendSteps: 0, midi: 89 },
  { hole: 9, action: 'blow', bendSteps: 1, midi: 90 },
  { hole: 9, action: 'blow', bendSteps: 0, midi: 91 },
  // Furo 10
  { hole: 10, action: 'draw', bendSteps: 0, midi: 93 },
  { hole: 10, action: 'blow', bendSteps: 2, midi: 94 },
  { hole: 10, action: 'blow', bendSteps: 1, midi: 95 },
  { hole: 10, action: 'blow', bendSteps: 0, midi: 96 },
]

function bendIntervalLabel(steps: BendSteps): string {
  if (steps === 1) return '-½ tom'
  if (steps === 2) return '-1 tom'
  if (steps === 3) return '-1½ tom'
  return ''
}

function buildPosition(raw: RawPositionDef): HarmonicaPosition {
  const sign = raw.action === 'blow' ? '+' : '-'
  const ticks = "'".repeat(raw.bendSteps)
  const tab = `${sign}${raw.hole}${ticks}`
  const arrow: '↑' | '↓' = raw.action === 'blow' ? '↑' : '↓'
  const arrowWithBend = `${arrow}${ticks}`
  const labels = midiToLabels(raw.midi, true)
  const isBend = raw.bendSteps > 0

  let actionLabelPt: string
  let shortTechniquePt: string
  if (!isBend) {
    actionLabelPt = raw.action === 'blow' ? 'Soprar' : 'Puxar'
    shortTechniquePt = actionLabelPt
  } else if (raw.action === 'draw') {
    actionLabelPt = `Bend aspirado (${bendIntervalLabel(raw.bendSteps)})`
    shortTechniquePt = `Bend ↓ (${bendIntervalLabel(raw.bendSteps)})`
  } else {
    actionLabelPt = `Bend soprado (${bendIntervalLabel(raw.bendSteps)})`
    shortTechniquePt = `Bend ↑ (${bendIntervalLabel(raw.bendSteps)})`
  }

  return {
    tab,
    hole: raw.hole,
    action: raw.action,
    bendSteps: raw.bendSteps,
    midi: raw.midi,
    frequencyHz: Number(midiToFrequency(raw.midi).toFixed(2)),
    arrow,
    arrowWithBend,
    noteIntl: labels.labelIntl,
    notePt: labels.namePt,
    displayNote: labels.displayLabel,
    actionLabelPt,
    shortTechniquePt,
    isBend,
  }
}

export const HARMONICA_C_POSITIONS: readonly HarmonicaPosition[] =
  RAW_RICHTER_C_POSITIONS.map(buildPosition)

export const HARMONICA_BY_TAB: ReadonlyMap<string, HarmonicaPosition> = new Map(
  HARMONICA_C_POSITIONS.map((pos) => [pos.tab, pos]),
)

export const HARMONICA_BEND_POSITIONS: readonly HarmonicaPosition[] =
  HARMONICA_C_POSITIONS.filter((pos) => pos.isBend)

export function getHarmonicaPositionByTab(tab: string): HarmonicaPosition | undefined {
  return HARMONICA_BY_TAB.get(tab.trim())
}

export function resolveHarmonicaNote(
  midiFloat: number,
  context: HarmonicaContext = {},
): HarmonicaResolution | null {
  const nearestMidi = Math.round(midiFloat)
  const exactMatches = HARMONICA_C_POSITIONS.filter((p) => p.midi === nearestMidi)

  let candidates: HarmonicaPosition[] = exactMatches
  let isExactMidi = exactMatches.length > 0

  if (candidates.length === 0) {
    // Escolhe a posição mais próxima (útil quando o aluno erra ou para em um bend intermediário)
    let bestDist = Infinity
    for (const pos of HARMONICA_C_POSITIONS) {
      const dist = Math.abs(pos.midi - midiFloat)
      if (dist < bestDist - 0.001) {
        bestDist = dist
        candidates = [pos]
      } else if (Math.abs(dist - bestDist) <= 0.001) {
        candidates.push(pos)
      }
    }
    isExactMidi = false
  }

  if (candidates.length === 0) return null

  const sorted = [...candidates]
  const targetHole = context.preferredHole ?? context.lastHole ?? null

  sorted.sort((a, b) => {
    if (context.expectedTab) {
      const aMatch = a.tab === context.expectedTab ? 1 : 0
      const bMatch = b.tab === context.expectedTab ? 1 : 0
      if (aMatch !== bMatch) return bMatch - aMatch
    }
    if (targetHole !== null) {
      const aDist = Math.abs(a.hole - targetHole)
      const bDist = Math.abs(b.hole - targetHole)
      if (aDist !== bDist) return aDist - bDist
    }
    if (context.position === '1st') {
      // Na 1ª posição (Dó maior), +3 (G4) é comum na escala natural
      if (a.tab === '+3' && b.tab === '-2') return -1
      if (b.tab === '+3' && a.tab === '-2') return 1
    }
    // Padrão: prefere -2 (G4 aspirado, tônica da 2ª posição) sobre +3, e notas naturais antes de bends
    if (a.bendSteps !== b.bendSteps) return a.bendSteps - b.bendSteps
    return a.hole - b.hole
  })

  const [primary, ...alternatives] = sorted

  return {
    primary,
    alternatives,
    isEquivalent: alternatives.length > 0,
    isExactMidi,
    midiDistance: Math.abs(primary.midi - midiFloat),
  }
}

export function getHarmonicaHoleLayout(): HarmonicaHoleLayout[] {
  const layout: HarmonicaHoleLayout[] = []
  for (let hole = 1; hole <= 10; hole++) {
    const holePositions = HARMONICA_C_POSITIONS.filter((p) => p.hole === hole)
    const blow = holePositions.find((p) => p.action === 'blow' && p.bendSteps === 0)
    const draw = holePositions.find((p) => p.action === 'draw' && p.bendSteps === 0)
    if (!blow || !draw) continue
    layout.push({
      hole,
      blow,
      draw,
      blowBends: holePositions
        .filter((p) => p.action === 'blow' && p.bendSteps > 0)
        .sort((a, b) => a.bendSteps - b.bendSteps),
      drawBends: holePositions
        .filter((p) => p.action === 'draw' && p.bendSteps > 0)
        .sort((a, b) => a.bendSteps - b.bendSteps),
      allPositions: holePositions,
    })
  }
  return layout
}
