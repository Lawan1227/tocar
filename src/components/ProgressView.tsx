import {
  Copy,
  Download,
  FileText,
  Flame,
  Play,
  RotateCcw,
  Target,
  Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CalibrationResult, StrictnessLevel } from '../audio/types.ts'
import {
  tocarDb,
  type LessonProgressEntry,
  type MistakeStat,
  type PracticeHistoryEntry,
  type UserSettings,
} from '../db/tocarDb.ts'
import { exportAllDataToJson, restoreAllDataFromJson } from '../progress/backup.ts'
import { generateObsidianMarkdown } from '../progress/obsidianExport.ts'
import { computeProgressSummary } from '../progress/progressEngine.ts'
import { buildReviewQueue } from '../progress/reviewQueue.ts'
import { ReviewSessionModal } from './ReviewSessionModal.tsx'

interface ProgressViewProps {
  settings: UserSettings
  strictness: StrictnessLevel
  onChangeDailyGoal: (minutes: number) => void
  onCalibrated: (result: CalibrationResult) => void
  onSettingsReload: () => void
}

const GOAL_OPTIONS = [10, 15, 20, 30, 45]

function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ProgressView({
  settings,
  strictness,
  onChangeDailyGoal,
  onCalibrated,
  onSettingsReload,
}: ProgressViewProps) {
  const [history, setHistory] = useState<PracticeHistoryEntry[]>([])
  const [mistakes, setMistakes] = useState<MistakeStat[]>([])
  const [lessons, setLessons] = useState<LessonProgressEntry[]>([])
  const [statusMessage, setStatusMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  )
  const [showReview, setShowReview] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const reloadAll = useCallback(() => {
    Promise.all([
      tocarDb.practiceHistory.toArray(),
      tocarDb.mistakeStats.toArray(),
      tocarDb.lessonProgress.toArray(),
    ])
      .then(([h, m, l]) => {
        setHistory(h.sort((a, b) => b.timestamp.localeCompare(a.timestamp)))
        setMistakes(m)
        setLessons(l)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    reloadAll()
  }, [reloadAll])

  const summary = useMemo(
    () => computeProgressSummary(history, lessons, settings),
    [history, lessons, settings],
  )
  const reviewQueue = useMemo(() => buildReviewQueue(mistakes), [mistakes])

  const handleExportJson = async () => {
    try {
      const json = await exportAllDataToJson()
      const stamp = new Date().toISOString().slice(0, 10)
      downloadFile(json, `tocar-backup-${stamp}.json`, 'application/json')
      setStatusMessage({ kind: 'ok', text: 'Backup JSON exportado com sucesso.' })
    } catch {
      setStatusMessage({ kind: 'err', text: 'Erro ao exportar o backup JSON.' })
    }
  }

  const handleImportJsonFile = async (file: File) => {
    try {
      const text = await file.text()
      const res = await restoreAllDataFromJson(text)
      if (!res.ok) {
        setStatusMessage({ kind: 'err', text: res.errorPt })
        return
      }
      reloadAll()
      onSettingsReload()
      setStatusMessage({
        kind: 'ok',
        text: `Backup restaurado: ${res.restoredCounts.history} sessões, ${res.restoredCounts.lessons} lições, ${res.restoredCounts.songs} músicas importadas.`,
      })
    } catch {
      setStatusMessage({ kind: 'err', text: 'Falha ao ler o arquivo selecionado.' })
    }
  }

  const buildMarkdown = () =>
    generateObsidianMarkdown({
      settings,
      history,
      mistakes,
      lessons,
    })

  const handleExportObsidian = () => {
    const md = buildMarkdown()
    const stamp = new Date().toISOString().slice(0, 10)
    downloadFile(md, `tocar-historico-${stamp}.md`, 'text/markdown;charset=utf-8')
    setStatusMessage({
      kind: 'ok',
      text: 'Histórico exportado em Markdown com frontmatter YAML (pronto para Obsidian).',
    })
  }

  const handleCopyObsidian = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdown())
      setStatusMessage({
        kind: 'ok',
        text: 'Markdown (Obsidian) copiado para a área de transferência.',
      })
    } catch {
      setStatusMessage({
        kind: 'err',
        text: 'Não foi possível copiar automaticamente. Use o botão de baixar Markdown.',
      })
    }
  }

  return (
    <div className="space-y-5">
      {/* Meta diária e estatísticas */}
      <section className="studio-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Target className="h-5 w-5 text-(--accent)" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-(--ink)">Meta Diária & Progresso</h2>
              <p className="text-xs text-(--ink-muted)">
                Salvo 100% offline no IndexedDB do seu aparelho.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-(--ink-muted)">Meta:</span>
            {GOAL_OPTIONS.map((min) => {
              const active = settings.dailyGoalMinutes === min
              return (
                <button
                  key={min}
                  type="button"
                  onClick={() => onChangeDailyGoal(min)}
                  className="rounded-lg px-2.5 py-1 font-mono text-xs font-semibold"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--surface-elevated)',
                    color: active ? 'var(--accent-ink)' : 'var(--ink-muted)',
                  }}
                >
                  {min}m
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="flex justify-between text-xs text-(--ink-muted)">
            <span>
              Hoje:{' '}
              <strong className="font-mono text-(--ink) tabular-nums">
                {summary.todayMinutes} / {summary.dailyGoalMinutes} min
              </strong>
            </span>
            <span className="font-mono font-semibold text-(--accent) tabular-nums">
              {summary.dailyGoalPct}%
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-(--meter-track)">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${summary.dailyGoalPct}%`,
                backgroundColor: summary.dailyGoalReached ? 'var(--ok)' : 'var(--accent)',
              }}
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="studio-subpanel rounded-xl p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-(--ink-muted)">
              <Flame className="h-3.5 w-3.5 text-(--accent)" aria-hidden="true" />
              Sequência
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-(--ink) tabular-nums">
              {summary.streakDays}d
            </div>
          </div>
          <div className="studio-subpanel rounded-xl p-3.5">
            <div className="text-xs text-(--ink-muted)">Sessões / Tempo</div>
            <div className="mt-1 font-mono text-2xl font-bold text-(--ink) tabular-nums">
              {summary.totalSessions} · {summary.totalMinutes}m
            </div>
          </div>
          <div className="studio-subpanel rounded-xl p-3.5">
            <div className="text-xs text-(--ink-muted)">Gaita em Dó</div>
            <div className="mt-1 font-mono text-2xl font-bold text-(--blow) tabular-nums">
              {summary.harmonicaCompleted}/{summary.harmonicaTotal}
            </div>
          </div>
          <div className="studio-subpanel rounded-xl p-3.5">
            <div className="text-xs text-(--ink-muted)">Violão Nylon</div>
            <div className="mt-1 font-mono text-2xl font-bold text-(--ok) tabular-nums">
              {summary.guitarCompleted}/{summary.guitarTotal}
            </div>
          </div>
        </div>
      </section>

      {/* Fila determinística de revisão automática */}
      <section className="studio-panel space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-(--ink)">
              Revisão Automática (o que você mais erra)
            </h3>
            <p className="text-xs text-(--ink-muted)">
              Fila determinística ordenada por número de erros e recência — sem IA.
            </p>
          </div>
          {reviewQueue.length > 0 && (
            <button
              type="button"
              onClick={() => setShowReview(true)}
              className="tap-target inline-flex items-center gap-1.5 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink)"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Iniciar revisão ({reviewQueue.length})
            </button>
          )}
        </div>

        {reviewQueue.length === 0 ? (
          <p className="rounded-xl bg-(--surface-elevated) px-4 py-3 text-sm text-(--ink-muted)">
            Nenhum erro pendente ainda. Conforme você fizer provas nas lições, os furos, bends
            ou acordes que precisarem de reforço aparecerão aqui automaticamente.
          </p>
        ) : (
          <ul className="divide-y divide-(--border) rounded-xl border border-(--border) bg-(--surface-elevated)">
            {reviewQueue.slice(0, 10).map((item) => (
              <li
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-(--surface) px-2 py-0.5 text-[11px] font-medium text-(--ink-muted)">
                    {item.instrument === 'harmonica' ? 'Gaita' : 'Violão'}
                  </span>
                  <span className="font-medium text-(--ink)">{item.label}</span>
                </div>
                <span className="font-mono text-xs font-semibold text-(--err) tabular-nums">
                  {item.errorCount} {item.errorCount === 1 ? 'erro' : 'erros'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Backup JSON & Exportação Obsidian */}
      <section className="studio-panel space-y-4 rounded-2xl p-5 sm:p-6">
        <div>
          <h3 className="text-base font-semibold text-(--ink)">
            Backup JSON & Exportação Obsidian
          </h3>
          <p className="text-xs text-(--ink-muted)">
            Exporte ou restaure todos os seus dados offline em JSON, ou gere o histórico em
            Markdown com frontmatter YAML pronto para o Obsidian.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            id="btn-export-json"
            type="button"
            onClick={() => {
              void handleExportJson()
            }}
            className="tap-target inline-flex items-center justify-center gap-2 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 text-sm font-medium text-(--ink) hover:bg-(--surface-hover)"
          >
            <Download className="h-4 w-4 text-(--accent)" aria-hidden="true" />
            Backup JSON
          </button>

          <button
            id="btn-restore-json"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="tap-target inline-flex items-center justify-center gap-2 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 text-sm font-medium text-(--ink) hover:bg-(--surface-hover)"
          >
            <Upload className="h-4 w-4 text-(--blow)" aria-hidden="true" />
            Restaurar JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleImportJsonFile(file)
              e.target.value = ''
            }}
          />

          <button
            id="btn-export-obsidian"
            type="button"
            onClick={handleExportObsidian}
            className="tap-target inline-flex items-center justify-center gap-2 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 text-sm font-medium text-(--ink) hover:bg-(--surface-hover)"
          >
            <FileText className="h-4 w-4 text-(--ok)" aria-hidden="true" />
            Markdown Obsidian
          </button>

          <button
            type="button"
            onClick={() => {
              void handleCopyObsidian()
            }}
            className="tap-target inline-flex items-center justify-center gap-2 rounded-xl border border-(--border) bg-(--surface-elevated) px-3 text-sm font-medium text-(--ink-muted) hover:text-(--ink)"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copiar Markdown
          </button>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="rounded-xl px-4 py-2.5 text-sm font-medium"
            style={{
              backgroundColor:
                statusMessage.kind === 'ok' ? 'var(--ok-soft)' : 'var(--err-soft)',
              color: statusMessage.kind === 'ok' ? 'var(--ok)' : 'var(--err)',
            }}
          >
            {statusMessage.text}
          </div>
        )}
      </section>

      {/* Histórico completo */}
      <section className="studio-panel space-y-3 rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-(--ink)">Histórico de Prática</h3>
          <button
            type="button"
            onClick={reloadAll}
            className="inline-flex items-center gap-1 text-xs font-medium text-(--ink-muted) hover:text-(--ink)"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Atualizar
          </button>
        </div>

        {history.length === 0 ? (
          <p className="text-sm text-(--ink-muted)">
            Nenhuma sessão registrada ainda. Conclua uma lição, música ou revisão para começar seu
            histórico.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-(--border) text-xs text-(--ink-subtle)">
                  <th className="py-2 pr-3 font-medium">Data</th>
                  <th className="py-2 pr-3 font-medium">Instrumento</th>
                  <th className="py-2 pr-3 font-medium">Atividade</th>
                  <th className="py-2 pr-3 font-medium">Duração</th>
                  <th className="py-2 font-medium text-right">Precisão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--border)">
                {history.slice(0, 40).map((entry, i) => (
                  <tr key={entry.id ?? i}>
                    <td className="py-2.5 pr-3 font-mono text-xs text-(--ink-muted) whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-(--ink-muted)">
                      {entry.instrument === 'harmonica' ? 'Gaita' : 'Violão'}
                    </td>
                    <td className="py-2.5 pr-3 text-(--ink)">{entry.label}</td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-(--ink-muted) tabular-nums whitespace-nowrap">
                      {entry.durationSec >= 60
                        ? `${Math.floor(entry.durationSec / 60)}m ${entry.durationSec % 60}s`
                        : `${entry.durationSec}s`}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                      {typeof entry.accuracyPct === 'number' ? `${entry.accuracyPct}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showReview && (
        <ReviewSessionModal
          items={reviewQueue}
          strictness={strictness}
          noiseGateThresholdRms={settings.noiseGateThresholdRms}
          onCalibrated={onCalibrated}
          onClose={() => setShowReview(false)}
          onUpdated={reloadAll}
        />
      )}
    </div>
  )
}
