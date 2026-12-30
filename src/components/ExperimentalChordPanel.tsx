import { AlertTriangle } from 'lucide-react'
import type { ChordDetectionResult } from '../audio/types.ts'
import { CHROMATIC_INTL } from '../music/notes.ts'

interface ExperimentalChordPanelProps {
  result: ChordDetectionResult | null
  isRunning: boolean
}

export function ExperimentalChordPanel({ result, isRunning }: ExperimentalChordPanelProps) {
  const chroma = result?.chroma ?? Array.from({ length: 12 }, () => 0)
  const confidencePct = Math.round((result?.confidence ?? 0) * 100)

  return (
    <div className="space-y-4">
      {/* Aviso fixo de modo experimental */}
      <div
        className="flex items-start gap-3 rounded-xl border px-4 py-3"
        style={{
          backgroundColor: 'var(--warn-soft)',
          borderColor: 'var(--warn)',
        }}
        role="note"
      >
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-(--warn)"
          aria-hidden="true"
        />
        <div className="text-sm">
          <p className="font-semibold text-(--warn)">
            Modo experimental · Chromagrama FFT
          </p>
          <p className="mt-0.5 text-(--ink)">
            O reconhecimento de acorde inteiro pode confundir harmônicos do violão de nylon em
            ambientes com ruído. Para conferência confiável, use o modo{' '}
            <strong>Acorde Corda por Corda</strong>.
          </p>
        </div>
      </div>

      {/* Resultado principal + confiança */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="studio-subpanel flex flex-col justify-between rounded-xl p-4">
          <span className="text-xs font-medium text-(--ink-muted)">Acorde estimado</span>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="font-mono text-4xl font-bold text-(--ink)">
              {result?.bestMatch ? result.bestMatch.name : '—'}
            </span>
            <span className="text-sm text-(--ink-muted)">
              {result?.bestMatch
                ? result.bestMatch.fullNamePt
                : isRunning
                  ? 'Toque todas as cordas'
                  : 'Ative o microfone'}
            </span>
          </div>
          {result?.secondMatch && result.bestMatch && (
            <p className="mt-2 text-xs text-(--ink-subtle)">
              2º candidato: <span className="font-mono">{result.secondMatch.name}</span>
            </p>
          )}
        </div>

        <div className="studio-subpanel flex flex-col justify-between rounded-xl p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-(--ink-muted)">Nível de confiança</span>
            <span
              className="font-mono text-xl font-bold tabular-nums"
              style={{
                color:
                  !result || result.isUncertain ? 'var(--warn)' : 'var(--ok)',
              }}
            >
              {result ? `${confidencePct}%` : '—'}
            </span>
          </div>
          <div className="my-3 h-3 overflow-hidden rounded-full bg-(--meter-track)">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${confidencePct}%`,
                backgroundColor:
                  !result || result.isUncertain ? 'var(--warn)' : 'var(--ok)',
              }}
            />
          </div>
          <p className="text-xs text-(--ink-muted)">
            {result?.warningPt ??
              (result
                ? 'Confiança razoável para o acorde detectado neste quadro.'
                : 'Aguardando captura de áudio.')}
          </p>
        </div>
      </div>

      {/* Gráfico de 12 classes de altura (Chromagrama) */}
      <div>
        <div className="mb-2 flex items-center justify-between text-xs text-(--ink-muted)">
          <span>Energia por nota (Chromagrama 12 bins)</span>
          <span className="font-mono">75 Hz – 2200 Hz</span>
        </div>
        <div className="grid grid-cols-12 items-end gap-1.5 rounded-xl border border-(--border) bg-(--bg) p-3">
          {CHROMATIC_INTL.map((label, idx) => {
            const val = Math.max(0, Math.min(1, chroma[idx] ?? 0))
            const heightPct = Math.max(6, Math.round(val * 100))
            return (
              <div key={label} className="flex flex-col items-center gap-1.5">
                <div className="flex h-24 w-full items-end">
                  <div
                    className="w-full rounded-t-md transition-all duration-100"
                    style={{
                      height: `${heightPct}%`,
                      backgroundColor:
                        val > 0.38 ? 'var(--accent)' : val > 0.18 ? 'var(--blow)' : 'var(--border-strong)',
                    }}
                  />
                </div>
                <span className="font-mono text-[11px] font-medium text-(--ink-muted)">
                  {label}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
