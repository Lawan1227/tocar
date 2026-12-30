import { describe, expect, it } from 'vitest'
import { GUITAR_STRINGS_STANDARD } from '../../music/guitar.ts'
import {
  HARMONICA_BEND_POSITIONS,
  getHarmonicaPositionByTab,
} from '../../music/harmonica.ts'
import { centsBetween } from '../../music/notes.ts'
import { PitchTracker } from '../pitchDetector.ts'
import {
  generateHarmonicaBend,
  generateHarmonicaReedNote,
  generateNoiseBuffer,
  generateNylonGuitarNote,
} from './synthSignals.ts'

function feedSteadyFrames(
  tracker: PitchTracker,
  signal: Float32Array,
  sampleRate: number,
  bufferSize = 4096,
  hopSize = 1024,
) {
  const results = []
  let tMs = 0
  for (let offset = 0; offset + bufferSize <= signal.length; offset += hopSize) {
    const frame = signal.subarray(offset, offset + bufferSize)
    results.push(tracker.processFrame(frame, sampleRate, tMs))
    tMs += (hopSize / sampleRate) * 1000
  }
  return results
}

describe('PitchTracker — Violão de nylon (E2–E4 com harmônicos e ataque suave)', () => {
  const sampleRates = [44100, 48000]

  for (const sr of sampleRates) {
    it(`detecta todas as 6 cordas soltas corretamente em ${sr} Hz`, () => {
      for (const str of GUITAR_STRINGS_STANDARD) {
        const tracker = new PitchTracker({
          bufferSize: 4096,
          mode: 'guitar',
          strictness: 'normal',
          noiseGateThresholdRms: 0.01,
        })
        const signal = generateNylonGuitarNote(str.frequencyHz, sr, 0.7, {
          amplitude: 0.45,
          attackSec: 0.018,
          decayRate: 1.5,
          noiseLevel: 0.008,
          harmonicAmps: [1.0, 0.8, 0.45, 0.28, 0.15],
        })
        const frames = feedSteadyFrames(tracker, signal, sr)
        const active = frames.filter((f) => f.isActive && f.frequencyHz !== null)
        expect(active.length).toBeGreaterThan(3)
        const last = active[active.length - 1]
        const errorCents = Math.abs(centsBetween(last.frequencyHz!, str.frequencyHz))
        expect(errorCents).toBeLessThan(12)
      }
    })
  }

  it('corrige E2 (82.41 Hz) mesmo quando o 2º harmônico (164.8 Hz) é 1.4x mais forte', () => {
    const sr = 44100
    const e2Hz = 82.41
    const tracker = new PitchTracker({
      bufferSize: 4096,
      mode: 'guitar',
      strictness: 'easy',
      noiseGateThresholdRms: 0.01,
    })
    const signal = generateNylonGuitarNote(e2Hz, sr, 0.8, {
      amplitude: 0.5,
      attackSec: 0.016,
      decayRate: 1.2,
      noiseLevel: 0.006,
      harmonicAmps: [0.9, 1.4 * 0.9, 0.65, 0.35, 0.2],
    })
    const frames = feedSteadyFrames(tracker, signal, sr)
    const active = frames.filter((f) => f.isActive && f.frequencyHz !== null)
    expect(active.length).toBeGreaterThan(3)
    const last = active[active.length - 1]
    expect(Math.abs(centsBetween(last.frequencyHz!, e2Hz))).toBeLessThan(15)
  })

  it('não rebaixa um E3 real (164.81 Hz) para E2', () => {
    const sr = 44100
    const e3Hz = 164.81
    const tracker = new PitchTracker({
      bufferSize: 4096,
      mode: 'guitar',
      strictness: 'normal',
      noiseGateThresholdRms: 0.01,
    })
    const signal = generateNylonGuitarNote(e3Hz, sr, 0.7, {
      amplitude: 0.45,
      attackSec: 0.014,
      decayRate: 1.4,
      noiseLevel: 0.006,
      harmonicAmps: [1.0, 0.75, 0.4, 0.22],
    })
    const frames = feedSteadyFrames(tracker, signal, sr)
    const active = frames.filter((f) => f.isActive && f.frequencyHz !== null)
    expect(active.length).toBeGreaterThan(3)
    const last = active[active.length - 1]
    expect(last.subHarmonicCorrected).toBe(false)
    expect(Math.abs(centsBetween(last.frequencyHz!, e3Hz))).toBeLessThan(12)
  })
})

