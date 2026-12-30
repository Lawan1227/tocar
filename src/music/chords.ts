import { GUITAR_STRINGS_STANDARD, getGuitarFretNote } from './guitar.ts'

export interface ChordBarre {
  fret: number
  fromString: 6 | 5 | 4 | 3 | 2 | 1
  toString: 6 | 5 | 4 | 3 | 2 | 1
}

export interface ChordStringTarget {
  stringNumber: 6 | 5 | 4 | 3 | 2 | 1
  stringIndex: number // 0 = 6ª (E), 5 = 1ª (e)
  fret: number
  finger: number | null
  midi: number
  frequencyHz: number
  labelIntl: string
  displayLabel: string
}

export interface GuitarChord {
  id: string
  name: string
  fullNamePt: string
  rootPitchClass: number
  // [6ª E, 5ª A, 4ª D, 3ª G, 2ª B, 1ª e] — null = abafada (×), 0 = solta (○), >0 = casa
  frets: readonly [
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
  ]
  fingers: readonly [
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
  ]
  baseFret: number
  barre?: ChordBarre
  pitchClasses: readonly number[] // classes de altura (0=C .. 11=B) presentes no acorde
  requiredPitchClasses: readonly number[] // tônica e terça (mais sétima quando houver)
  stringsToPlay: readonly ChordStringTarget[]
}

interface RawChordDef {
  id: string
  name: string
  fullNamePt: string
  rootPitchClass: number
  frets: readonly [
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
  ]
  fingers: readonly [
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
  ]
  baseFret?: number
  barre?: ChordBarre
  pitchClasses: readonly number[]
  requiredPitchClasses: readonly number[]
}

const RAW_CHORDS: readonly RawChordDef[] = [
  {
    id: 'C',
    name: 'C',
    fullNamePt: 'Dó maior',
    rootPitchClass: 0,
    frets: [null, 3, 2, 0, 1, 0],
    fingers: [null, 3, 2, null, 1, null],
    pitchClasses: [0, 4, 7],
    requiredPitchClasses: [0, 4],
  },
  {
    id: 'D',
    name: 'D',
    fullNamePt: 'Ré maior',
    rootPitchClass: 2,
    frets: [null, null, 0, 2, 3, 2],
    fingers: [null, null, null, 1, 3, 2],
    pitchClasses: [2, 6, 9],
    requiredPitchClasses: [2, 6],
  },
  {
    id: 'Dm',
    name: 'Dm',
    fullNamePt: 'Ré menor',
    rootPitchClass: 2,
    frets: [null, null, 0, 2, 3, 1],
    fingers: [null, null, null, 2, 3, 1],
    pitchClasses: [2, 5, 9],
    requiredPitchClasses: [2, 5],
  },
  {
    id: 'E',
    name: 'E',
    fullNamePt: 'Mi maior',
    rootPitchClass: 4,
    frets: [0, 2, 2, 1, 0, 0],
    fingers: [null, 2, 3, 1, null, null],
    pitchClasses: [4, 8, 11],
    requiredPitchClasses: [4, 8],
  },
  {
    id: 'Em',
    name: 'Em',
    fullNamePt: 'Mi menor',
    rootPitchClass: 4,
    frets: [0, 2, 2, 0, 0, 0],
    fingers: [null, 2, 3, null, null, null],
    pitchClasses: [4, 7, 11],
    requiredPitchClasses: [4, 7],
  },
  {
    id: 'F',
    name: 'F',
    fullNamePt: 'Fá maior (pestana)',
    rootPitchClass: 5,
    frets: [1, 3, 3, 2, 1, 1],
    fingers: [1, 3, 4, 2, 1, 1],
    barre: { fret: 1, fromString: 6, toString: 1 },
    pitchClasses: [5, 9, 0],
    requiredPitchClasses: [5, 9],
  },
  {
    id: 'G',
    name: 'G',
    fullNamePt: 'Sol maior',
    rootPitchClass: 7,
    frets: [3, 2, 0, 0, 0, 3],
    fingers: [2, 1, null, null, null, 3],
    pitchClasses: [7, 11, 2],
    requiredPitchClasses: [7, 11],
  },
  {
    id: 'A',
    name: 'A',
    fullNamePt: 'Lá maior',
    rootPitchClass: 9,
    frets: [null, 0, 2, 2, 2, 0],
    fingers: [null, null, 1, 2, 3, null],
    pitchClasses: [9, 1, 4],
    requiredPitchClasses: [9, 1],
  },
  {
    id: 'Am',
    name: 'Am',
    fullNamePt: 'Lá menor',
    rootPitchClass: 9,
    frets: [null, 0, 2, 2, 1, 0],
    fingers: [null, null, 2, 3, 1, null],
    pitchClasses: [9, 0, 4],
    requiredPitchClasses: [9, 0],
  },
  {
    id: 'Bm',
    name: 'Bm',
    fullNamePt: 'Si menor (pestana)',
    rootPitchClass: 11,
    frets: [null, 2, 4, 4, 3, 2],
    fingers: [null, 1, 3, 4, 2, 1],
    barre: { fret: 2, fromString: 5, toString: 1 },
    pitchClasses: [11, 2, 6],
    requiredPitchClasses: [11, 2],
  },
  {
    id: 'A7',
    name: 'A7',
    fullNamePt: 'Lá com sétima',
    rootPitchClass: 9,
    frets: [null, 0, 2, 0, 2, 0],
    fingers: [null, null, 2, null, 3, null],
    pitchClasses: [9, 1, 4, 7],
    requiredPitchClasses: [9, 1, 7],
  },
  {
    id: 'D7',
    name: 'D7',
    fullNamePt: 'Ré com sétima',
    rootPitchClass: 2,
    frets: [null, null, 0, 2, 1, 2],
    fingers: [null, null, null, 2, 1, 3],
    pitchClasses: [2, 6, 9, 0],
    requiredPitchClasses: [2, 6, 0],
  },
  {
    id: 'E7',
    name: 'E7',
    fullNamePt: 'Mi com sétima',
    rootPitchClass: 4,
    frets: [0, 2, 0, 1, 0, 0],
    fingers: [null, 2, null, 1, null, null],
    pitchClasses: [4, 8, 11, 2],
    requiredPitchClasses: [4, 8, 2],
  },
  {
    id: 'G7',
    name: 'G7',
    fullNamePt: 'Sol com sétima',
    rootPitchClass: 7,
    frets: [3, 2, 0, 0, 0, 1],
    fingers: [3, 2, null, null, null, 1],
    pitchClasses: [7, 11, 2, 5],
    requiredPitchClasses: [7, 11, 5],
  },
]

