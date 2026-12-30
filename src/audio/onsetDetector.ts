import { computeMagnitudeSpectrum, computeRms } from './fft.ts'
import { getStrictnessConfig } from './strictness.ts'
import type {
  OnsetEvent,
  OnsetTimingEvaluation,
  StrictnessLevel,
} from './types.ts'

export interface OnsetDetectorOptions {
  fftSize?: number
  refractoryMs?: number
  thresholdMultiplier?: number
  minFluxThreshold?: number
  minRmsRatio?: number
  historySize?: number
  noiseGateThresholdRms?: number
}

export class OnsetDetector {
  private prevMagnitudes: Float32Array | null = null
  private prevRms = 0
  private fluxHistory: number[] = []
  private lastOnsetMs = -Infinity

  private readonly fftSize: number
  private readonly refractoryMs: number
  private readonly thresholdMultiplier: number
  private readonly minFluxThreshold: number
  private readonly minRmsRatio: number
  private readonly historySize: number
  private noiseGateThresholdRms: number

  constructor(options: OnsetDetectorOptions = {}) {
    this.fftSize = options.fftSize ?? 2048
    this.refractoryMs = options.refractoryMs ?? 90
    this.thresholdMultiplier = options.thresholdMultiplier ?? 2.2
    this.minFluxThreshold = options.minFluxThreshold ?? 0.08
    this.minRmsRatio = options.minRmsRatio ?? 1.45
    this.historySize = options.historySize ?? 20
    this.noiseGateThresholdRms = options.noiseGateThresholdRms ?? 0.012
  }

  setNoiseGate(thresholdRms: number): void {
    this.noiseGateThresholdRms = Math.max(0.002, thresholdRms)
  }

  reset(): void {
    this.prevMagnitudes = null
    this.prevRms = 0
    this.fluxHistory = []
    this.lastOnsetMs = -Infinity
  }

  processFrame(samples: Float32Array, timestampMs: number): OnsetEvent | null {
    const windowSlice =
      samples.length === this.fftSize
        ? samples
        : samples.length > this.fftSize
          ? samples.subarray(samples.length - this.fftSize)
          : null

    if (!windowSlice) return null

    const rms = computeRms(windowSlice)
    const magnitudes = computeMagnitudeSpectrum(windowSlice, true)

    let flux = 0
    if (this.prevMagnitudes && this.prevMagnitudes.length === magnitudes.length) {
      // Fluxo espectral retificado (half-wave rectified spectral flux)
      for (let i = 1; i < magnitudes.length; i++) {
        const diff = magnitudes[i] - this.prevMagnitudes[i]
        if (diff > 0) {
          flux += diff
        }
      }
      // Normaliza pelo número de bins para manter escala independente do tamanho da FFT
      flux = flux / Math.sqrt(magnitudes.length)
    }

    // Incremento de energia log-RMS (ajuda ataques suaves de nylon e cordas graves)
    const logRmsDelta = Math.max(
      0,
      Math.log1p(rms * 40) - Math.log1p(this.prevRms * 40),
    )
    const combinedStrength = flux * 1.15 + logRmsDelta * 0.55

    // Limiar adaptativo usando média e desvio padrão do histórico anterior ao frame atual
    const histLen = this.fluxHistory.length
    let mean = 0
    let std = 0
    if (histLen > 0) {
      for (let i = 0; i < histLen; i++) mean += this.fluxHistory[i]
      mean /= histLen
      let varSum = 0
      for (let i = 0; i < histLen; i++) {
        const d = this.fluxHistory[i] - mean
        varSum += d * d
      }
      std = Math.sqrt(varSum / histLen)
    }
    const adaptiveThreshold = Math.max(
      this.minFluxThreshold,
      mean + this.thresholdMultiplier * std,
    )

    const aboveGate = rms >= this.noiseGateThresholdRms * this.minRmsRatio
    const rmsJump =
      rms > this.prevRms * 1.18 ||
      (this.prevRms < this.noiseGateThresholdRms && rms >= this.noiseGateThresholdRms * 1.25)
    const outsideRefractory = timestampMs - this.lastOnsetMs >= this.refractoryMs

    let detected: OnsetEvent | null = null
    if (
      this.prevMagnitudes !== null &&
      aboveGate &&
      outsideRefractory &&
      combinedStrength >= adaptiveThreshold &&
      (rmsJump || flux >= adaptiveThreshold * 0.9)
    ) {
      this.lastOnsetMs = timestampMs
      detected = {
        timestampMs,
        strength: Number(combinedStrength.toFixed(4)),
        rms: Number(rms.toFixed(5)),
        flux: Number(flux.toFixed(4)),
      }
    }

    // Atualiza histórico com teto para que um único pico gigante não cegue o próximo ataque
    const cappedForHistory = detected
      ? Math.min(combinedStrength, adaptiveThreshold * 0.65)
      : combinedStrength
    this.fluxHistory.push(cappedForHistory)
    if (this.fluxHistory.length > this.historySize) {
      this.fluxHistory.shift()
    }

    this.prevMagnitudes = magnitudes
    this.prevRms = rms
    return detected
  }
}

export function evaluateOnsetTiming(
  detectedMs: number,
  expectedMs: number,
  strictness: StrictnessLevel,
): OnsetTimingEvaluation {
  const cfg = getStrictnessConfig(strictness)
  const offsetMs = Math.round(detectedMs - expectedMs)
  const withinWindow = Math.abs(offsetMs) <= cfg.rhythmWindowMs
  if (withinWindow) {
    return {
      status: 'on_time',
      offsetMs,
      withinWindow: true,
      windowMs: cfg.rhythmWindowMs,
    }
  }
  return {
    status: offsetMs < 0 ? 'early' : 'late',
    offsetMs,
    withinWindow: false,
    windowMs: cfg.rhythmWindowMs,
  }
}
