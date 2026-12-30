import { Activity } from 'lucide-react'
import type { OnsetEvent } from '../audio/types.ts'

interface OnsetPulseBarProps {
  lastOnset: OnsetEvent | null
  onsetCount: number
  estimatedBpm: number | null
  rhythmWindowMs: number
}

export function OnsetPulseBar({
  lastOnset,
  onsetCount,
  estimatedBpm,
  rhythmWindowMs,
}: OnsetPulseBarProps) {
  return (
    <section
      className="studio-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5"
      aria-label="Detecção rítmica de ataques"
    >
      <div className="flex items-center gap-3">
        <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-(--surface-elevated)">
          {lastOnset && (
            <span
              key={onsetCount}
              className="onset-flash pointer-events-none absolute inset-0 rounded-xl border-2 border-(--accent)"
              aria-hidden="true"
            />
          )}
          <Activity
            className="h-4 w-4"
            style={{ color: lastOnset ? 'var(--accent)' : 'var(--ink-subtle)' }}
            aria-hidden="true"
          />
        </div>
        <div>
          <p className="text-sm font-medium text-(--ink)">Detecção de ataques (onsets)</p>
          <p className="text-xs text-(--ink-muted)">
            Janela de ritmo atual: ±{rhythmWindowMs} ms
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4 font-mono text-sm tabular-nums">
        <div className="text-right">
          <div className="text-xs text-(--ink-subtle)">Ataques</div>
          <div className="font-semibold text-(--ink)">{onsetCount}</div>
        </div>
        <div className="text-right">
          <div className="text-xs text-(--ink-subtle)">Pulso est.</div>
          <div className="font-semibold text-(--accent)">
            {estimatedBpm ? `${estimatedBpm} BPM` : '—'}
          </div>
        </div>
      </div>
    </section>
  )
}
