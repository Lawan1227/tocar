export const A4_HZ = 440

const SHARP_NAMES_INTL = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const

const FLAT_NAMES_INTL = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const

const SHARP_NAMES_PT = [
  'Dó',
  'Dó♯',
  'Ré',
  'Ré♯',
  'Mi',
  'Fá',
  'Fá♯',
  'Sol',
  'Sol♯',
  'Lá',
  'Lá♯',
  'Si',
] as const

const FLAT_NAMES_PT = [
  'Dó',
  'Ré♭',
  'Ré',
  'Mi♭',
  'Mi',
  'Fá',
  'Sol♭',
  'Sol',
  'Lá♭',
  'Lá',
  'Si♭',
  'Si',
] as const

export const CHROMATIC_INTL = SHARP_NAMES_INTL
export const CHROMATIC_PT = SHARP_NAMES_PT

export interface NoteInfo {
  midi: number
  nearestMidi: number
  pitchClass: number
  cents: number
  frequencyHz: number
  nearestFrequencyHz: number
  nameIntl: string
  namePt: string
  octave: number
  labelIntl: string
  labelPt: string
  displayLabel: string
  labelSharp: string
  labelFlat: string
}

export function frequencyToMidi(hz: number, a4Hz = A4_HZ): number {
  return 69 + 12 * Math.log2(hz / a4Hz)
}

export function midiToFrequency(midi: number, a4Hz = A4_HZ): number {
  return a4Hz * Math.pow(2, (midi - 69) / 12)
}

export function centsBetween(detectedHz: number, targetHz: number): number {
  if (detectedHz <= 0 || targetHz <= 0) return 0
  return 1200 * Math.log2(detectedHz / targetHz)
}

export function midiToLabels(
  midi: number,
  preferFlats = false,
): {
  pitchClass: number
  octave: number
  nameIntl: string
  namePt: string
  labelIntl: string
  labelPt: string
  displayLabel: string
  labelSharp: string
  labelFlat: string
} {
  const rounded = Math.round(midi)
  const pitchClass = ((rounded % 12) + 12) % 12
  const octave = Math.floor(rounded / 12) - 1

  const nameIntlSharp = SHARP_NAMES_INTL[pitchClass]
  const nameIntlFlat = FLAT_NAMES_INTL[pitchClass]
  const namePtSharp = SHARP_NAMES_PT[pitchClass]
  const namePtFlat = FLAT_NAMES_PT[pitchClass]

  const nameIntl = preferFlats ? nameIntlFlat : nameIntlSharp
  const namePt = preferFlats ? namePtFlat : namePtSharp
  const labelIntl = `${nameIntl}${octave}`
  const labelPt = `${namePt}${octave}`

  return {
    pitchClass,
    octave,
    nameIntl,
    namePt,
    labelIntl,
    labelPt,
    displayLabel: `${labelIntl} / ${namePt}`,
    labelSharp: `${nameIntlSharp}${octave} / ${namePtSharp}`,
    labelFlat: `${nameIntlFlat}${octave} / ${namePtFlat}`,
  }
}

export function frequencyToNoteInfo(
  hz: number,
  preferFlats = false,
  a4Hz = A4_HZ,
): NoteInfo {
  const midi = frequencyToMidi(hz, a4Hz)
  const nearestMidi = Math.round(midi)
  const cents = Math.max(-50, Math.min(50, Math.round((midi - nearestMidi) * 100)))
  const nearestFrequencyHz = midiToFrequency(nearestMidi, a4Hz)
  const labels = midiToLabels(nearestMidi, preferFlats)

  return {
    midi,
    nearestMidi,
    pitchClass: labels.pitchClass,
    cents,
    frequencyHz: hz,
    nearestFrequencyHz,
    nameIntl: labels.nameIntl,
    namePt: labels.namePt,
    octave: labels.octave,
    labelIntl: labels.labelIntl,
    labelPt: labels.labelPt,
    displayLabel: labels.displayLabel,
    labelSharp: labels.labelSharp,
    labelFlat: labels.labelFlat,
  }
}

export function formatCents(cents: number): string {
  const rounded = Math.round(cents)
  if (rounded > 0) return `+${rounded}c`
  return `${rounded}c`
}