describe('PitchTracker — Gaita diatônica em Dó (C4–C7, bends e ruído de sopro)', () => {
  it('detecta +1 (C4), +4 (C5), +7 (C6) e +10 (C7) em 44100 Hz e 48000 Hz', () => {
    const tabs = ['+1', '+4', '+7', '+10']
    for (const sr of [44100, 48000]) {
      for (const tab of tabs) {
        const pos = getHarmonicaPositionByTab(tab)!
        const tracker = new PitchTracker({
          bufferSize: 4096,
          mode: 'harmonica',
          strictness: 'normal',
          noiseGateThresholdRms: 0.012,
        })
        const signal = generateHarmonicaReedNote(pos.frequencyHz, sr, 0.45, {
          amplitude: 0.45,
          noiseLevel: 0.02,
          harmonicAmps: [1.0, 0.5, 0.42, 0.25, 0.16],
        })
        const frames = feedSteadyFrames(tracker, signal, sr)
        const active = frames.filter((f) => f.isActive && f.frequencyHz !== null)
        expect(active.length).toBeGreaterThan(2)
        const last = active[active.length - 1]
        expect(Math.abs(centsBetween(last.frequencyHz!, pos.frequencyHz))).toBeLessThan(12)
        expect(last.harmonica?.primary.tab).toBe(tab)
      }
    }
  })

  it('detecta todos os 12 bends (draw bends 1,2,3,4,6 e blow bends 8,9,10)', () => {
    const sr = 48000
    expect(HARMONICA_BEND_POSITIONS.length).toBe(12)
    for (const bend of HARMONICA_BEND_POSITIONS) {
      const tracker = new PitchTracker({
        bufferSize: 4096,
        mode: 'harmonica',
        strictness: 'easy',
        noiseGateThresholdRms: 0.012,
        harmonicaContext: { expectedTab: bend.tab },
      })
      const signal = generateHarmonicaReedNote(bend.frequencyHz, sr, 0.45, {
        amplitude: 0.42,
        noiseLevel: 0.03,
        harmonicAmps: [1.0, 0.48, 0.35, 0.18],
      })
      const frames = feedSteadyFrames(tracker, signal, sr)
      const active = frames.filter((f) => f.isActive && f.frequencyHz !== null)
      expect(active.length).toBeGreaterThan(2)
      const last = active[active.length - 1]
      expect(Math.abs(centsBetween(last.frequencyHz!, bend.frequencyHz))).toBeLessThan(15)
      expect(last.harmonica?.primary.tab).toBe(bend.tab)
    }
  })

  it('acompanha um bend deslizante (-4 D5 → -4\' Db5) sem perder continuidade', () => {
    const sr = 44100
    const start = getHarmonicaPositionByTab('-4')!
    const end = getHarmonicaPositionByTab("-4'")!
    const tracker = new PitchTracker({
      bufferSize: 4096,
      mode: 'harmonica',
      strictness: 'easy',
      noiseGateThresholdRms: 0.012,
    })
    const signal = generateHarmonicaBend(start.frequencyHz, end.frequencyHz, sr, 0.8, {
      amplitude: 0.45,
      noiseLevel: 0.02,
      holdStartFrac: 0.2,
      holdEndFrac: 0.3,
    })
    const frames = feedSteadyFrames(tracker, signal, sr, 4096, 1024)
    const active = frames.filter((f) => f.isActive && f.frequencyHz !== null)
    expect(active.length).toBeGreaterThan(10)
    const firstFreq = active[0].frequencyHz!
    const lastFreq = active[active.length - 1].frequencyHz!
    expect(Math.abs(centsBetween(firstFreq, start.frequencyHz))).toBeLessThan(20)
    expect(Math.abs(centsBetween(lastFreq, end.frequencyHz))).toBeLessThan(20)
  })
})

describe('PitchTracker — Ruído gate e guarda contra salto de oitava', () => {
  it('bloqueia silêncio e ruído puro abaixo do noise gate', () => {
    const sr = 44100
    const tracker = new PitchTracker({
      bufferSize: 4096,
      mode: 'all',
      strictness: 'normal',
      noiseGateThresholdRms: 0.02,
    })
    const noise = generateNoiseBuffer(4096 * 4, 0.01, 909)
    const frames = feedSteadyFrames(tracker, noise, sr)
    expect(frames.every((f) => !f.isActive)).toBe(true)
    expect(frames.every((f) => f.reason === 'below_gate')).toBe(true)
  })

  it('rejeita um salto espúrio de +1 oitava por 1 frame no meio de uma nota sustentada', () => {
    const sr = 44100
    const tracker = new PitchTracker({
      bufferSize: 4096,
      mode: 'harmonica',
      strictness: 'normal',
      noiseGateThresholdRms: 0.012,
    })
    const c5 = generateHarmonicaReedNote(523.25, sr, 0.15, { amplitude: 0.45 })
    const c6Glitch = generateHarmonicaReedNote(1046.5, sr, 0.15, { amplitude: 0.45 })

    const bufC5 = c5.subarray(0, 4096)
    const bufC6 = c6Glitch.subarray(0, 4096)

    tracker.processFrame(bufC5, sr, 0)
    tracker.processFrame(bufC5, sr, 25)
    const stable = tracker.processFrame(bufC5, sr, 50)
    expect(Math.abs(centsBetween(stable.frequencyHz!, 523.25))).toBeLessThan(12)

    // Injeta 1 frame de C6 (oitava acima) — deve ser suprimido!
    const glitchFrame = tracker.processFrame(bufC6, sr, 75)
    expect(glitchFrame.octaveJumpSuppressed).toBe(true)
    expect(Math.abs(centsBetween(glitchFrame.frequencyHz!, 523.25))).toBeLessThan(12)
  })
})
