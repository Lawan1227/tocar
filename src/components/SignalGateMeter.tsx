import { SlidersHorizontal } from 'lucide-react'
import { classifyNoiseEnvironment } from '../audio/noiseCalibration.ts'
import type { CalibrationResult } from '../audio/types.ts'

interface SignalGateMeterProps {
  liveRms: number
  liveDbfs: number
  noiseFloorRms: number
  noiseGateThresholdRms: number
  calibratedAt: string | null
  isCalibrating: boolean
  calibrationProgress: number
  lastCalibration: CalibrationResult | null
  onCalibrate: () => void
}

function rmsToMeterPct(rms: number): number {
  const db = rms <= 1e-5 ? -60 : 20 * Math.log10(rms)
  return Math.max(0, Math.min(100, ((db + 60) / 60) * 100))
}

export function SignalGateMeter({
  liveRms,
  liveDbfs,
  noiseFloorRms,
  noiseGateThresholdRms,
  calibratedAt,
  isCalibrating,
  calibrationProgress,
  lastCalibration,
  onCalibrate,
}: SignalGateMeterProps) {
  const levelPct = rmsToMeterPct(liveRms)
  const gatePct = rmsToMeterPct(noiseGateThresholdRms)
  const envInfo = lastCalibration ?? {
    ...classifyNoiseEnvironment(noiseFloorRms),
  }
  const aboveGate = liveRms >= noiseGateThresholdRms

  return (
    <section className="studio-panel rounded-2xl p-4 sm:p-5" aria-label="Gate de ruído e calibração">
      <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-(--ink)">Nível e Ruído Ambiente</h2>
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                envInfo.classification === 'quiet'
                  ? 'bg-(--ok-soft) text-(--ok)'
                  : envInfo.classification === 'moderate'
                    ? 'bg-(--warn-soft) text-(--warn)'
                    : 'bg-(--err-soft) text-(--err)'
              }`}
            >
              {envInfo.classificationLabelPt}
            </span>
          </div>
          <p className="text-xs text-(--ink-muted)">
            {calibratedAt
              ? envInfo.recommendationPt
              : 'Faça uma medição rápida de 2,5s em silêncio para ajustar o gate ao seu ambiente.'}
          </p>
        </div>

        <button
          id="btn-calibrate-noise"
          type="button"
          onClick={onCalibrate}
          disabled={isCalibrating}
          className="tap-target inline-flex shrink-0 items-center gap-2 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3.5 text-sm font-medium text-(--ink) transition-colors hover:bg-(--surface-hover) disabled:cursor-wait disabled:opacity-75"
        >
          <SlidersHorizontal className="h-4 w-4 text-(--accent)" aria-hidden="true" />
          {isCalibrating
            ? `Calibrando… ${Math.round(calibrationProgress * 100)}%`
            : 'Calibrar Ruído (2,5s)'}
        </button>
      </div>

      {/* Barra RMS com marcador vertical do gate */}
      <div className="mt-3 space-y-1.5">
        <div
          className="relative h-4 overflow-hidden rounded-lg border border-(--border)"
          style={{ backgroundColor: 'var(--meter-track)' }}
        >
          {isCalibrating ? (
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${Math.round(calibrationProgress * 100)}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          ) : (
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${levelPct}%`,
                backgroundColor: aboveGate ? 'var(--ok)' : 'var(--ink-subtle)',
              }}
            />
          )}

          {/* Marcador do limiar do gate */}
          {!isCalibrating && (
            <div
              className="absolute inset-y-0 w-0.5 -translate-x-1/2"
              style={{ left: `${gatePct}%`, backgroundColor: 'var(--accent)' }}
              title={`Gate: ${noiseGateThresholdRms.toFixed(4)} RMS`}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-(--ink-subtle) tabular-nums">
          <span>Entrada: {liveDbfs > -119 ? `${liveDbfs.toFixed(1)} dB` : '-∞ dB'}</span>
          <span>
            Piso: {noiseFloorRms.toFixed(4)} · Gate: {noiseGateThresholdRms.toFixed(4)} RMS
          </span>
        </div>
      </div>
    </section>
  )
}
