import { describe, expect, it } from 'vitest'
import {
  HARMONICA_BEND_POSITIONS,
  HARMONICA_C_POSITIONS,
  getHarmonicaHoleLayout,
  getHarmonicaPositionByTab,
  resolveHarmonicaNote,
} from '../../music/harmonica.ts'
import { evaluateNoteAttempt } from '../feedback.ts'
import type { PitchFrameResult } from '../types.ts'

function makeActiveFrame(frequencyHz: number, tab: string, stability = 0.9): PitchFrameResult {
  const pos = getHarmonicaPositionByTab(tab)
  return {
    timestampMs: 500,
    isActive: true,
    rms: 0.1,
    dbfs: -20,
    rawFrequencyHz: frequencyHz,
    frequencyHz,
    clarity: 0.95,
    note: null,
    stability,
    isStable: true,
    holdDurationMs: 250,
    harmonica: pos
      ? {
          primary: pos,
          alternatives: [],
          isEquivalent: false,
          isExactMidi: true,
          midiDistance: 0,
        }
      : null,
    subHarmonicCorrected: false,
    octaveJumpSuppressed: false,
  }
}

describe('Mapa Richter — Gaita diatônica em Dó (10 furos)', () => {
  it('contém exatamente 32 posições (sopradas, aspiradas e 12 bends)', () => {
    expect(HARMONICA_C_POSITIONS.length).toBe(32)
    expect(HARMONICA_BEND_POSITIONS.length).toBe(12)
    expect(getHarmonicaHoleLayout().length).toBe(10)
  })

  it('resolve corretamente a equivalência G4 = -2 (2↓) e +3 (3↑) com contexto', () => {
    const freeRes = resolveHarmonicaNote(67)!
    expect(freeRes.isEquivalent).toBe(true)
    expect(freeRes.primary.tab).toBe('-2')
    expect(freeRes.alternatives[0].tab).toBe('+3')

    const expectedBlow = resolveHarmonicaNote(67, { expectedTab: '+3' })!
    expect(expectedBlow.primary.tab).toBe('+3')
    expect(expectedBlow.alternatives[0].tab).toBe('-2')

    const expectedDraw = resolveHarmonicaNote(67, { expectedTab: '-2' })!
    expect(expectedDraw.primary.tab).toBe('-2')
    expect(expectedDraw.alternatives[0].tab).toBe('+3')

    const nearHole3 = resolveHarmonicaNote(67, { lastHole: 4 })!
    expect(nearHole3.primary.tab).toBe('+3')
  })
})

describe('Feedback pedagógico determinístico (sem IA)', () => {
  const c5Hz = 523.25

  it('classifica certo, alto, baixo, errado, adiantado e atrasado com dicas curtas', () => {
    // Certo
    const ok = evaluateNoteAttempt({
      instrument: 'harmonica',
      strictness: 'normal',
      frame: makeActiveFrame(c5Hz * Math.pow(2, 8 / 1200), '+4'),
      targetHz: c5Hz,
      targetTab: '+4',
      targetLabel: '+4 (C5 / Dó)',
    })
    expect(ok.status).toBe('correct')
    expect(ok.tipPt.length).toBeGreaterThan(10)

    // Alto (+30 cents no Normal ±20c)
    const sharp = evaluateNoteAttempt({
      instrument: 'harmonica',
      strictness: 'normal',
      frame: makeActiveFrame(c5Hz * Math.pow(2, 30 / 1200), '+4'),
      targetHz: c5Hz,
      targetTab: '+4',
    })
    expect(sharp.status).toBe('sharp')
    expect(sharp.titlePt).toContain('Alto')

    // Baixo (-45 cents em bend -4')
    const db5Hz = 554.37
    const flat = evaluateNoteAttempt({
      instrument: 'harmonica',
      strictness: 'normal',
      frame: makeActiveFrame(db5Hz * Math.pow(2, -45 / 1200), "-4'"),
      targetHz: db5Hz,
      targetTab: "-4'",
      isBend: true,
    })
    expect(flat.status).toBe('flat')
    expect(flat.tipPt.toLowerCase()).toContain('bend')

    // Errado (inverteu soprar/puxar no furo 4)
    const d5Hz = 587.33
    const wrong = evaluateNoteAttempt({
      instrument: 'harmonica',
      strictness: 'normal',
      frame: makeActiveFrame(d5Hz, '-4'),
      targetHz: c5Hz,
      targetTab: '+4',
    })
    expect(wrong.status).toBe('wrong')
    expect(wrong.tipPt).toContain('SOPRE')

    // Adiantado (afinação certa, -140 ms no Normal ±100 ms)
    const early = evaluateNoteAttempt({
      instrument: 'guitar',
      strictness: 'normal',
      frame: makeActiveFrame(c5Hz, '+4'),
      targetHz: c5Hz,
      expectedTimeMs: 1000,
      detectedOnsetMs: 860,
    })
    expect(early.status).toBe('early')

    // Atrasado (afinação certa, +135 ms no Normal ±100 ms)
    const late = evaluateNoteAttempt({
      instrument: 'guitar',
      strictness: 'normal',
      frame: makeActiveFrame(c5Hz, '+4'),
      targetHz: c5Hz,
      expectedTimeMs: 1000,
      detectedOnsetMs: 1135,
    })
    expect(late.status).toBe('late')
  })
})
