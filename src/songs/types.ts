import type { InstrumentMode } from '../db/tocarDb.ts'

export type SongFormat = 'chordpro' | 'harmonica-tab' | 'guitar-tab'

export interface ParsedGuitarTabNote {
  stringNumber: 6 | 5 | 4 | 3 | 2 | 1
  fret: number
  midi: number
  frequencyHz: number
  labelIntl: string
}

export interface ParsedSongEvent {
  index: number
  label: string
  lyric?: string
  instrument: InstrumentMode
  harmonicaTab?: string
  chordId?: string
  chordSymbol?: string
  guitarNotes?: readonly ParsedGuitarTabNote[]
  targetHz?: number
  beats: number
}

export interface ParsedSongResult {
  format: SongFormat
  events: ParsedSongEvent[]
  warnings: string[]
}
