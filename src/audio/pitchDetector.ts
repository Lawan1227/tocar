import { PitchDetector } from 'pitchy'
import {
  resolveHarmonicaNote,
  type HarmonicaContext,
  type HarmonicaResolution,
} from '../music/harmonica.ts'
import { frequencyToMidi, frequencyToNoteInfo, midiToFrequency } from '../music/notes.ts'
import {
  computeMagnitudeSpectrum,
  computeRms,
  getSpectralMagnitudeAtFrequency,
  isPowerOfTwo,
  removeDcOffsetAndHighPass,
  rmsToDbfs,
} from './fft.ts'
import { getStrictnessConfig } from './strictness.ts'
import type { InstrumentMode, PitchFrameResult, StrictnessLevel } from './types.ts'

export type DetectionRangeMode = InstrumentMode | 'all'

export interface PitchTrackerOptions {
  bufferSize?: number
  mode?: DetectionRangeMode
  strictness?: StrictnessLevel
  noiseGateThresholdRms?: number
  harmonicaContext?: HarmonicaContext
}

interface RangeConfig {
  minHz: number
  maxHz: number
  highPassHz: number
}

function getRangeConfig(mode: DetectionRangeMode): RangeConfig {
  if (mode === 'guitar') {
    return { minHz: 70, maxHz: 1500, highPassHz: 55 }
  }
  if (mode === 'harmonica') {
    return { minHz: 240, maxHz: 2350, highPassHz: 180 }
  }
  return { minHz: 70, maxHz: 2350, highPassHz: 55 }
}

