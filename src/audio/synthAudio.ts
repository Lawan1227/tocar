import { getPlaybackAudioContext } from './playbackContext.ts'

export interface SynthSequenceEvent {
  instrument: 'harmonica' | 'guitar'
  freqHz?: number
  endFreqHz?: number
  chordFreqs?: readonly number[]
  direction?: 'down' | 'up'
  durationSec: number
  stepIndex?: number
}

export interface SynthPlaybackHandle {
  stop: () => void
}

/**
 * Timbre leve de palheta metálica (gaita diatônica) 100% sintetizado via Web Audio.
 * Suporta bend deslizante quando `endFreqHz` é informado.
 */
export function playHarmonicaNote(
  freqHz: number,
  durationSec = 0.65,
  endFreqHz?: number,
  startOffsetSec = 0,
  volume = 0.16,
): void {
  const ctx = getPlaybackAudioContext()
  const now = ctx.currentTime + Math.max(0, startOffsetSec)
  const dur = Math.max(0.12, durationSec)

  const osc1 = ctx.createOscillator()
  const osc2 = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()

  osc1.type = 'sawtooth'
  osc2.type = 'triangle'
  osc1.frequency.setValueAtTime(freqHz, now)
  osc2.frequency.setValueAtTime(freqHz * 1.0018, now) // ligeiro batimento natural de palheta

  if (endFreqHz && endFreqHz > 0 && Math.abs(endFreqHz - freqHz) > 0.5) {
    const slideStart = now + dur * 0.22
    const slideEnd = now + dur * 0.68
    osc1.frequency.setValueAtTime(freqHz, slideStart)
    osc1.frequency.exponentialRampToValueAtTime(endFreqHz, slideEnd)
    osc2.frequency.setValueAtTime(freqHz * 1.0018, slideStart)
    osc2.frequency.exponentialRampToValueAtTime(endFreqHz * 1.0018, slideEnd)
  }

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(Math.min(3400, Math.max(1400, freqHz * 3.8)), now)
  filter.Q.setValueAtTime(1.1, now)

  const osc1Gain = ctx.createGain()
  const osc2Gain = ctx.createGain()
  osc1Gain.gain.setValueAtTime(0.45, now)
  osc2Gain.gain.setValueAtTime(0.55, now)

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.045)
  gain.gain.setValueAtTime(volume * 0.88, Math.max(now + 0.05, now + dur - 0.08))
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)

  osc1.connect(osc1Gain)
  osc2.connect(osc2Gain)
  osc1Gain.connect(filter)
  osc2Gain.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)

  osc1.start(now)
  osc2.start(now)
  osc1.stop(now + dur + 0.03)
  osc2.stop(now + dur + 0.03)
}

/**
 * Timbre suave de corda de nylon dedilhada via Web Audio.
 */
export function playNylonGuitarNote(
  freqHz: number,
  durationSec = 1.1,
  startOffsetSec = 0,
  volume = 0.24,
): void {
  const ctx = getPlaybackAudioContext()
  const now = ctx.currentTime + Math.max(0, startOffsetSec)
  const dur = Math.max(0.18, durationSec)

  const fundamental = ctx.createOscillator()
  const harmonic = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  const harmGain = ctx.createGain()

  fundamental.type = 'triangle'
  fundamental.frequency.setValueAtTime(freqHz, now)

  harmonic.type = 'sine'
  harmonic.frequency.setValueAtTime(freqHz * 2, now)
  harmGain.gain.setValueAtTime(0.28, now)
  harmGain.gain.exponentialRampToValueAtTime(0.04, now + dur * 0.65)

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(Math.min(2400, Math.max(900, freqHz * 7)), now)
  filter.frequency.exponentialRampToValueAtTime(
    Math.min(680, Math.max(260, freqHz * 2.1)),
    now + dur * 0.75,
  )
  filter.Q.setValueAtTime(0.8, now)

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(volume, now + 0.009)
  gain.gain.exponentialRampToValueAtTime(volume * 0.36, now + 0.16)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)

  fundamental.connect(filter)
  harmonic.connect(harmGain)
  harmGain.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)

  fundamental.start(now)
  harmonic.start(now)
  fundamental.stop(now + dur + 0.04)
  harmonic.stop(now + dur + 0.04)
}

/**
 * Toca um acorde de violão de nylon com atraso realista entre cordas (~14 ms).
 */
export function playNylonChordStrum(
  freqsHz: readonly number[],
  direction: 'down' | 'up' = 'down',
  durationSec = 1.15,
  startOffsetSec = 0,
  volume = 0.13,
): void {
  const ordered = direction === 'up' ? [...freqsHz].reverse() : [...freqsHz]
  const stepGap = 0.014
  ordered.forEach((hz, idx) => {
    playNylonGuitarNote(hz, durationSec, startOffsetSec + idx * stepGap, volume)
  })
}

