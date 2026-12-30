import type { CalibrationResult, EnvironmentNoiseClass } from './types.ts'

export const DEFAULT_CALIBRATION_DURATION_MS = 2500
export const MIN_GATE_THRESHOLD_RMS = 0.006
export const MAX_GATE_THRESHOLD_RMS = 0.12

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = (sorted.length - 1) * p
  const lower = Math.floor(idx)
  const upper = Math.ceil(idx)
  if (lower === upper) return sorted[lower]
  const frac = idx - lower
  return sorted[lower] * (1 - frac) + sorted[upper] * frac
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export function classifyNoiseEnvironment(noiseFloorRms: number): {
  classification: EnvironmentNoiseClass
  classificationLabelPt: string
  recommendationPt: string
} {
  if (noiseFloorRms < 0.008) {
    return {
      classification: 'quiet',
      classificationLabelPt: 'Silencioso',
      recommendationPt: 'Ambiente ótimo para captar notas graves do violão e bends suaves.',
    }
  }
  if (noiseFloorRms <= 0.025) {
    return {
      classification: 'moderate',
      classificationLabelPt: 'Moderado',
      recommendationPt:
        'Aproxime o microfone do instrumento para manter boa leitura sem disparar o gate.',
    }
  }
  return {
    classification: 'noisy',
    classificationLabelPt: 'Ruidoso',
    recommendationPt:
      'Há bastante ruído de fundo. Tente um local mais silencioso ou toque um pouco mais perto do microfone.',
  }
}

export function computeCalibrationFromSamples(
  rmsSamples: readonly number[],
  durationMs: number,
  nowIso = new Date().toISOString(),
): CalibrationResult {
  const valid = rmsSamples.filter((v) => Number.isFinite(v) && v >= 0)
  const sorted = [...valid].sort((a, b) => a - b)

  const noiseFloorRms = sorted.length > 0 ? percentile(sorted, 0.5) : 0.004
  const p90Rms = sorted.length > 0 ? percentile(sorted, 0.9) : noiseFloorRms
  const noiseGateThresholdRms = clamp(
    p90Rms * 2.5 + 0.003,
    MIN_GATE_THRESHOLD_RMS,
    MAX_GATE_THRESHOLD_RMS,
  )

  const info = classifyNoiseEnvironment(noiseFloorRms)

  return {
    noiseFloorRms: Number(noiseFloorRms.toFixed(5)),
    p90Rms: Number(p90Rms.toFixed(5)),
    noiseGateThresholdRms: Number(noiseGateThresholdRms.toFixed(5)),
    sampleCount: valid.length,
    durationMs,
    classification: info.classification,
    classificationLabelPt: info.classificationLabelPt,
    recommendationPt: info.recommendationPt,
    calibratedAt: nowIso,
  }
}

export class NoiseCalibrator {
  private samples: number[] = []
  private startedAtMs: number | null = null
  private readonly durationMs: number

  constructor(durationMs = DEFAULT_CALIBRATION_DURATION_MS) {
    this.durationMs = durationMs
  }

  start(timestampMs: number): void {
    this.samples = []
    this.startedAtMs = timestampMs
  }

  reset(): void {
    this.samples = []
    this.startedAtMs = null
  }

  isRunning(): boolean {
    return this.startedAtMs !== null
  }

  addSample(rms: number, timestampMs: number): {
    progress: number
    done: boolean
    result: CalibrationResult | null
  } {
    if (this.startedAtMs === null) {
      this.start(timestampMs)
    }
    this.samples.push(rms)
    const elapsed = Math.max(0, timestampMs - (this.startedAtMs ?? timestampMs))
    const progress = clamp(elapsed / this.durationMs, 0, 1)

    if (elapsed >= this.durationMs) {
      const result = computeCalibrationFromSamples(this.samples, elapsed)
      this.reset()
      return { progress: 1, done: true, result }
    }
    return { progress, done: false, result: null }
  }
}
