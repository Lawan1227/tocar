import type { InstrumentMode } from '../db/tocarDb.ts'

export const PASSING_SCORE_PCT = 80

export type LessonDifficulty = 'iniciante' | 'basico' | 'intermediario' | 'avancado'

export type StrumStroke = 'down' | 'up' | 'rest'

export type LessonStep =
  | {
      type: 'harmonica_note'
      tab: string
      labelPt: string
      isBend?: boolean
      holdMs?: number
      hintPt?: string
    }
  | {
      type: 'guitar_note'
      stringNumber: 6 | 5 | 4 | 3 | 2 | 1
      fret: number
      labelPt: string
      hintPt?: string
    }
  | {
      type: 'guitar_chord'
      chordId: string
      labelPt: string
      hintPt?: string
    }
  | {
      type: 'guitar_strum'
      chordId: string
      pattern: readonly StrumStroke[]
      bpm: number
      stylePt: string
      labelPt: string
      hintPt?: string
    }
  | {
      type: 'harmonica_improv'
      scaleTabs: readonly string[]
      bpm: number
      targetHits: number
      labelPt: string
      hintPt?: string
    }

export interface LessonDef {
  id: string
  order: number
  instrument: InstrumentMode
  title: string
  subtitle: string
  difficulty: LessonDifficulty
  explanation: readonly string[]
  steps: readonly LessonStep[]
}
