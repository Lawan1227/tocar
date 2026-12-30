import { CheckCircle2, Lock, PlayCircle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CalibrationResult, InstrumentMode, StrictnessLevel } from '../audio/types.ts'
import {
  applyPlacementResult,
  tocarDb,
  type LessonProgressEntry,
  type UserSettings,
} from '../db/tocarDb.ts'
import { getLessonsForInstrument, isLessonUnlocked } from '../lessons/lessonEngine.ts'
import { PASSING_SCORE_PCT, type LessonDef } from '../lessons/types.ts'
import { LessonRunner } from './LessonRunner.tsx'
import { PlacementTestCard } from './PlacementTestCard.tsx'

interface LessonsViewProps {
  settings: UserSettings
  strictness: StrictnessLevel
  onChangeInstrument: (instrument: InstrumentMode) => void
  onCalibrated: (result: CalibrationResult) => void
  onSettingsReload: () => void
}

export function LessonsView({
  settings,
  strictness,
  onChangeInstrument,
  onCalibrated,
  onSettingsReload,
}: LessonsViewProps) {
  const [progressList, setProgressList] = useState<LessonProgressEntry[]>([])
  const [activeLesson, setActiveLesson] = useState<LessonDef | null>(null)

  const reloadProgress = useCallback(() => {
    tocarDb.lessonProgress
      .toArray()
      .then((rows) => setProgressList(rows))
      .catch(() => {})
  }, [])

  useEffect(() => {
    reloadProgress()
  }, [reloadProgress])

  const progressMap = useMemo(() => {
    const map = new Map<string, LessonProgressEntry>()
    progressList.forEach((row) => map.set(row.lessonId, row))
    return map
  }, [progressList])

  const lessons = useMemo(
    () => getLessonsForInstrument(settings.instrument),
    [settings.instrument],
  )

  const placementDone =
    settings.instrument === 'harmonica'
      ? settings.harmonicaPlacementDone
      : settings.guitarPlacementDone
  const placementLevel =
    settings.instrument === 'harmonica'
      ? settings.harmonicaPlacementLevel
      : settings.guitarPlacementLevel

  const completedCount = lessons.filter(
    (l) => progressMap.get(l.id)?.status === 'completed',
  ).length

  if (activeLesson) {
    return (
      <LessonRunner
        lesson={activeLesson}
        strictness={strictness}
        noiseGateThresholdRms={settings.noiseGateThresholdRms}
        onCalibrated={onCalibrated}
        onBack={() => setActiveLesson(null)}
        onProgressUpdated={reloadProgress}
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Selecionar trilha por instrumento"
          className="inline-flex rounded-xl border border-(--border) bg-(--surface) p-1"
        >
          <button
            id="lessons-tab-harmonica"
            role="tab"
            type="button"
            aria-selected={settings.instrument === 'harmonica'}
            onClick={() => onChangeInstrument('harmonica')}
            className={`tap-target rounded-lg px-4 text-sm font-semibold transition-colors ${
              settings.instrument === 'harmonica'
                ? 'bg-(--surface-elevated) text-(--ink)'
                : 'text-(--ink-muted) hover:text-(--ink)'
            }`}
          >
            Gaita em Dó
          </button>
          <button
            id="lessons-tab-guitar"
            role="tab"
            type="button"
            aria-selected={settings.instrument === 'guitar'}
            onClick={() => onChangeInstrument('guitar')}
            className={`tap-target rounded-lg px-4 text-sm font-semibold transition-colors ${
              settings.instrument === 'guitar'
                ? 'bg-(--surface-elevated) text-(--ink)'
                : 'text-(--ink-muted) hover:text-(--ink)'
            }`}
          >
            Violão (Nylon · Destro)
          </button>
        </div>

        <div className="text-sm text-(--ink-muted)">
          Progresso:{' '}
          <strong className="font-mono text-(--ink) tabular-nums">
            {completedCount}/{lessons.length}
          </strong>{' '}
          lições concluídas (mín. {PASSING_SCORE_PCT}% na prova)
        </div>
      </div>

      <PlacementTestCard
        instrument={settings.instrument}
        alreadyDone={placementDone}
        currentLevel={placementLevel}
        strictness={strictness}
        noiseGateThresholdRms={settings.noiseGateThresholdRms}
        onCalibrated={onCalibrated}
        onComplete={(unlockedCount) => {
          void applyPlacementResult(
            settings.instrument,
            unlockedCount,
            lessons.map((l) => l.id),
          ).then(() => {
            reloadProgress()
            onSettingsReload()
          })
        }}
      />

      <div className="grid gap-3 md:grid-cols-2">
        {lessons.map((lesson) => {
          const entry = progressMap.get(lesson.id)
          const unlocked = isLessonUnlocked(lesson, progressMap)
          const completed = entry?.status === 'completed'

          return (
            <button
              key={lesson.id}
              type="button"
              disabled={!unlocked}
              onClick={() => setActiveLesson(lesson)}
              className="studio-panel flex w-full flex-col justify-between gap-3 rounded-2xl p-4 text-left transition-colors hover:bg-(--surface-hover) disabled:cursor-not-allowed disabled:opacity-55 sm:p-5"
            >
              <div className="flex w-full items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-(--accent)">
                      Lição {lesson.order}
                    </span>
                    <span className="rounded-md bg-(--surface-elevated) px-2 py-0.5 text-[11px] font-medium text-(--ink-muted) capitalize">
                      {lesson.difficulty}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-(--ink)">{lesson.title}</h3>
                  <p className="text-xs leading-snug text-(--ink-muted)">{lesson.subtitle}</p>
                </div>

                {completed ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-(--ok)" aria-hidden="true" />
                ) : unlocked ? (
                  <PlayCircle className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />
                ) : (
                  <Lock className="h-5 w-5 shrink-0 text-(--ink-subtle)" aria-hidden="true" />
                )}
              </div>

              <div className="flex w-full items-center justify-between border-t border-(--border) pt-2.5 text-xs">
                <span className="text-(--ink-muted)">
                  {lesson.steps.length} {lesson.steps.length === 1 ? 'desafio' : 'etapas'}
                </span>
                <span
                  className="font-mono font-semibold tabular-nums"
                  style={{
                    color: completed
                      ? 'var(--ok)'
                      : unlocked
                        ? 'var(--ink)'
                        : 'var(--ink-subtle)',
                  }}
                >
                  {entry && entry.bestScore > 0
                    ? `Melhor nota: ${entry.bestScore}%`
                    : unlocked
                      ? 'Disponível'
                      : 'Bloqueada'}
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
