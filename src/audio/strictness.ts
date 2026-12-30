import type { StrictnessConfig, StrictnessLevel } from './types.ts'

export const STRICTNESS_PRESETS: Readonly<Record<StrictnessLevel, StrictnessConfig>> = {
  easy: {
    level: 'easy',
    labelPt: 'Fácil',
    shortDescPt: 'Mais margem para iniciantes (±35 cents · ±160 ms)',
    pitchToleranceCents: 35,
    bendToleranceCents: 40,
    rhythmWindowMs: 160,
    minHoldMs: 120,
    clarityThreshold: 0.78,
  },
  normal: {
    level: 'normal',
    labelPt: 'Normal',
    shortDescPt: 'Equilíbrio de estudo diário (±20 cents · ±100 ms)',
    pitchToleranceCents: 20,
    bendToleranceCents: 25,
    rhythmWindowMs: 100,
    minHoldMs: 180,
    clarityThreshold: 0.83,
  },
  precise: {
    level: 'precise',
    labelPt: 'Preciso',
    shortDescPt: 'Exigência de estúdio (±10 cents · ±60 ms)',
    pitchToleranceCents: 10,
    bendToleranceCents: 12,
    rhythmWindowMs: 60,
    minHoldMs: 220,
    clarityThreshold: 0.88,
  },
}

export const STRICTNESS_ORDER: readonly StrictnessLevel[] = ['easy', 'normal', 'precise']

export function getStrictnessConfig(level: StrictnessLevel): StrictnessConfig {
  return STRICTNESS_PRESETS[level] ?? STRICTNESS_PRESETS.easy
}
