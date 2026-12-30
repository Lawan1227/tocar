import type { InstrumentMode, StrictnessLevel } from '../db/tocarDb.ts'
import type { HarmonicaResolution } from '../music/harmonica.ts'
import type { NoteInfo } from '../music/notes.ts'

export type { InstrumentMode, StrictnessLevel }

export interface StrictnessConfig {
  level: StrictnessLevel
  labelPt: string
  shortDescPt: string
  pitchToleranceCents: number
  bendToleranceCents: number
  rhythmWindowMs: number
  minHoldMs: number
  clarityThreshold: number
}

export type DetectionInactiveReason =
  | 'below_gate'
  | 'low_clarity'
  | 'out_of_range'
  | 'waiting_confirm'
  | 'empty_buffer'

export interface PitchFrameResult {
  timestampMs: number
  isActive: boolean
  reason?: DetectionInactiveReason
  rms: number
  dbfs: number
  rawFrequencyHz: number | null
  frequencyHz: number | null
  clarity: number
  note: NoteInfo | null
  stability: number // 0..1
  isStable: boolean
  holdDurationMs: number
  harmonica: HarmonicaResolution | null
  subHarmonicCorrected: boolean
  octaveJumpSuppressed: boolean
}

export interface OnsetEvent {
  timestampMs: number
  strength: number
  rms: number
  flux: number
}

export type TimingClassification = 'on_time' | 'early' | 'late'

export interface OnsetTimingEvaluation {
  status: TimingClassification
  offsetMs: number
  withinWindow: boolean
  windowMs: number
}

export type EnvironmentNoiseClass = 'quiet' | 'moderate' | 'noisy'

export interface CalibrationResult {
  noiseFloorRms: number
  p90Rms: number
  noiseGateThresholdRms: number
  sampleCount: number
  durationMs: number
  classification: EnvironmentNoiseClass
  classificationLabelPt: string
  recommendationPt: string
  calibratedAt: string
}

export type FeedbackStatus =
  | 'waiting'
  | 'unstable'
  | 'correct'
  | 'sharp'
  | 'flat'
  | 'wrong'
  | 'early'
  | 'late'

export interface PedagogicalFeedback {
  status: FeedbackStatus
  titlePt: string
  tipPt: string
  centsDiff: number | null
  timingOffsetMs: number | null
  toleranceCents: number | null
}

export type ArpeggioStringStatus = 'muted' | 'pending' | 'active' | 'passed' | 'wrong'

export interface ArpeggioState {
  chordId: string
  currentStepIndex: number
  completed: boolean
  stringStatuses: readonly [
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
    ArpeggioStringStatus,
  ]
  activeStringNumber: (6 | 5 | 4 | 3 | 2 | 1) | null
  holdProgress: number // 0..1
  feedback: PedagogicalFeedback
}

export interface ChordCandidate {
  chordId: string
  name: string
  fullNamePt: string
  score: number
}

export interface ChordDetectionResult {
  chroma: readonly number[] // 12 bins C..B normalizados
  bestMatch: ChordCandidate | null
  secondMatch: ChordCandidate | null
  confidence: number // 0..1
  isUncertain: boolean
  warningPt: string | null
  rms: number
}