function medianOf(values: readonly number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  if (sorted.length % 2 === 1) return sorted[mid]
  return (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Calcula NSDF normalizada em um único lag com pequena janela de busca local
 * e interpolação parabólica para refinar a frequência sub-harmônica.
 */
function findLocalNsdfPeak(
  samples: Float32Array,
  sampleRate: number,
  expectedFreqHz: number,
  searchRatio = 0.04,
): { freqHz: number; nsdf: number } | null {
  const n = samples.length
  const expectedLag = sampleRate / expectedFreqHz
  const minLag = Math.max(4, Math.floor(expectedLag * (1 - searchRatio)))
  const maxLag = Math.min(Math.floor(n * 0.6), Math.ceil(expectedLag * (1 + searchRatio)))
  if (minLag >= maxLag) return null

  const computeNsdfAtLag = (lag: number): number => {
    const limit = n - lag
    let acf = 0
    let energy = 0
    for (let i = 0; i < limit; i++) {
      const a = samples[i]
      const b = samples[i + lag]
      acf += a * b
      energy += a * a + b * b
    }
    return energy > 1e-12 ? (2 * acf) / energy : 0
  }

  let bestLag = minLag
  let bestVal = -Infinity
  for (let lag = minLag; lag <= maxLag; lag++) {
    const val = computeNsdfAtLag(lag)
    if (val > bestVal) {
      bestVal = val
      bestLag = lag
    }
  }

  let refinedLag = bestLag
  if (bestLag > minLag && bestLag < maxLag) {
    const y0 = computeNsdfAtLag(bestLag - 1)
    const y1 = bestVal
    const y2 = computeNsdfAtLag(bestLag + 1)
    const denom = 2 * (y0 - 2 * y1 + y2)
    if (Math.abs(denom) > 1e-9) {
      const shift = (y0 - y2) / denom
      if (Math.abs(shift) <= 1) {
        refinedLag = bestLag + shift
      }
    }
  }

  return {
    freqHz: sampleRate / refinedLag,
    nsdf: bestVal,
  }
}

export class PitchTracker {
  private readonly bufferSize: number
  private readonly detector: PitchDetector<Float32Array>
  private readonly filteredBuffer: Float32Array

  private mode: DetectionRangeMode
  private strictness: StrictnessLevel
  private noiseGateThresholdRms: number
  private harmonicaContext: HarmonicaContext

  private recentMidis: number[] = []
  private smoothedMidi: number | null = null
  private belowGateStreak = 0
  private lastActiveAtMs: number | null = null
  private holdStartMs: number | null = null
  private holdMidiAnchor: number | null = null

  private pendingOctaveJumpCount = 0
  private pendingOctaveJumpMidi: number | null = null
  private pendingNoteSwitchCount = 0
  private pendingNoteSwitchMidi: number | null = null

  constructor(options: PitchTrackerOptions = {}) {
    this.bufferSize = options.bufferSize ?? 4096
    this.mode = options.mode ?? 'harmonica'
    this.strictness = options.strictness ?? 'easy'
    this.noiseGateThresholdRms = options.noiseGateThresholdRms ?? 0.012
    this.harmonicaContext = options.harmonicaContext ?? {}

    this.detector = PitchDetector.forFloat32Array(this.bufferSize)
    // Usa limiar um pouco abaixo do preset para permitir validação sub-harmônica e bends ruidosos
    this.detector.clarityThreshold = Math.min(0.84, getStrictnessConfig(this.strictness).clarityThreshold)
    this.detector.minVolumeAbsolute = 0
    this.filteredBuffer = new Float32Array(this.bufferSize)
  }

  setMode(mode: DetectionRangeMode): void {
    if (this.mode !== mode) {
      this.mode = mode
      this.reset()
    }
  }

  setStrictness(strictness: StrictnessLevel): void {
    this.strictness = strictness
    this.detector.clarityThreshold = Math.min(0.84, getStrictnessConfig(strictness).clarityThreshold)
  }

  setNoiseGate(thresholdRms: number): void {
    this.noiseGateThresholdRms = Math.max(0.002, thresholdRms)
  }

  setHarmonicaContext(context: HarmonicaContext): void {
    this.harmonicaContext = context
  }

  reset(): void {
    this.recentMidis = []
    this.smoothedMidi = null
    this.belowGateStreak = 0
    this.lastActiveAtMs = null
    this.holdStartMs = null
    this.holdMidiAnchor = null
    this.pendingOctaveJumpCount = 0
    this.pendingOctaveJumpMidi = null
    this.pendingNoteSwitchCount = 0
    this.pendingNoteSwitchMidi = null
  }

  private trySubHarmonicCorrection(
    filtered: Float32Array,
    sampleRate: number,
    rawHz: number,
    minHz: number,
  ): { correctedHz: number; corrected: boolean } {
    // Atua especificamente em graves de violão/cromático onde o 2º harmônico pode superar a fundamental
    if (this.mode === 'harmonica' || rawHz < 130 || rawHz > 400 || rawHz / 2 < minHz) {
      return { correctedHz: rawHz, corrected: false }
    }
    if (!isPowerOfTwo(filtered.length)) {
      return { correctedHz: rawHz, corrected: false }
    }

    const magnitudes = computeMagnitudeSpectrum(filtered, true)
    const magF = getSpectralMagnitudeAtFrequency(magnitudes, rawHz, sampleRate, filtered.length, 2)
    if (magF <= 1e-6) {
      return { correctedHz: rawHz, corrected: false }
    }

    const halfHz = rawHz / 2
    const magHalf = getSpectralMagnitudeAtFrequency(
      magnitudes,
      halfHz,
      sampleRate,
      filtered.length,
      2,
    )
    // 3º harmônico da fundamental real (= 1.5 * f_detectado) não existe em uma nota pura em f_detectado
    const magThirdHarm = getSpectralMagnitudeAtFrequency(
      magnitudes,
      rawHz * 1.5,
      sampleRate,
      filtered.length,
      2,
    )

    if (magHalf < 0.22 * magF || magThirdHarm < 0.12 * magF) {
      return { correctedHz: rawHz, corrected: false }
    }

    const peakHalf = findLocalNsdfPeak(filtered, sampleRate, halfHz)
    const peakFund = findLocalNsdfPeak(filtered, sampleRate, rawHz)
    if (!peakHalf || !peakFund) {
      return { correctedHz: rawHz, corrected: false }
    }

    if (peakHalf.nsdf >= 0.72 && peakHalf.nsdf >= 0.85 * peakFund.nsdf) {
      return { correctedHz: peakHalf.freqHz, corrected: true }
    }

    return { correctedHz: rawHz, corrected: false }
  }

  private buildInactiveFrame(
    timestampMs: number,
    rms: number,
    reason: PitchFrameResult['reason'],
    rawFrequencyHz: number | null = null,
    clarity = 0,
  ): PitchFrameResult {
    return {
      timestampMs,
      isActive: false,
      reason,
      rms,
      dbfs: rmsToDbfs(rms),
      rawFrequencyHz,
      frequencyHz: null,
      clarity,
      note: null,
      stability: 0,
      isStable: false,
      holdDurationMs: 0,
      harmonica: null,
      subHarmonicCorrected: false,
      octaveJumpSuppressed: false,
    }
  }

  private resetPitchState(): void {
    this.recentMidis = []
    this.smoothedMidi = null
    this.holdStartMs = null
    this.holdMidiAnchor = null
    this.pendingOctaveJumpCount = 0
    this.pendingOctaveJumpMidi = null
    this.pendingNoteSwitchCount = 0
    this.pendingNoteSwitchMidi = null
  }

  processFrame(
    rawBuffer: Float32Array,
    sampleRate: number,
    timestampMs: number,
  ): PitchFrameResult {
    if (rawBuffer.length !== this.bufferSize || sampleRate <= 0) {
      return this.buildInactiveFrame(timestampMs, 0, 'empty_buffer')
    }

    const range = getRangeConfig(this.mode)
    const strictCfg = getStrictnessConfig(this.strictness)

    removeDcOffsetAndHighPass(rawBuffer, sampleRate, range.highPassHz, this.filteredBuffer)
    const rms = computeRms(this.filteredBuffer)

    if (rms < this.noiseGateThresholdRms) {
      this.belowGateStreak += 1
      if (this.belowGateStreak > 2) {
        this.resetPitchState()
      }
      return this.buildInactiveFrame(timestampMs, rms, 'below_gate')
    }
    this.belowGateStreak = 0

    const [pitchyHz, clarity] = this.detector.findPitch(this.filteredBuffer, sampleRate)
    if (!Number.isFinite(pitchyHz) || pitchyHz <= 0 || clarity < strictCfg.clarityThreshold) {
      // Permite decaimento leve se a nota acabou de cair de clareza por 1 frame
      if (this.lastActiveAtMs !== null && timestampMs - this.lastActiveAtMs > 180) {
        this.resetPitchState()
      }
      return this.buildInactiveFrame(
        timestampMs,
        rms,
        'low_clarity',
        pitchyHz > 0 ? pitchyHz : null,
        clarity,
      )
    }

    const { correctedHz, corrected: subHarmonicCorrected } = this.trySubHarmonicCorrection(
      this.filteredBuffer,
      sampleRate,
      pitchyHz,
      range.minHz,
    )

    if (correctedHz < range.minHz || correctedHz > range.maxHz) {
      return this.buildInactiveFrame(timestampMs, rms, 'out_of_range', correctedHz, clarity)
    }

    const rawMidi = frequencyToMidi(correctedHz)
    let acceptedMidi = rawMidi
    let octaveJumpSuppressed = false

    if (this.smoothedMidi !== null) {
      const diffSemitones = rawMidi - this.smoothedMidi
      const absSemitones = Math.abs(diffSemitones)
      const isOctaveJump = Math.abs(absSemitones - 12) <= 0.5

      if (isOctaveJump) {
        // Guarda contra salto de oitava espúrio: exige 3 frames consecutivos
        if (
          this.pendingOctaveJumpMidi !== null &&
          Math.abs(rawMidi - this.pendingOctaveJumpMidi) <= 0.75
        ) {
          this.pendingOctaveJumpCount += 1
        } else {
          this.pendingOctaveJumpMidi = rawMidi
          this.pendingOctaveJumpCount = 1
        }

        if (this.pendingOctaveJumpCount < 3) {
          octaveJumpSuppressed = true
          acceptedMidi = this.smoothedMidi
        } else {
          this.pendingOctaveJumpCount = 0
          this.pendingOctaveJumpMidi = null
          this.pendingNoteSwitchCount = 0
          this.pendingNoteSwitchMidi = null
          this.recentMidis = [rawMidi]
          this.smoothedMidi = rawMidi
          this.holdStartMs = timestampMs
          this.holdMidiAnchor = rawMidi
        }
      } else {
        this.pendingOctaveJumpCount = 0
        this.pendingOctaveJumpMidi = null

        if (absSemitones > 2.5) {
          // Troca real de nota: exige 2 frames consistentes e faz snap rápido
          if (
            this.pendingNoteSwitchMidi !== null &&
            Math.abs(rawMidi - this.pendingNoteSwitchMidi) <= 1.2
          ) {
            this.pendingNoteSwitchCount += 1
          } else {
            this.pendingNoteSwitchMidi = rawMidi
            this.pendingNoteSwitchCount = 1
          }

          if (this.pendingNoteSwitchCount < 2) {
            // Mantém leitura anterior por 1 frame para filtrar glitch transitório
            acceptedMidi = this.smoothedMidi
          } else {
            this.pendingNoteSwitchCount = 0
            this.pendingNoteSwitchMidi = null
            this.recentMidis = [rawMidi]
            this.smoothedMidi = rawMidi
            this.holdStartMs = timestampMs
            this.holdMidiAnchor = rawMidi
          }
        } else {
          // Movimento contínuo (vibrato, afinação fina ou bend progressivo): mediana-de-3 + EMA
          this.pendingNoteSwitchCount = 0
          this.pendingNoteSwitchMidi = null

          this.recentMidis.push(rawMidi)
          if (this.recentMidis.length > 5) {
            this.recentMidis.shift()
          }
          const lastThree = this.recentMidis.slice(-3)
          const med3 = medianOf(lastThree)
          const alpha = 0.45
          this.smoothedMidi = this.smoothedMidi + alpha * (med3 - this.smoothedMidi)
          acceptedMidi = this.smoothedMidi
        }
      }
    } else {
      // Primeira nota detectada
      this.recentMidis = [rawMidi]
      this.smoothedMidi = rawMidi
      this.holdStartMs = timestampMs
      this.holdMidiAnchor = rawMidi
    }

    this.lastActiveAtMs = timestampMs

    // Atualiza âncora de sustentação (hold)
    if (
      this.holdMidiAnchor === null ||
      Math.abs(acceptedMidi - this.holdMidiAnchor) > 0.65
    ) {
      this.holdMidiAnchor = acceptedMidi
      this.holdStartMs = timestampMs
    }
    const holdDurationMs =
      this.holdStartMs !== null ? Math.max(0, timestampMs - this.holdStartMs) : 0

    // Calcula estabilidade com base no desvio padrão em cents nos últimos frames + clareza
    let stdCents = 0
    if (this.recentMidis.length >= 2) {
      const mean =
        this.recentMidis.reduce((acc, v) => acc + v, 0) / this.recentMidis.length
      const variance =
        this.recentMidis.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) /
        this.recentMidis.length
      stdCents = Math.sqrt(variance) * 100
    }
    const jitterFactor = Math.max(0, Math.min(1, 1 - stdCents / 45))
    const clarityFactor = Math.max(0, Math.min(1, (clarity - 0.6) / 0.38))
    const stability = Number((jitterFactor * 0.7 + clarityFactor * 0.3).toFixed(3))
    const isStable = stability >= 0.62 && this.recentMidis.length >= 2

    const frequencyHz = midiToFrequency(acceptedMidi)
    const preferFlats = this.mode === 'harmonica'
    const note = frequencyToNoteInfo(frequencyHz, preferFlats)

    let harmonica: HarmonicaResolution | null = null
    if (this.mode === 'harmonica' || this.mode === 'all') {
      harmonica = resolveHarmonicaNote(acceptedMidi, this.harmonicaContext)
    }

    return {
      timestampMs,
      isActive: true,
      rms,
      dbfs: rmsToDbfs(rms),
      rawFrequencyHz: correctedHz,
      frequencyHz,
      clarity,
      note,
      stability,
      isStable,
      holdDurationMs,
      harmonica,
      subHarmonicCorrected,
      octaveJumpSuppressed,
    }
  }
}
