import type {
  LessonProgressEntry,
  MistakeStat,
  PracticeHistoryEntry,
  UserSettings,
} from '../db/tocarDb.ts'
import { computeProgressSummary } from './progressEngine.ts'
import { buildReviewQueue } from './reviewQueue.ts'

function escapeYamlString(value: string): string {
  return value.replace(/"/g, '\\"')
}

function formatDatePt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

export function generateObsidianMarkdown(params: {
  settings: UserSettings
  history: readonly PracticeHistoryEntry[]
  mistakes: readonly MistakeStat[]
  lessons: readonly LessonProgressEntry[]
  exportedAt?: string
}): string {
  const exportedAt = params.exportedAt ?? new Date().toISOString()
  const nowDate = new Date(exportedAt)
  const summary = computeProgressSummary(
    params.history,
    params.lessons,
    params.settings,
    nowDate,
  )
  const queue = buildReviewQueue(params.mistakes, nowDate.getTime())

  const lines: string[] = [
    '---',
    `title: "Histórico de Prática — Tocar"`,
    'type: practice-log',
    'app: Tocar',
    `exported_at: "${escapeYamlString(exportedAt)}"`,
    'instruments:',
    '  - gaita-diatonica-C',
    '  - violao-nylon-destro',
    `daily_goal_minutes: ${summary.dailyGoalMinutes}`,
    `total_sessions: ${summary.totalSessions}`,
    `total_minutes: ${summary.totalMinutes}`,
    `streak_days: ${summary.streakDays}`,
    `harmonica_lessons_completed: ${summary.harmonicaCompleted}`,
    `guitar_lessons_completed: ${summary.guitarCompleted}`,
    'tags:',
    '  - musica',
    '  - gaita',
    '  - violao',
    '  - estudo',
    '---',
    '',
    '# Histórico de Prática — Tocar',
    '',
    '## Resumo',
    `- **Hoje:** ${summary.todayMinutes} / ${summary.dailyGoalMinutes} min (${summary.dailyGoalPct}%)`,
    `- **Sequência atual:** ${summary.streakDays} dia(s)`,
    `- **Total acumulado:** ${summary.totalMinutes} min em ${summary.totalSessions} sessão(ões)`,
    `- **Precisão média:** ${summary.avgAccuracyPct !== null ? `${summary.avgAccuracyPct}%` : '—'}`,
    `- **Trilha Gaita em Dó:** ${summary.harmonicaCompleted}/${summary.harmonicaTotal}`,
    `- **Trilha Violão Nylon:** ${summary.guitarCompleted}/${summary.guitarTotal}`,
    '',
    '## Fila de Revisão Automática',
  ]

  if (queue.length === 0) {
    lines.push('- Nenhum item pendente de revisão no momento.')
  } else {
    queue.slice(0, 15).forEach((item) => {
      const instLabel = item.instrument === 'harmonica' ? 'Gaita' : 'Violão'
      lines.push(
        `- [ ] **${instLabel}** — ${item.label} (${item.errorCount} erro${item.errorCount === 1 ? '' : 's'})`,
      )
    })
  }

  lines.push('', '## Sessões Recentes', '')
  if (params.history.length === 0) {
    lines.push('_Nenhuma sessão registrada ainda._')
  } else {
    lines.push('| Data | Instrumento | Tipo | Descrição | Duração | Precisão |')
    lines.push('| --- | --- | --- | --- | --- | --- |')
    const sorted = [...params.history].sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp),
    )
    sorted.slice(0, 50).forEach((entry) => {
      const instLabel = entry.instrument === 'harmonica' ? 'Gaita' : 'Violão'
      const mins = entry.durationSec >= 60
        ? `${Math.floor(entry.durationSec / 60)}m ${entry.durationSec % 60}s`
        : `${entry.durationSec}s`
      const acc = typeof entry.accuracyPct === 'number' ? `${entry.accuracyPct}%` : '—'
      const safeLabel = entry.label.replace(/\|/g, '/')
      lines.push(
        `| ${formatDatePt(entry.timestamp)} | ${instLabel} | ${entry.type} | ${safeLabel} | ${mins} | ${acc} |`,
      )
    })
  }

  lines.push('')
  return lines.join('\n')
}
