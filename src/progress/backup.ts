import {
  DEFAULT_SETTINGS,
  tocarDb,
  type LessonProgressEntry,
  type MistakeStat,
  type PracticeHistoryEntry,
  type StoredSong,
  type UserSettings,
} from '../db/tocarDb.ts'

export const BACKUP_SCHEMA_VERSION = 1

export interface TocarBackupPayload {
  app: 'Tocar'
  schemaVersion: number
  exportedAt: string
  data: {
    settings: UserSettings
    practiceHistory: PracticeHistoryEntry[]
    mistakeStats: MistakeStat[]
    songs: StoredSong[]
    lessonProgress: LessonProgressEntry[]
  }
}

export function createBackupPayload(
  data: TocarBackupPayload['data'],
  exportedAt = new Date().toISOString(),
): TocarBackupPayload {
  return {
    app: 'Tocar',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    data: {
      settings: { ...DEFAULT_SETTINGS, ...data.settings, id: 'default' },
      practiceHistory: data.practiceHistory,
      mistakeStats: data.mistakeStats,
      songs: data.songs,
      lessonProgress: data.lessonProgress,
    },
  }
}

export function validateBackupPayload(raw: unknown):
  | { ok: true; payload: TocarBackupPayload }
  | { ok: false; errorPt: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errorPt: 'Arquivo JSON inválido: esperado um objeto raiz.' }
  }
  const obj = raw as Partial<TocarBackupPayload>
  if (obj.app !== 'Tocar') {
    return {
      ok: false,
      errorPt: 'Este arquivo não parece ser um backup exportado pelo app Tocar.',
    }
  }
  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion > BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      errorPt: 'Versão de backup incompatível com esta versão do aplicativo.',
    }
  }
  if (!obj.data || typeof obj.data !== 'object') {
    return { ok: false, errorPt: 'Backup incompleto: campo "data" ausente.' }
  }
  const d = obj.data
  if (
    !d.settings ||
    !Array.isArray(d.practiceHistory) ||
    !Array.isArray(d.mistakeStats) ||
    !Array.isArray(d.songs) ||
    !Array.isArray(d.lessonProgress)
  ) {
    return {
      ok: false,
      errorPt: 'Backup corrompido: uma ou mais tabelas obrigatórias estão ausentes.',
    }
  }
  return {
    ok: true,
    payload: createBackupPayload(d, obj.exportedAt ?? new Date().toISOString()),
  }
}

export async function exportAllDataToJson(): Promise<string> {
  const [settings, practiceHistory, mistakeStats, songs, lessonProgress] = await Promise.all([
    tocarDb.settings.get('default'),
    tocarDb.practiceHistory.toArray(),
    tocarDb.mistakeStats.toArray(),
    tocarDb.songs.toArray(),
    tocarDb.lessonProgress.toArray(),
  ])
  const payload = createBackupPayload({
    settings: settings ?? { ...DEFAULT_SETTINGS },
    practiceHistory,
    mistakeStats,
    songs,
    lessonProgress,
  })
  return JSON.stringify(payload, null, 2)
}

export async function restoreAllDataFromJson(
  jsonText: string,
): Promise<{ ok: true; restoredCounts: { history: number; mistakes: number; songs: number; lessons: number } } | { ok: false; errorPt: string }> {
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    return { ok: false, errorPt: 'Não foi possível ler o JSON. Verifique se o arquivo está íntegro.' }
  }
  const validation = validateBackupPayload(parsed)
  if (!validation.ok) return validation

  const { data } = validation.payload
  await tocarDb.transaction(
    'rw',
    [
      tocarDb.settings,
      tocarDb.practiceHistory,
      tocarDb.mistakeStats,
      tocarDb.songs,
      tocarDb.lessonProgress,
    ],
    async () => {
      await Promise.all([
        tocarDb.settings.clear(),
        tocarDb.practiceHistory.clear(),
        tocarDb.mistakeStats.clear(),
        tocarDb.songs.clear(),
        tocarDb.lessonProgress.clear(),
      ])
      await tocarDb.settings.put({ ...DEFAULT_SETTINGS, ...data.settings, id: 'default' })
      if (data.practiceHistory.length > 0) {
        await tocarDb.practiceHistory.bulkPut(data.practiceHistory)
      }
      if (data.mistakeStats.length > 0) {
        await tocarDb.mistakeStats.bulkPut(data.mistakeStats)
      }
      if (data.songs.length > 0) {
        await tocarDb.songs.bulkPut(data.songs)
      }
      if (data.lessonProgress.length > 0) {
        await tocarDb.lessonProgress.bulkPut(data.lessonProgress)
      }
    },
  )

  return {
    ok: true,
    restoredCounts: {
      history: data.practiceHistory.length,
      mistakes: data.mistakeStats.length,
      songs: data.songs.length,
      lessons: data.lessonProgress.length,
    },
  }
}
