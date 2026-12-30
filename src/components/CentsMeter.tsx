import { formatCents } from '../music/notes.ts'

interface CentsMeterProps {
  cents: number | null
  toleranceCents: number
  isActive: boolean
  stability: number
  isStable: boolean
  clarity: number
  frequencyHz: number | null
}

export function CentsMeter({
  cents,
  toleranceCents,
  isActive,
  stability,
  isStable,
  clarity,
  frequencyHz,
}: CentsMeterProps) {
  const clamped = cents !== null ? Math.max(-50, Math.min(50, cents)) : 0
  const needlePct = ((clamped + 50) / 100) * 100
  const tolClamped = Math.min(50, toleranceCents)
  const zoneLeftPct = 50 - tolClamped
  const zoneWidthPct = tolClamped * 2
  const inTune = isActive && cents !== null && Math.abs(cents) <= toleranceCents

  const needleColor = !isActive
    ? 'var(--ink-subtle)'
    : inTune
      ? 'var(--ok)'
      : 'var(--err)'

  const stabilityPct = Math.round(Math.max(0, Math.min(1, stability)) * 100)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-3">
          <span
            className="font-mono text-2xl font-semibold tabular-nums sm:text-3xl"
            style={{ color: isActive ? needleColor : 'var(--ink-subtle)' }}
          >
            {isActive && cents !== null ? formatCents(cents) : '—'}
          </span>
          <span className="text-sm text-(--ink-muted)">
            {isActive && frequencyHz !== null ? (
              <span className="font-mono tabular-nums">{frequencyHz.toFixed(1)} Hz</span>
            ) : (
              'Desvio em cents'
            )}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-medium text-(--ink-muted)">
          <span className="font-mono tabular-nums">
            Tolerância: ±{toleranceCents}c
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 ${
              !isActive
                ? 'bg-(--surface-elevated) text-(--ink-subtle)'
                : isStable
                  ? 'bg-(--ok-soft) text-(--ok)'
                  : 'bg-(--warn-soft) text-(--warn)'
            }`}
          >
            {!isActive ? 'Parado' : isStable ? 'Estável' : 'Estabilizando'}
          </span>
        </div>
      </div>

      {/* Trilha principal de -50 a +50 cents */}
      <div
        className="relative h-12 overflow-hidden rounded-xl border border-(--border)"
        style={{ backgroundColor: 'var(--meter-track)' }}
        role="meter"
        aria-label="Desvio de afinação em cents"
        aria-valuemin={-50}
        aria-valuemax={50}
        aria-valuenow={isActive && cents !== null ? clamped : 0}
      >
        {/* Faixa de tolerância dinâmica (verde) */}
        <div
          className="absolute inset-y-0 transition-all duration-150"
          style={{
            left: `${zoneLeftPct}%`,
            width: `${zoneWidthPct}%`,
            backgroundColor: 'var(--ok-soft)',
            borderLeft: '1px solid var(--ok)',
            borderRight: '1px solid var(--ok)',
            opacity: 0.85,
          }}
        />

        {/* Marcações de escala */}
        {[-40, -30, -20, -10, 0, 10, 20, 30, 40].map((tick) => (
          <div
            key={tick}
            className="absolute top-0 bottom-0 w-px -translate-x-1/2"
            style={{
              left: `${tick + 50}%`,
              backgroundColor: tick === 0 ? 'var(--ok)' : 'var(--border-strong)',
              opacity: tick === 0 ? 0.9 : 0.45,
              top: tick === 0 ? 0 : tick % 20 === 0 ? '25%' : '40%',
              bottom: tick === 0 ? 0 : tick % 20 === 0 ? '25%' : '40%',
            }}
          />
        ))}

        {/* Agulha indicadora */}
        <div
          className="absolute top-1 bottom-1 w-2 -translate-x-1/2 rounded-full transition-all duration-75"
          style={{
            left: `${needlePct}%`,
            backgroundColor: needleColor,
            opacity: isActive ? 1 : 0.25,
          }}
        />
      </div>

      <div className="flex justify-between font-mono text-xs text-(--ink-subtle) tabular-nums">
        <span>-50c baixo</span>
        <span>0</span>
        <span>+50c alto</span>
      </div>

      {/* Barra compacta de estabilidade e clareza */}
      <div className="grid grid-cols-2 gap-4 pt-1">
        <div>
          <div className="mb-1 flex justify-between text-xs text-(--ink-muted)">
            <span>Estabilidade</span>
            <span className="font-mono tabular-nums">{isActive ? `${stabilityPct}%` : '—'}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-(--meter-track)">
            <div
              className="h-full rounded-full transition-all duration-100"
              style={{
                width: isActive ? `${stabilityPct}%` : '0%',
                backgroundColor: isStable ? 'var(--ok)' : 'var(--accent)',
              }}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex justify-between text-xs text-(--ink-muted)">
            <span>Clareza MPM</span>
            <span className="font-mono tabular-nums">
              {isActive ? `${Math.round(clarity * 100)}%` : '—'}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-(--meter-track)">
            <div
              className="h-full rounded-full transition-all duration-100"
              style={{
                width: isActive ? `${Math.round(clarity * 100)}%` : '0%',
                backgroundColor: 'var(--blow)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
