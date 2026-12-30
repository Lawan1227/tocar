import { getPlaybackAudioContext } from './playbackContext.ts'

export type TimeSignatureId = '2/4' | '3/4' | '4/4' | '6/8'

export interface TimeSignatureDef {
  id: TimeSignatureId
  label: string
  beatsPerBar: number
  beatUnit: 4 | 8
}

export const TIME_SIGNATURES: Readonly<Record<TimeSignatureId, TimeSignatureDef>> = {
  '2/4': { id: '2/4', label: '2/4', beatsPerBar: 2, beatUnit: 4 },
  '3/4': { id: '3/4', label: '3/4', beatsPerBar: 3, beatUnit: 4 },
  '4/4': { id: '4/4', label: '4/4', beatsPerBar: 4, beatUnit: 4 },
  '6/8': { id: '6/8', label: '6/8', beatsPerBar: 6, beatUnit: 8 },
}

export const TIME_SIGNATURE_LIST: readonly TimeSignatureDef[] = [
  TIME_SIGNATURES['2/4'],
  TIME_SIGNATURES['3/4'],
  TIME_SIGNATURES['4/4'],
  TIME_SIGNATURES['6/8'],
]

export const MIN_BPM = 30
export const MAX_BPM = 240

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 90
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)))
}

export function beatDurationMs(bpm: number): number {
  const safe = clampBpm(bpm)
  return 60000 / safe
}

export function isAccentedBeat(
  beatIndex: number,
  timeSignature: TimeSignatureId,
  accentFirstBeat: boolean,
): boolean {
  if (!accentFirstBeat) return false
  if (beatIndex === 0) return true
  if (timeSignature === '6/8' && beatIndex === 3) return false
  return false
}

export class TapTempoCalculator {
  private taps: number[] = []
  private readonly resetAfterMs: number
  private readonly maxTaps: number

  constructor(resetAfterMs = 2500, maxTaps = 6) {
    this.resetAfterMs = resetAfterMs
    this.maxTaps = maxTaps
  }

  reset(): void {
    this.taps = []
  }

  tap(timestampMs: number): number | null {
    if (this.taps.length > 0) {
      const last = this.taps[this.taps.length - 1]
      if (timestampMs - last > this.resetAfterMs || timestampMs <= last) {
        this.taps = []
      }
    }
    this.taps.push(timestampMs)
    if (this.taps.length > this.maxTaps) {
      this.taps.shift()
    }
    if (this.taps.length < 2) {
      return null
    }
    let sumDiff = 0
    for (let i = 1; i < this.taps.length; i++) {
      sumDiff += this.taps[i] - this.taps[i - 1]
    }
    const avgMs = sumDiff / (this.taps.length - 1)
    if (avgMs <= 0) return null
    return clampBpm(60000 / avgMs)
  }
}

export interface MetronomeBeatEvent {
  beatIndex: number
  barIndex: number
  isAccent: boolean
  isSubdivision: boolean
  scheduledPerfMs: number
}

export interface MetronomeEngineConfig {
  bpm: number
  timeSignature: TimeSignatureId
  accentFirstBeat: boolean
  subdivideEighth: boolean
  volume?: number
  onBeat?: (event: MetronomeBeatEvent) => void
}

const LOOKAHEAD_MS = 25
const SCHEDULE_AHEAD_SEC = 0.1

export class MetronomeEngine {
  private bpm = 90
  private timeSignature: TimeSignatureId = '4/4'
  private accentFirstBeat = true
  private subdivideEighth = false
  private volume = 0.42
  private onBeat?: (event: MetronomeBeatEvent) => void

  private running = false
  private timerId: number | null = null
  private nextNoteTime = 0
  private currentStep = 0 // 0..(beats*subdiv - 1)
  private currentBar = 0
  private uiTimers: number[] = []

  configure(config: MetronomeEngineConfig): void {
    this.bpm = clampBpm(config.bpm)
    this.timeSignature = config.timeSignature
    this.accentFirstBeat = config.accentFirstBeat
    this.subdivideEighth = config.subdivideEighth
    if (config.volume !== undefined) {
      this.volume = Math.max(0.05, Math.min(0.9, config.volume))
    }
    this.onBeat = config.onBeat
  }

  isRunning(): boolean {
    return this.running
  }

  start(config?: MetronomeEngineConfig): void {
    if (config) this.configure(config)
    this.stop()
    const ctx = getPlaybackAudioContext()
    this.running = true
    this.currentStep = 0
    this.currentBar = 0
    this.nextNoteTime = ctx.currentTime + 0.04
    this.timerId = window.setInterval(() => this.scheduler(), LOOKAHEAD_MS)
  }

  stop(): void {
    this.running = false
    if (this.timerId !== null) {
      window.clearInterval(this.timerId)
      this.timerId = null
    }
    this.uiTimers.forEach((id) => window.clearTimeout(id))
    this.uiTimers = []
  }

  private scheduleClick(timeSec: number, freqHz: number, gainLevel: number): void {
    const ctx = getPlaybackAudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freqHz, timeSec)
    osc.frequency.exponentialRampToValueAtTime(freqHz * 0.55, timeSec + 0.032)

    gain.gain.setValueAtTime(0.0001, timeSec)
    gain.gain.linearRampToValueAtTime(gainLevel, timeSec + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, timeSec + 0.045)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(timeSec)
    osc.stop(timeSec + 0.05)
  }

  private scheduler(): void {
    if (!this.running) return
    const ctx = getPlaybackAudioContext()
    const def = TIME_SIGNATURES[this.timeSignature]
    const subdivFactor = this.subdivideEighth ? 2 : 1
    const totalSteps = def.beatsPerBar * subdivFactor
    const stepDurationSec = 60 / this.bpm / subdivFactor

    while (this.nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      const isSubdivision = this.subdivideEighth && this.currentStep % 2 === 1
      const beatIndex = Math.floor(this.currentStep / subdivFactor)
      const isAccent =
        !isSubdivision && isAccentedBeat(beatIndex, this.timeSignature, this.accentFirstBeat)

      const freq = isSubdivision ? 620 : isAccent ? 1240 : 840
      const level = isSubdivision
        ? this.volume * 0.38
        : isAccent
          ? this.volume * 1.15
          : this.volume * 0.72

      this.scheduleClick(this.nextNoteTime, freq, Math.min(0.9, level))

      const delayMs = Math.max(0, (this.nextNoteTime - ctx.currentTime) * 1000)
      const scheduledPerfMs = performance.now() + delayMs
      const event: MetronomeBeatEvent = {
        beatIndex,
        barIndex: this.currentBar,
        isAccent,
        isSubdivision,
        scheduledPerfMs,
      }
      const uiTimer = window.setTimeout(() => {
        if (!this.running) return
        this.onBeat?.(event)
      }, delayMs)
      this.uiTimers.push(uiTimer)
      if (this.uiTimers.length > 16) {
        this.uiTimers.shift()
      }

      this.currentStep += 1
      if (this.currentStep >= totalSteps) {
        this.currentStep = 0
        this.currentBar += 1
      }
      this.nextNoteTime += stepDurationSec
    }
  }
}