/**
 * Reproduz uma sequência de demonstração pedagógica com callback de passo ativo e cancelamento.
 */
export function playSequence(
  events: readonly SynthSequenceEvent[],
  onStep?: (stepIndex: number | null) => void,
): SynthPlaybackHandle {
  const timers: number[] = []
  let cancelled = false
  let elapsedMs = 0

  events.forEach((ev, idx) => {
    const stepIdx = ev.stepIndex ?? idx
    const startTimer = window.setTimeout(() => {
      if (cancelled) return
      onStep?.(stepIdx)
      if (ev.instrument === 'harmonica' && ev.freqHz) {
        playHarmonicaNote(ev.freqHz, ev.durationSec * 0.9, ev.endFreqHz)
      } else if (ev.instrument === 'guitar') {
        if (ev.chordFreqs && ev.chordFreqs.length > 0) {
          playNylonChordStrum(ev.chordFreqs, ev.direction ?? 'down', Math.max(0.7, ev.durationSec))
        } else if (ev.freqHz) {
          playNylonGuitarNote(ev.freqHz, Math.max(0.55, ev.durationSec))
        }
      }
    }, elapsedMs)
    timers.push(startTimer)
    elapsedMs += Math.max(120, Math.round(ev.durationSec * 1000))
  })

  const endTimer = window.setTimeout(() => {
    if (!cancelled) onStep?.(null)
  }, elapsedMs + 100)
  timers.push(endTimer)

  return {
    stop() {
      cancelled = true
      timers.forEach((id) => window.clearTimeout(id))
      onStep?.(null)
    },
  }
}

/**
 * Base rítmica/harmônica simples de Blues 12 compassos em Sol (G7 - C7 - D7)
 * para a lição de improviso guiado da gaita em Dó (2ª posição).
 */
const TWELVE_BAR_G_BLUES: readonly {
  chordName: string
  bassHz: number
  chordFreqs: readonly number[]
}[] = [
  { chordName: 'G7', bassHz: 98.0, chordFreqs: [196.0, 246.94, 349.23] },
  { chordName: 'G7', bassHz: 98.0, chordFreqs: [196.0, 246.94, 349.23] },
  { chordName: 'G7', bassHz: 98.0, chordFreqs: [196.0, 246.94, 349.23] },
  { chordName: 'G7', bassHz: 98.0, chordFreqs: [196.0, 246.94, 349.23] },
  { chordName: 'C7', bassHz: 130.81, chordFreqs: [261.63, 329.63, 466.16] },
  { chordName: 'C7', bassHz: 130.81, chordFreqs: [261.63, 329.63, 466.16] },
  { chordName: 'G7', bassHz: 98.0, chordFreqs: [196.0, 246.94, 349.23] },
  { chordName: 'G7', bassHz: 98.0, chordFreqs: [196.0, 246.94, 349.23] },
  { chordName: 'D7', bassHz: 146.83, chordFreqs: [293.66, 369.99, 523.25] },
  { chordName: 'C7', bassHz: 130.81, chordFreqs: [261.63, 329.63, 466.16] },
  { chordName: 'G7', bassHz: 98.0, chordFreqs: [196.0, 246.94, 349.23] },
  { chordName: 'D7', bassHz: 146.83, chordFreqs: [293.66, 369.99, 523.25] },
]

export class BluesBackingTrack {
  private timerId: number | null = null
  private beatCounter = 0
  private bpm = 84
  private onBarChange?: (info: { bar: number; beat: number; chordName: string }) => void

  start(
    bpm: number,
    onBarChange?: (info: { bar: number; beat: number; chordName: string }) => void,
  ): void {
    this.stop()
    this.bpm = Math.max(50, Math.min(140, bpm))
    this.onBarChange = onBarChange
    this.beatCounter = 0
    this.playCurrentBeat()
    const intervalMs = Math.round(60000 / this.bpm)
    this.timerId = window.setInterval(() => this.playCurrentBeat(), intervalMs)
  }

  private playCurrentBeat(): void {
    const beatInBar = this.beatCounter % 4
    const barIdx = Math.floor(this.beatCounter / 4) % TWELVE_BAR_G_BLUES.length
    const chord = TWELVE_BAR_G_BLUES[barIdx]
    const fifthRatio = beatInBar === 1 || beatInBar === 3 ? 1.5 : 1.0
    playNylonGuitarNote(chord.bassHz * (beatInBar === 2 ? 1.25 : fifthRatio), 0.42, 0, 0.16)
    if (beatInBar === 0 || beatInBar === 2) {
      playNylonChordStrum(chord.chordFreqs, 'down', 0.36, 0, 0.055)
    }
    this.onBarChange?.({
      bar: barIdx + 1,
      beat: beatInBar + 1,
      chordName: chord.chordName,
    })
    this.beatCounter += 1
  }

  stop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId)
      this.timerId = null
    }
    this.onBarChange = undefined
  }
}
