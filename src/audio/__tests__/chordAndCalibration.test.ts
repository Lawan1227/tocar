import { describe, expect, it } from 'vitest'
import { getGuitarChordById } from '../../music/chords.ts'
import { ArpeggioChecker } from '../arpeggioChecker.ts'
import { detectChordExperimental } from '../chordDetector.ts'
import { computeCalibrationFromSamples } from '../noiseCalibration.ts'
import type { PitchFrameResult } from '../types.ts'
import { generateNoiseBuffer, generateNylonChord } from './synthSignals.ts'

function makeGuitarFrame(frequencyHz: number, timestampMs: number): PitchFrameResult {
  return {
    timestampMs,
    isActive: true,
    rms: 0.12,
    dbfs: -18,
    rawFrequencyHz: frequencyHz,
    frequencyHz,
    clarity: 0.94,
    note: null,
    stability: 0.92,
    isStable: true,
    holdDurationMs: 200,
    harmonica: null,
    subHarmonicCorrected: false,
    octaveJumpSuppressed: false,
  }
}

describe('NoiseCalibrator — Classificação de ruído ambiente', () => {
  it('calcula gate adequado para ambientes silencioso, moderado e ruidoso', () => {
    const quiet = computeCalibrationFromSamples([0.002, 0.003, 0.004, 0.005], 2500)
    expect(quiet.classification).toBe('quiet')
    expect(quiet.noiseGateThresholdRms).toBeGreaterThanOrEqual(0.006)
    expect(quiet.noiseGateThresholdRms).toBeGreaterThan(quiet.p90Rms)

    const moderate = computeCalibrationFromSamples([0.01, 0.012, 0.015, 0.018], 2500)
    expect(moderate.classification).toBe('moderate')
    expect(moderate.noiseGateThresholdRms).toBeGreaterThan(moderate.p90Rms * 2)

    const noisy = computeCalibrationFromSamples([0.028, 0.032, 0.035, 0.04], 2500)
    expect(noisy.classification).toBe('noisy')
    expect(noisy.noiseGateThresholdRms).toBeLessThanOrEqual(0.12)
  })
})

describe('ArpeggioChecker — Conferência confiável corda por corda', () => {
  it('ignora 6ª corda abafada no acorde C, rejeita corda errada e completa todas as 5 cordas', () => {
    const chordC = getGuitarChordById('C')!
    const checker = new ArpeggioChecker(chordC)

    let state = checker.getState()
    expect(state.stringStatuses[0]).toBe('muted') // 6ª corda
    expect(state.activeStringNumber).toBe(5)

    // Toca nota errada (E2 em vez de C3)
    state = checker.processFrame(makeGuitarFrame(82.41, 0), 'normal', 0)
    expect(state.stringStatuses[1]).toBe('wrong')
    expect(state.activeStringNumber).toBe(5)

    // Toca cada corda esperada em sequência mantendo por tempo >= minHoldMs (180 ms)
    let t = 50
    for (const target of chordC.stringsToPlay) {
      for (let step = 0; step < 5; step++) {
        t += 50
        state = checker.processFrame(makeGuitarFrame(target.frequencyHz, t), 'normal', t)
      }
    }

    expect(state.completed).toBe(true)
    expect(state.stringStatuses[0]).toBe('muted')
    expect(state.stringStatuses.slice(1).every((s) => s === 'passed')).toBe(true)
  })
})

describe('detectChordExperimental — Chromagrama FFT e aviso de incerteza', () => {
  const sr = 44100
  const ids = ['C', 'G', 'Am', 'Em', 'D']

  it('reconhece acordes abertos sintéticos de violão de nylon', () => {
    for (const id of ids) {
      const chord = getGuitarChordById(id)!
      const freqs = chord.stringsToPlay.map((s) => s.frequencyHz)
      const signal = generateNylonChord(freqs, sr, 0.5, 0.004)
      // Usa janela estável de 4096 amostras após o strum inicial
      const slice = signal.subarray(4096, 8192)
      const result = detectChordExperimental(slice, sr, 0.01)
      expect(result.bestMatch?.chordId).toBe(id)
    }
  })

  it('marca incerteza e exibe aviso claro em ruído puro', () => {
    const noise = generateNoiseBuffer(4096, 0.08, 1234)
    const result = detectChordExperimental(noise, sr, 0.01)
    expect(result.isUncertain).toBe(true)
    expect(result.warningPt).toBeTruthy()
  })

  it('marca incerteza quando o sinal está abaixo do piso mínimo', () => {
    const quiet = generateNoiseBuffer(4096, 0.002, 567)
    const result = detectChordExperimental(quiet, sr, 0.012)
    expect(result.isUncertain).toBe(true)
    expect(result.bestMatch).toBeNull()
    expect(result.warningPt).toBeTruthy()
  })
})
