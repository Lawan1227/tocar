import { describe, expect, it } from 'vitest'
import { OnsetDetector, evaluateOnsetTiming } from '../onsetDetector.ts'
import { generateRhythmTrack } from './synthSignals.ts'

function detectOnsetsFromTrack(
  signal: Float32Array,
  sampleRate: number,
  fftSize = 2048,
  hopSize = 512,
): number[] {
  const detector = new OnsetDetector({
    fftSize,
    refractoryMs: 110,
    noiseGateThresholdRms: 0.015,
  })
  const detectedMs: number[] = []
  for (let offset = 0; offset + fftSize <= signal.length; offset += hopSize) {
    const window = signal.subarray(offset, offset + fftSize)
    // Timestamp no final da janela (onde um novo ataque aparece imediatamente)
    const endMs = ((offset + fftSize) / sampleRate) * 1000
    const ev = detector.processFrame(window, endMs)
    if (ev) {
      detectedMs.push(ev.timestampMs)
    }
  }
  return detectedMs
}

describe('OnsetDetector — Detecção rítmica em múltiplos BPMs', () => {
  const cases = [
    { bpm: 60, onsetsSec: [0.6, 1.6, 2.6, 3.6] },
    { bpm: 90, onsetsSec: [0.5, 1.167, 1.833, 2.5, 3.167] },
    { bpm: 120, onsetsSec: [0.5, 1.0, 1.5, 2.0, 2.5, 3.0] },
  ]

  for (const tc of cases) {
    it(`detecta onsets de violão sintético a ${tc.bpm} BPM sem duplicatas`, () => {
      const sr = 44100
      const duration = tc.onsetsSec[tc.onsetsSec.length - 1] + 0.7
      const track = generateRhythmTrack(tc.onsetsSec, sr, duration, 196.0, 0.008)
      const detected = detectOnsetsFromTrack(track, sr)

      expect(detected.length).toBe(tc.onsetsSec.length)
      tc.onsetsSec.forEach((expectedSec, idx) => {
        const expectedMs = expectedSec * 1000
        const diffMs = Math.abs(detected[idx] - expectedMs)
        expect(diffMs).toBeLessThan(35)
      })
    })
  }
})

describe('evaluateOnsetTiming — Janelas Fácil / Normal / Preciso', () => {
  it('classifica no tempo, adiantado e atrasado conforme o rigor', () => {
    // 120 ms adiantado: aceito no Fácil (±160 ms), adiantado no Normal (±100 ms) e Preciso (±60 ms)
    expect(evaluateOnsetTiming(880, 1000, 'easy').status).toBe('on_time')
    expect(evaluateOnsetTiming(880, 1000, 'normal').status).toBe('early')
    expect(evaluateOnsetTiming(880, 1000, 'precise').status).toBe('early')

    // 80 ms atrasado: aceito no Normal (±100 ms), atrasado no Preciso (±60 ms)
    expect(evaluateOnsetTiming(1080, 1000, 'normal').status).toBe('on_time')
    expect(evaluateOnsetTiming(1080, 1000, 'precise').status).toBe('late')
  })
})
