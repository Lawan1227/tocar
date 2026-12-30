import type { InstrumentMode, MistakeStat } from '../db/tocarDb.ts'
import { getGuitarChordById } from '../music/chords.ts'
import { getGuitarFretNote } from '../music/guitar.ts'
import { getHarmonicaPositionByTab } from '../music/harmonica.ts'

export interface ReviewItem {
  key: string
  instrument: InstrumentMode
  label: string
  errorCount: number
  lastErrorAt: string
  priorityScore: number
  harmonicaTab?: string
  chordId?: string
  guitarNote?: {
    stringNumber: 6 | 5 | 4 | 3 | 2 | 1
    fret: number
    frequencyHz: number
  }
  targetHz?: number
  isBend?: boolean
}

function parseMistakeKey(stat: MistakeStat): Omit<ReviewItem, 'priorityScore'> {
  if (stat.key.startsWith('harmonica:')) {
    const tab = stat.key.replace('harmonica:', '')
    const pos = getHarmonicaPositionByTab(tab)
    if (pos) {
      return {
        key: stat.key,
        instrument: 'harmonica',
        label: stat.hint ?? `${pos.tab} (${pos.displayNote})`,
        errorCount: stat.errorCount,
        lastErrorAt: stat.lastErrorAt,
        harmonicaTab: pos.tab,
        targetHz: pos.frequencyHz,
        isBend: pos.isBend,
      }
    }
  }

  if (stat.key.startsWith('guitar:chord:')) {
    const chordId = stat.key.replace('guitar:chord:', '')
    const chord = getGuitarChordById(chordId)
    if (chord) {
      return {
        key: stat.key,
        instrument: 'guitar',
        label: stat.hint ?? `Acorde ${chord.name} (${chord.fullNamePt})`,
        errorCount: stat.errorCount,
        lastErrorAt: stat.lastErrorAt,
        chordId: chord.id,
      }
    }
  }

  const guitarNoteMatch = /^guitar:s([1-6])f(\d+)$/.exec(stat.key)
  if (guitarNoteMatch) {
    const stringNumber = Number(guitarNoteMatch[1]) as 6 | 5 | 4 | 3 | 2 | 1
    const fret = Number(guitarNoteMatch[2])
    const note = getGuitarFretNote(stringNumber, fret)
    return {
      key: stat.key,
      instrument: 'guitar',
      label: stat.hint ?? `${stringNumber}ª corda casa ${fret} (${note.displayLabel})`,
      errorCount: stat.errorCount,
      lastErrorAt: stat.lastErrorAt,
      guitarNote: {
        stringNumber,
        fret,
        frequencyHz: note.frequencyHz,
      },
      targetHz: note.frequencyHz,
    }
  }

  return {
    key: stat.key,
    instrument: stat.instrument,
    label: stat.hint ?? stat.key,
    errorCount: stat.errorCount,
    lastErrorAt: stat.lastErrorAt,
  }
}

/**
 * Ordenação determinística da fila de revisão:
 * maior contagem de erros + bônus de recência (sem aleatoriedade nem IA).
 */
export function buildReviewQueue(
  mistakes: readonly MistakeStat[],
  nowMs = Date.now(),
): ReviewItem[] {
  return mistakes
    .filter((m) => m.errorCount > 0)
    .map((stat) => {
      const lastMs = Date.parse(stat.lastErrorAt)
      const ageDays = Number.isFinite(lastMs)
        ? Math.max(0, (nowMs - lastMs) / (1000 * 60 * 60 * 24))
        : 30
      const recencyBonus = ageDays <= 2 ? 1.5 : ageDays <= 7 ? 0.75 : 0
      const priorityScore = Number((stat.errorCount * 2 + recencyBonus).toFixed(2))
      return {
        ...parseMistakeKey(stat),
        priorityScore,
      }
    })
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore
      if (b.errorCount !== a.errorCount) return b.errorCount - a.errorCount
      return a.key.localeCompare(b.key)
    })
}