function buildChord(raw: RawChordDef): GuitarChord {
  const stringsToPlay: ChordStringTarget[] = []
  raw.frets.forEach((fret, idx) => {
    if (fret === null) return
    const stringDef = GUITAR_STRINGS_STANDARD[idx]
    const note = getGuitarFretNote(stringDef.stringNumber, fret)
    stringsToPlay.push({
      stringNumber: stringDef.stringNumber,
      stringIndex: idx,
      fret,
      finger: raw.fingers[idx],
      midi: note.midi,
      frequencyHz: note.frequencyHz,
      labelIntl: note.labelIntl,
      displayLabel: note.displayLabel,
    })
  })

  return {
    id: raw.id,
    name: raw.name,
    fullNamePt: raw.fullNamePt,
    rootPitchClass: raw.rootPitchClass,
    frets: raw.frets,
    fingers: raw.fingers,
    baseFret: raw.baseFret ?? 1,
    barre: raw.barre,
    pitchClasses: raw.pitchClasses,
    requiredPitchClasses: raw.requiredPitchClasses,
    stringsToPlay,
  }
}

export const GUITAR_CHORDS: readonly GuitarChord[] = RAW_CHORDS.map(buildChord)

export function getGuitarChordById(id: string): GuitarChord | undefined {
  return GUITAR_CHORDS.find((chord) => chord.id === id)
}

export function buildChordTemplateVector(chord: GuitarChord): Float32Array {
  const vec = new Float32Array(12)
  for (let i = 0; i < chord.pitchClasses.length; i++) {
    const pc = chord.pitchClasses[i]
    // Peso maior para tônica (1.35), terça (1.1), quinta (1.0) e sétima (0.95)
    let weight = 1.0
    if (i === 0) weight = 1.35
    else if (i === 1) weight = 1.1
    else if (i === 3) weight = 0.95
    vec[pc] = weight
  }
  let normSq = 0
  for (let i = 0; i < 12; i++) normSq += vec[i] * vec[i]
  const norm = Math.sqrt(normSq) || 1
  for (let i = 0; i < 12; i++) vec[i] /= norm
  return vec
}
