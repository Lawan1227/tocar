import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type MistakeStat, type PracticeHistoryEntry } from '../../db/tocarDb.ts'
import { createBackupPayload, validateBackupPayload } from '../backup.ts'
import { generateObsidianMarkdown } from '../obsidianExport.ts'
import { computeProgressSummary } from '../progressEngine.ts'
import { buildReviewQueue } from '../reviewQueue.ts'

describe('Progresso, Revisão Automática, Backup JSON e Obsidian Markdown', () => {
  it('ordena a fila de revisão deterministicamente por erros e recência', () => {
    const now = Date.parse('2026-12-30T12:00:00.000Z')
    const mistakes: MistakeStat[] = [
      {
        key: 'harmonica:+4',
        instrument: 'harmonica',
        errorCount: 2,
        lastErrorAt: '2026-12-01T12:00:00.000Z',
      },
      {
        key: "harmonica:-4'",
        instrument: 'harmonica',
        errorCount: 5,
        lastErrorAt: '2026-12-29T12:00:00.000Z',
      },
      {
        key: 'guitar:chord:F',
        instrument: 'guitar',
        errorCount: 3,
        lastErrorAt: '2026-12-29T12:00:00.000Z',
      },
    ]
    const queue = buildReviewQueue(mistakes, now)
    expect(queue.map((q) => q.key)).toEqual([
      "harmonica:-4'",
      'guitar:chord:F',
      'harmonica:+4',
    ])
    expect(queue[0].isBend).toBe(true)
    expect(queue[1].chordId).toBe('F')
  })

  it('calcula meta diária e sequência (streak) corretamente', () => {
    const now = new Date('2026-12-30T15:00:00.000Z')
    const history: PracticeHistoryEntry[] = [
      {
        timestamp: '2026-12-30T12:00:00.000Z',
        instrument: 'harmonica',
        type: 'lesson',
        durationSec: 600,
        accuracyPct: 90,
        label: 'Lição 1',
      },
      {
        timestamp: '2026-12-29T12:00:00.000Z',
        instrument: 'guitar',
        type: 'song',
        durationSec: 300,
        accuracyPct: 80,
        label: 'Oh! Susanna',
      },
    ]
    const summary = computeProgressSummary(
      history,
      [],
      { dailyGoalMinutes: 15 },
      now,
    )
    expect(summary.todayMinutes).toBe(10)
    expect(summary.dailyGoalPct).toBe(67)
    expect(summary.streakDays).toBe(2)
    expect(summary.avgAccuracyPct).toBe(85)
  })

  it('valida backup JSON versionado e rejeita arquivo inválido', () => {
    const payload = createBackupPayload(
      {
        settings: { ...DEFAULT_SETTINGS },
        practiceHistory: [],
        mistakeStats: [],
        songs: [],
        lessonProgress: [],
      },
      '2026-12-30T12:00:00.000Z',
    )
    expect(validateBackupPayload(payload).ok).toBe(true)
    expect(validateBackupPayload({ app: 'Outro' }).ok).toBe(false)
    expect(validateBackupPayload('invalido').ok).toBe(false)
  })

  it('gera Markdown pronto para Obsidian com frontmatter YAML e checkboxes', () => {
    const md = generateObsidianMarkdown({
      settings: { ...DEFAULT_SETTINGS, dailyGoalMinutes: 20 },
      history: [
        {
          timestamp: '2026-12-30T12:00:00.000Z',
          instrument: 'harmonica',
          type: 'lesson',
          durationSec: 180,
          accuracyPct: 95,
          label: 'Lição 1',
        },
      ],
      mistakes: [
        {
          key: "harmonica:-4'",
          instrument: 'harmonica',
          errorCount: 2,
          lastErrorAt: '2026-12-30T12:00:00.000Z',
        },
      ],
      lessons: [],
      exportedAt: '2026-12-30T12:00:00.000Z',
    })
    expect(md.startsWith('---\n')).toBe(true)
    expect(md).toContain('type: practice-log')
    expect(md).toContain('daily_goal_minutes: 20')
    expect(md).toContain('- [ ] **Gaita**')
    expect(md).toContain('| Data | Instrumento |')
  })
})
