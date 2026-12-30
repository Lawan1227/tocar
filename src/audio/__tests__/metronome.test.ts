import { describe, expect, it } from 'vitest'
import {
  TapTempoCalculator,
  beatDurationMs,
  clampBpm,
  isAccentedBeat,
} from '../metronome.ts'

describe('Metronome — Cálculos puros de andamento e acentuação', () => {
  it('limita BPM entre 30 e 240', () => {
    expect(clampBpm(10)).toBe(30)
    expect(clampBpm(300)).toBe(240)
    expect(clampBpm(92.4)).toBe(92)
    expect(clampBpm(Number.NaN)).toBe(90)
  })

  it('calcula duração do tempo e acento no primeiro tempo', () => {
    expect(beatDurationMs(60)).toBe(1000)
    expect(beatDurationMs(120)).toBe(500)
    expect(isAccentedBeat(0, '4/4', true)).toBe(true)
    expect(isAccentedBeat(1, '4/4', true)).toBe(false)
    expect(isAccentedBeat(0, '4/4', false)).toBe(false)
  })

  it('estima BPM corretamente no TapTempoCalculator e reinicia após pausa longa', () => {
    const tap = new TapTempoCalculator(2500, 6)
    expect(tap.tap(0)).toBeNull()
    expect(tap.tap(500)).toBe(120)
    expect(tap.tap(1000)).toBe(120)
    expect(tap.tap(1500)).toBe(120)

    // Pausa > 2500ms reinicia contagem
    expect(tap.tap(5000)).toBeNull()
    expect(tap.tap(6000)).toBe(60)
  })
})
