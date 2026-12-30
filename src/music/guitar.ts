import { midiToFrequency, midiToLabels } from './notes.ts'

export interface GuitarStringDef {
  stringNumber: 6 | 5 | 4 | 3 | 2 | 1
  label: string
  noteIntl: string
  notePt: string
  displayNote: string
  midi: number
  frequencyHz: number
  thicknessRank: number
}

// Ordem da mais grave (esquerda no diagrama para destro) para a mais aguda (direita)
export const GUITAR_STRINGS_STANDARD: readonly GuitarStringDef[] = [
  {
    stringNumber: 6,
    label: '6ª',
    noteIntl: 'E2',
    notePt: 'Mi',
    displayNote: 'E2 / Mi',
    midi: 40,
    frequencyHz: Number(midiToFrequency(40).toFixed(2)),
    thicknessRank: 6,
  },
  {
    stringNumber: 5,
    label: '5ª',
    noteIntl: 'A2',
    notePt: 'Lá',
    displayNote: 'A2 / Lá',
    midi: 45,
    frequencyHz: Number(midiToFrequency(45).toFixed(2)),
    thicknessRank: 5,
  },
  {
    stringNumber: 4,
    label: '4ª',
    noteIntl: 'D3',
    notePt: 'Ré',
    displayNote: 'D3 / Ré',
    midi: 50,
    frequencyHz: Number(midiToFrequency(50).toFixed(2)),
    thicknessRank: 4,
  },
  {
    stringNumber: 3,
    label: '3ª',
    noteIntl: 'G3',
    notePt: 'Sol',
    displayNote: 'G3 / Sol',
    midi: 55,
    frequencyHz: Number(midiToFrequency(55).toFixed(2)),
    thicknessRank: 3,
  },
  {
    stringNumber: 2,
    label: '2ª',
    noteIntl: 'B3',
    notePt: 'Si',
    displayNote: 'B3 / Si',
    midi: 59,
    frequencyHz: Number(midiToFrequency(59).toFixed(2)),
    thicknessRank: 2,
  },
  {
    stringNumber: 1,
    label: '1ª',
    noteIntl: 'E4',
    notePt: 'Mi',
    displayNote: 'E4 / Mi',
    midi: 64,
    frequencyHz: Number(midiToFrequency(64).toFixed(2)),
    thicknessRank: 1,
  },
]

export function getGuitarString(stringNumber: 6 | 5 | 4 | 3 | 2 | 1): GuitarStringDef {
  const found = GUITAR_STRINGS_STANDARD.find((s) => s.stringNumber === stringNumber)
  if (!found) {
    return GUITAR_STRINGS_STANDARD[0]
  }
  return found
}

export function getGuitarFretNote(
  stringNumber: 6 | 5 | 4 | 3 | 2 | 1,
  fret: number,
): {
  midi: number
  frequencyHz: number
  displayLabel: string
  labelIntl: string
  namePt: string
} {
  const str = getGuitarString(stringNumber)
  const midi = str.midi + fret
  const labels = midiToLabels(midi, false)
  return {
    midi,
    frequencyHz: Number(midiToFrequency(midi).toFixed(2)),
    displayLabel: labels.displayLabel,
    labelIntl: labels.labelIntl,
    namePt: labels.namePt,
  }
}

export function findClosestOpenString(midiFloat: number): {
  stringDef: GuitarStringDef
  midiDiff: number
  centsDiff: number
} {
  let best = GUITAR_STRINGS_STANDARD[0]
  let bestDiff = midiFloat - best.midi
  for (let i = 1; i < GUITAR_STRINGS_STANDARD.length; i++) {
    const candidate = GUITAR_STRINGS_STANDARD[i]
    const diff = midiFloat - candidate.midi
    if (Math.abs(diff) < Math.abs(bestDiff)) {
      best = candidate
      bestDiff = diff
    }
  }
  return {
    stringDef: best,
    midiDiff: bestDiff,
    centsDiff: bestDiff * 100,
  }
}
