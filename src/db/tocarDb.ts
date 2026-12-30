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
  harmonicaPlacementDone: boolean
  harmonicaPlacementLevel: number
  guitarPlacementDone: boolean
  guitarPlacementLevel: number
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
  harmonicaPlacementDone: false,
  harmonicaPlacementLevel: 0,
  guitarPlacementDone: false,
  guitarPlacementLevel: 0,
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
    return { ...DEFAULT_SETTINGS, ...existing, id: 'default' }
  }
  await tocarDb.settings.put({ ...DEFAULT_SETTINGS })
  return { ...DEFAULT_SETTINGS }
}

export async function updateSettings(
  partial: Partial<Omit<UserSettings, 'id'>>,
): Promise<UserSettings> {
  return tocarDb.transaction('rw', tocarDb.settings, async () => {
    const existing = await tocarDb.settings.get('default')
    const current: UserSettings = existing
      ? { ...DEFAULT_SETTINGS, ...existing, id: 'default' }
      : { ...DEFAULT_SETTINGS }
    const next: UserSettings = {
      ...current,
      ...partial,
      id: 'default',
    }
    await tocarDb.settings.put(next)
    return next
  })
}

export async function recordPracticeSession(
  entry: Omit<PracticeHistoryEntry, 'id'>,
): Promise<number> {
  return tocarDb.practiceHistory.add({
    ...entry,
    durationSec: Math.max(1, Math.round(entry.durationSec)),
  })
}

export async function recordMistake(
  key: string,
  instrument: InstrumentMode,
  hint?: string,
): Promise<void> {
  const now = new Date().toISOString()
  await tocarDb.transaction('rw', tocarDb.mistakeStats, async () => {
    const existing = await tocarDb.mistakeStats.get(key)
    if (existing) {
      await tocarDb.mistakeStats.put({
        ...existing,
        errorCount: existing.errorCount + 1,
        lastErrorAt: now,
        hint: hint ?? existing.hint,
      })
    } else {
      await tocarDb.mistakeStats.put({
        key,
        instrument,
        errorCount: 1,
        lastErrorAt: now,
        hint,
      })
    }
  })
}

export async function reduceMistakeAfterSuccess(key: string): Promise<void> {
  await tocarDb.transaction('rw', tocarDb.mistakeStats, async () => {
    const existing = await tocarDb.mistakeStats.get(key)
    if (!existing) return
    if (existing.errorCount <= 1) {
      await tocarDb.mistakeStats.delete(key)
    } else {
      await tocarDb.mistakeStats.put({
        ...existing,
        errorCount: existing.errorCount - 1,
        lastErrorAt: new Date().toISOString(),
      })
    }
  })
}

export async function saveLessonResult(
  lessonId: string,
  instrument: InstrumentMode,
  scorePct: number,
  nextLessonId?: string,
): Promise<LessonProgressEntry> {
  const now = new Date().toISOString()
  const rounded = Math.max(0, Math.min(100, Math.round(scorePct)))
  const passed = rounded >= 80

  return tocarDb.transaction('rw', tocarDb.lessonProgress, async () => {
    const existing = await tocarDb.lessonProgress.get(lessonId)
    const bestScore = Math.max(existing?.bestScore ?? 0, rounded)
    const status: LessonProgressEntry['status'] =
      passed || existing?.status === 'completed' ? 'completed' : 'in_progress'

    const saved: LessonProgressEntry = {
      lessonId,
      instrument,
      status,
      bestScore,
      updatedAt: now,
    }
    await tocarDb.lessonProgress.put(saved)

    if (passed && nextLessonId) {
      const next = await tocarDb.lessonProgress.get(nextLessonId)
      if (!next || next.status === 'locked') {
        await tocarDb.lessonProgress.put({
          lessonId: nextLessonId,
          instrument,
          status: 'available',
          bestScore: next?.bestScore ?? 0,
          updatedAt: now,
        })
      }
    }

    return saved
  })
}

export async function applyPlacementResult(
  instrument: InstrumentMode,
  unlockedCount: number,
  orderedLessonIds: readonly string[],
): Promise<void> {
  const now = new Date().toISOString()
  await tocarDb.transaction('rw', [tocarDb.settings, tocarDb.lessonProgress], async () => {
    const existingSettings = await tocarDb.settings.get('default')
    const currentSettings: UserSettings = existingSettings
      ? { ...DEFAULT_SETTINGS, ...existingSettings, id: 'default' }
      : { ...DEFAULT_SETTINGS }

    const patch: Partial<UserSettings> =
      instrument === 'harmonica'
        ? { harmonicaPlacementDone: true, harmonicaPlacementLevel: unlockedCount }
        : { guitarPlacementDone: true, guitarPlacementLevel: unlockedCount }

    await tocarDb.settings.put({ ...currentSettings, ...patch, id: 'default' })

    const safeUnlocked = Math.max(0, Math.min(orderedLessonIds.length - 1, unlockedCount))
    for (let i = 0; i < orderedLessonIds.length; i++) {
      const lessonId = orderedLessonIds[i]
      const prev = await tocarDb.lessonProgress.get(lessonId)
      if (i < safeUnlocked) {
        await tocarDb.lessonProgress.put({
          lessonId,
          instrument,
          status: 'completed',
          bestScore: Math.max(prev?.bestScore ?? 0, 80),
          updatedAt: now,
        })
      } else if (i === safeUnlocked) {
        if (!prev || prev.status === 'locked') {
          await tocarDb.lessonProgress.put({
            lessonId,
            instrument,
            status: 'available',
            bestScore: prev?.bestScore ?? 0,
            updatedAt: now,
          })
        }
      } else if (!prev) {
        await tocarDb.lessonProgress.put({
          lessonId,
          instrument,
          status: 'locked',
          bestScore: 0,
          updatedAt: now,
        })
      }
    }
  })
}
