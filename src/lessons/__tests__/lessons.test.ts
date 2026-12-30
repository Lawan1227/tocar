import { describe, expect, it } from 'vitest'
import type { LessonProgressEntry } from '../../db/tocarDb.ts'
import { GUITAR_LESSONS } from '../guitarLessons.ts'
import { HARMONICA_LESSONS } from '../harmonicaLessons.ts'
import {
  buildLessonDemoSequence,
  evaluateExamPass,
  isLessonUnlocked,
} from '../lessonEngine.ts'
import { computeUnlockedLessonsFromPlacement } from '../placementTest.ts'

describe('Trilha de Lições — Gaita e Violão', () => {
  it('possui 8 lições progressivas em cada instrumento com demonstração sintetizável', () => {
    expect(HARMONICA_LESSONS.length).toBe(8)
    expect(GUITAR_LESSONS.length).toBe(8)
    for (const lesson of [...HARMONICA_LESSONS, ...GUITAR_LESSONS]) {
      expect(lesson.steps.length).toBeGreaterThan(0)
      expect(buildLessonDemoSequence(lesson).length).toBeGreaterThan(0)
    }
  })

  it('exige nota >= 80% para aprovar e desbloquear a próxima lição', () => {
    expect(evaluateExamPass(3, 4).passed).toBe(false)
    expect(evaluateExamPass(3, 4).scorePct).toBe(75)
    expect(evaluateExamPass(4, 5).passed).toBe(true)
    expect(evaluateExamPass(4, 5).scorePct).toBe(80)

    const map = new Map<string, LessonProgressEntry>()
    expect(isLessonUnlocked(HARMONICA_LESSONS[0], map)).toBe(true)
    expect(isLessonUnlocked(HARMONICA_LESSONS[1], map)).toBe(false)

    map.set(HARMONICA_LESSONS[0].id, {
      lessonId: HARMONICA_LESSONS[0].id,
      instrument: 'harmonica',
      status: 'in_progress',
      bestScore: 75,
      updatedAt: new Date().toISOString(),
    })
    expect(isLessonUnlocked(HARMONICA_LESSONS[1], map)).toBe(false)

    map.set(HARMONICA_LESSONS[0].id, {
      lessonId: HARMONICA_LESSONS[0].id,
      instrument: 'harmonica',
      status: 'completed',
      bestScore: 80,
      updatedAt: new Date().toISOString(),
    })
    expect(isLessonUnlocked(HARMONICA_LESSONS[1], map)).toBe(true)
  })

  it('calcula desbloqueio do teste de nível corretamente (incluindo começar do zero)', () => {
    expect(computeUnlockedLessonsFromPlacement(0)).toBe(0)
    expect(computeUnlockedLessonsFromPlacement(1)).toBe(1)
    expect(computeUnlockedLessonsFromPlacement(2)).toBe(3)
    expect(computeUnlockedLessonsFromPlacement(3)).toBe(5)
  })
})
