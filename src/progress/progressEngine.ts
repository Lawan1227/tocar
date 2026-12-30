import type {
  LessonProgressEntry,
  PracticeHistoryEntry,
  UserSettings,
} from '../db/tocarDb.ts'
import { GUITAR_LESSONS } from '../lessons/guitarLessons.ts'
import { HARMONICA_LESSONS } from '../lessons/harmonicaLessons.ts'

export interface ProgressSummary {
  todayMinutes: number
  dailyGoalMinutes: number
  dailyGoalPct: number
  dailyGoalReached: boolean
  streakDays: number
  totalSessions: number
  totalMinutes: number
  avgAccuracyPct: number | null
  harmonicaCompleted: number
  harmonicaTotal: number
  guitarCompleted: number
  guitarTotal: number
}

function toLocalDateKey(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function computeStreakDays(
  history: readonly PracticeHistoryEntry[],
  nowDate = new Date(),
): number {
  const practicedDays = new Set<string>()
  history.forEach((h) => {
    const key = toLocalDateKey(h.timestamp)
    if (key) practicedDays.add(key)
  })
  if (practicedDays.size === 0) return 0

  const cursor = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate())
  const todayKey = toLocalDateKey(cursor.toISOString())
  if (!practicedDays.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1)
    if (!practicedDays.has(toLocalDateKey(cursor.toISOString()))) {
      return 0
    }
  }

  let streak = 0
  while (practicedDays.has(toLocalDateKey(cursor.toISOString()))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function computeProgressSummary(
  history: readonly PracticeHistoryEntry[],
  lessons: readonly LessonProgressEntry[],
  settings: Pick<UserSettings, 'dailyGoalMinutes'>,
  nowDate = new Date(),
): ProgressSummary {
  const todayKey = toLocalDateKey(nowDate.toISOString())
  let todaySeconds = 0
  let totalSeconds = 0
  let accSum = 0
  let accCount = 0

  for (const h of history) {
    const sec = Math.max(0, h.durationSec)
    totalSeconds += sec
    if (toLocalDateKey(h.timestamp) === todayKey) {
      todaySeconds += sec
    }
    if (typeof h.accuracyPct === 'number' && Number.isFinite(h.accuracyPct)) {
      accSum += h.accuracyPct
      accCount += 1
    }
  }

  const dailyGoalMinutes = Math.max(5, settings.dailyGoalMinutes || 15)
  const todayMinutes = Number((todaySeconds / 60).toFixed(1))
  const totalMinutes = Math.round(totalSeconds / 60)
  const dailyGoalPct = Math.min(100, Math.round((todayMinutes / dailyGoalMinutes) * 100))

  const harmonicaIds = new Set(HARMONICA_LESSONS.map((l) => l.id))
  const guitarIds = new Set(GUITAR_LESSONS.map((l) => l.id))

  const harmonicaCompleted = lessons.filter(
    (l) => harmonicaIds.has(l.lessonId) && l.status === 'completed',
  ).length
  const guitarCompleted = lessons.filter(
    (l) => guitarIds.has(l.lessonId) && l.status === 'completed',
  ).length

  return {
    todayMinutes,
    dailyGoalMinutes,
    dailyGoalPct,
    dailyGoalReached: todayMinutes >= dailyGoalMinutes,
    streakDays: computeStreakDays(history, nowDate),
    totalSessions: history.length,
    totalMinutes,
    avgAccuracyPct: accCount > 0 ? Math.round(accSum / accCount) : null,
    harmonicaCompleted,
    harmonicaTotal: HARMONICA_LESSONS.length,
    guitarCompleted,
    guitarTotal: GUITAR_LESSONS.length,
  }
}
