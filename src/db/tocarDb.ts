import Dexie, { type Table } from 'dexie'

export type ThemeMode = 'dark' | 'light'
export type StrictnessLevel = 'easy' | 'normal' | 'precise'
export type InstrumentMode = 'harmonica' | 'guitar'

export interface UserSettings {
  id: 'default'
  theme: ThemeMode
  strictness: StrictnessLevel
  instrument: InstrumentMode
  noiseFloorRms: number
  noiseGateThresholdRms: number
  calibratedAt: string | null
  dailyGoalMinutes: number
}

export interface PracticeHistoryEntry {
  id?: number
  timestamp: string
  instrument: InstrumentMode
  type: 'detector' | 'tuner' | 'lesson' | 'song' | 'review'
  durationSec: number
  accuracyPct?: number
  label: string
}

export interface MistakeStat {
  key: string
  instrument: InstrumentMode
  errorCount: number
  lastErrorAt: string
  hint?: string
}

export interface StoredSong {
  id: string
  title: string
  artist?: string
  instrument: InstrumentMode
  source: 'public-domain' | 'imported'
  format: 'chordpro' | 'harmonica-tab' | 'guitar-tab'
  content: string
  bpm: number
  updatedAt: string
}

export interface LessonProgressEntry {
  lessonId: string
  instrument: InstrumentMode
  status: 'locked' | 'available' | 'in_progress' | 'completed'
  bestScore: number
  updatedAt: string
}

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'default',
  theme: 'dark',
  strictness: 'easy',
  instrument: 'harmonica',
  noiseFloorRms: 0.004,
  noiseGateThresholdRms: 0.012,
  calibratedAt: null,
  dailyGoalMinutes: 15,
}

export class TocarDatabase extends Dexie {
  settings!: Table<UserSettings, string>
  practiceHistory!: Table<PracticeHistoryEntry, number>
  mistakeStats!: Table<MistakeStat, string>
  songs!: Table<StoredSong, string>
  lessonProgress!: Table<LessonProgressEntry, string>

  constructor() {
    super('tocar-offline-db')
    this.version(1).stores({
      settings: 'id',
      practiceHistory: '++id, timestamp, instrument, type',
      mistakeStats: 'key, instrument, errorCount, lastErrorAt',
      songs: 'id, title, instrument, source, updatedAt',
      lessonProgress: 'lessonId, instrument, status, bestScore',
    })
  }
}

export const tocarDb = new TocarDatabase()

export async function getOrCreateSettings(): Promise<UserSettings> {
  const existing = await tocarDb.settings.get('default')
  if (existing) {
    return existing
  }
  await tocarDb.settings.put({ ...DEFAULT_SETTINGS })
  return { ...DEFAULT_SETTINGS }
}

export async function updateSettings(
  partial: Partial<Omit<UserSettings, 'id'>>,
): Promise<UserSettings> {
  return tocarDb.transaction('rw', tocarDb.settings, async () => {
    const current = (await tocarDb.settings.get('default')) ?? { ...DEFAULT_SETTINGS }
    const next: UserSettings = {
      ...current,
      ...partial,
      id: 'default',
    }
    await tocarDb.settings.put(next)
    return next
  })
}
